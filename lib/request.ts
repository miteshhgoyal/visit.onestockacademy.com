export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const xRealIp = req.headers.get("x-real-ip")?.trim();
  if (xRealIp) return xRealIp;

  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  return "127.0.0.1";
}

export function parseCookies(cookieHeader?: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(";")) {
    const [rawKey, ...valParts] = part.split("=");
    const key = rawKey?.trim();
    if (key) {
      cookies[key] = decodeURIComponent(valParts.join("=").trim());
    }
  }
  return cookies;
}

export function getMetaCookies(req: Request): { fbp?: string; fbc?: string } {
  const cookieHeader = req.headers.get("cookie");
  const cookies = parseCookies(cookieHeader);
  return {
    fbp: cookies["_fbp"],
    fbc: cookies["_fbc"],
  };
}
