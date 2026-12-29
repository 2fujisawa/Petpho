// Where to go after signing in. `next` comes from the URL, so anything that
// could leave this site ("https://…", "//host", "/\\host", "javascript:…") is
// ignored rather than followed.
export function safeNextPath(next: string | null): string {
  const base = "http://internal.invalid";
  if (!next?.startsWith("/")) return "/studio";
  try {
    const url = new URL(next, base);
    return url.origin === base ? url.pathname + url.search : "/studio";
  } catch {
    return "/studio";
  }
}
