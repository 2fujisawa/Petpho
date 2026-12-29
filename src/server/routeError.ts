import { NextResponse } from "next/server";
import { ConfigError } from "./env";
import { describeModelError, isAuthError, isOutOfCredit } from "./replicateRun";

// One error shape for every model-backed route.
//
// A missing or rejected credential is a 503, not a 500: the server is
// reachable and the request was fine, the deployment just isn't configured.
// That distinction matters to whoever is reading the logs at 2am.
export function errorResponse(err: unknown, label: string): NextResponse {
  const misconfigured = err instanceof ConfigError || isAuthError(err);
  return NextResponse.json(
    { error: describeModelError(err, label) },
    { status: isOutOfCredit(err) ? 402 : misconfigured ? 503 : 500 }
  );
}

// Parses a JSON body, or returns null if it isn't valid JSON. A malformed body
// is a bad request, not a server fault, so every route guards the parse instead
// of letting it surface as an unhandled 500.
//
// The type parameter describes the *expected* shape only — nothing here
// validates it, so callers still have to check the fields they rely on.
export async function readJson<T>(req: Request): Promise<T | null> {
  try {
    return (await req.json()) as T;
  } catch {
    return null;
  }
}

// A fresh response each time: a NextResponse body can only be consumed once,
// so a shared instance would break the second request to use it.
export function invalidBody(): NextResponse {
  return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
}
