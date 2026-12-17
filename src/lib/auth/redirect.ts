const INTERNAL_ORIGIN = "https://artex.invalid";

export function safeReturnPath(candidate: unknown): string {
  if (typeof candidate !== "string") return "/";

  const path = candidate.trim();
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(path)
  ) {
    return "/";
  }

  try {
    const url = new URL(path, INTERNAL_ORIGIN);
    if (url.origin !== INTERNAL_ORIGIN || url.pathname === "/sign-in" || url.pathname.startsWith("/sign-in/")) {
      return "/";
    }

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
