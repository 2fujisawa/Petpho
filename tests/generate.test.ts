import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { run, status, files } = vi.hoisted(() => ({
  run: vi.fn(), status: { value: "succeeded" }, files: [] as Buffer[],
}));

vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: () => {} }));

vi.mock("@/server/replicate", () => ({
  getReplicate: () => ({
    predictions: { create: async (job: object) => ({ id: "job1", ...job }) },
    wait: async ({ model, input }: { model: string; input: object }) => ({
      output: await run(model, { input }), status: status.value,
    }),
    files: {
      create: async (file: Blob) => {
        files.push(Buffer.from(await file.arrayBuffer()));
        return { id: "f", urls: { get: "https://file" } };
      },
      delete: async () => {},
    },
  }),
}));
vi.mock("@/server/storage", () => ({
  rehostAll: async (urls: string[]) => urls,
  rehostBuffer: async () => "https://upload",
}));

import { POST } from "@/app/api/generate/route";
import { creditStateOf } from "@/lib/credits";

const FLUX = "black-forest-labs/flux-kontext-pro";
const GPT = "openai/gpt-image-2";
const busy = () => new Error("Prediction failed: ModelRateLimitError (E003)");

const photo = new Uint8Array(
  await sharp({ create: { width: 400, height: 300, channels: 3, background: "#c33" } }).jpeg().toBuffer()
);

async function generate(fields: Record<string, string> = {}) {
  const body = new FormData();
  body.append("photo", new Blob([photo], { type: "image/jpeg" }), "pet.jpg");
  for (const [k, v] of Object.entries(fields)) body.append(k, v);
  const pending = POST(new NextRequest("http://test/api/generate", { method: "POST", body })).then((res) => res.text());
  // Skip the retry backoff, however late the route gets round to starting it.
  let settled = false;
  void pending.finally(() => { settled = true; });
  while (!settled) {
    await vi.advanceTimersByTimeAsync(10_000);
    await new Promise((r) => setImmediate(r));
  }
  const lines = (await pending).trim().split("\n").map((line) => JSON.parse(line));
  return { data: lines.at(-1), jobs: lines.filter((line) => line.job).length };
}

beforeEach(() => {
  run.mockReset();
  status.value = "succeeded";
  files.length = 0;
  vi.stubGlobal("fetch", async () => new Response(photo));
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/generate", () => {
  const broke = () => new Error(
    'Request to https://api.replicate.com/v1/models/x/predictions failed with status 402 Payment Required: {"title":"Insufficient credit"}.'
  );

  it("says so when credit has run out, without trying another model", async () => {
    run.mockRejectedValue(broke());
    const { data } = await generate({ numOutputs: "2" });
    expect(creditStateOf(data.error)).toBe("out");
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("keeps what was finished before credit ran out", async () => {
    run.mockResolvedValueOnce("https://paid-for").mockRejectedValue(broke());
    const { data } = await generate({ numOutputs: "3" });
    expect(data.images).toEqual(["https://paid-for"]);
    expect(creditStateOf(data.shortfall)).toBe("out");
  });

  it("tells low credit apart from a busy model", async () => {
    run.mockRejectedValue(new Error(
      'failed with status 429 Too Many Requests: {"detail":"Request was throttled. Your rate limit is reduced while you have less than $5.0 in credit."}'
    ));
    expect(creditStateOf((await generate()).data.error)).toBe("low");
    run.mockRejectedValue(busy());
    expect(creditStateOf((await generate()).data.error)).toBeNull();
  });

  it("applies the chosen art style to the prompt", async () => {
    run.mockResolvedValue("https://out");
    await generate({ style: "watercolor", prompt: "on a beach" });
    expect(run.mock.calls[0][1].input.prompt).toMatch(/^Soft watercolor painting style, on a beach, /);
  });

  it("sends a full-size pet in the chosen shape, in one step", async () => {
    run.mockResolvedValue("https://out");
    await generate({ aspectRatio: "9:16", photoZoom: "100" });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0][1].input.aspect_ratio).toBe("9:16");
    expect(await sharp(files[0]).metadata()).toMatchObject({ width: 576, height: 1024 });
  });

  it("locks a zoomed-out pet to the size picked by painting only around it", async () => {
    run.mockResolvedValue("https://out");
    // A 4:3 photo at half size in a 9:16 frame.
    const { data } = await generate({ aspectRatio: "9:16", photoZoom: "50", model: FLUX });
    expect(data).toMatchObject({ images: ["https://out"], models: [FLUX] });
    expect(run.mock.calls[0][1].input.aspect_ratio).toBe("match_input_image");
    expect(run.mock.calls[1][0]).toBe("black-forest-labs/flux-fill-pro");

    const { data: mask, info } = await sharp(files[2]).greyscale().raw().toBuffer({ resolveWithObject: true });
    expect(info.width / info.height).toBeCloseTo(9 / 16, 2);
    let kept = 0;
    for (const value of mask) if (value < 128) kept++;
    // 50% wide and 21% tall, less the thin overlap.
    expect(kept / mask.length).toBeGreaterThan(0.095);
    expect(kept / mask.length).toBeLessThan(0.106);
  });

  it("re-runs only the failed renders on another provider, and says which model made each", async () => {
    let first = true;
    run.mockImplementation(async (model: string) => {
      if (model === GPT) return "https://rescued";
      if (first) { first = false; return "https://ok"; }
      throw busy();
    });
    const { data } = await generate({ model: FLUX, numOutputs: "2" });
    expect(data.images).toEqual(["https://ok", "https://rescued"]);
    expect(data.models).toEqual([FLUX, GPT]);
    expect(run.mock.calls.filter(([m]) => m === GPT)).toHaveLength(1);
  });

  it("does not retry a rejected prompt", async () => {
    run.mockRejectedValue(new Error("Prediction failed: flagged as sensitive"));
    const { data } = await generate();
    expect(data.error).toBe("flagged as sensitive");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("reports a revoked token as misconfiguration", async () => {
    run.mockRejectedValue(new Error("failed with status 401 Unauthorized"));
    const { data } = await generate();
    expect(data.error).toContain("REPLICATE_API_TOKEN");
  });

  it("announces each job, and starts nothing new once they are cancelled", async () => {
    run.mockResolvedValue(null);
    status.value = "canceled";
    const { data, jobs } = await generate({ numOutputs: "3" });
    expect(jobs).toBe(3);
    expect(data.error).toBe("Cancelled");
    expect(run).toHaveBeenCalledTimes(3);
  });
});
