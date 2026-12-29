import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SESSION_MAX_AGE_SECONDS, issueSession, passwordMatches, verifySession,
} from "@/server/session";
import { safeNextPath } from "@/lib/safeNextPath";

afterEach(() => void vi.useRealTimers());

describe("session cookie", () => {
  it("accepts a cookie it issued", async () => {
    expect(await verifySession(await issueSession("pw"), "pw")).toBe(true);
  });

  it("rejects a cookie once the password changes", async () => {
    expect(await verifySession(await issueSession("pw"), "new")).toBe(false);
  });

  it("rejects a cookie whose expiry was extended", async () => {
    const [stamp, signature] = (await issueSession("pw")).split(".");
    expect(await verifySession(`${Number(stamp) + 1000}.${signature}`, "pw")).toBe(false);
  });

  it("expires", async () => {
    vi.useFakeTimers();
    const cookie = await issueSession("pw");
    vi.advanceTimersByTime(SESSION_MAX_AGE_SECONDS * 1000 + 1);
    expect(await verifySession(cookie, "pw")).toBe(false);
  });

  it.each([undefined, "", "garbage", "123", "NaN.abc"])("rejects %j", async (cookie) => {
    expect(await verifySession(cookie, "pw")).toBe(false);
  });

  it("compares passwords", async () => {
    expect(await passwordMatches("pw", "pw")).toBe(true);
    expect(await passwordMatches("pw ", "pw")).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps paths on this site", () => {
    expect(safeNextPath("/studio?tab=1")).toBe("/studio?tab=1");
  });

  it.each([null, "", "https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "javascript:alert(1)"])(
    "falls back to the studio for %j",
    (next) => expect(safeNextPath(next)).toBe("/studio")
  );
});
