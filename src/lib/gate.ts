import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_NAME = "buzz_dashboard";

const SESSION_LABEL = "buzz-dashboard-session-v1";

export function dashboardPassword(): string {
  return process.env.BUZZ_DASHBOARD_PASSWORD?.trim() ?? "";
}

export function passwordConfigured(): boolean {
  return dashboardPassword().length > 0;
}

function digest(value: string): Buffer {
  return createHmac("sha256", "buzz-dashboard-compare").update(value).digest();
}

export function passwordsMatch(input: string): boolean {
  const expected = dashboardPassword();
  if (!expected) return false;
  return timingSafeEqual(digest(input), digest(expected));
}

export function sessionCookieValue(): string {
  const password = dashboardPassword();
  if (!password) return "";
  return createHmac("sha256", password).update(SESSION_LABEL).digest("hex");
}

export function cookieUnlocks(value: string | undefined): boolean {
  if (!passwordConfigured() || !value) return false;
  const expected = sessionCookieValue();
  const given = Buffer.from(value);
  const want = Buffer.from(expected);
  if (given.length !== want.length) return false;
  return timingSafeEqual(given, want);
}

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName === name) return rest.join("=");
  }
  return undefined;
}

export function requestUnlocked(request: Request): boolean {
  return cookieUnlocks(readCookie(request, COOKIE_NAME));
}

export function sameOriginPost(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  const origin = request.headers.get("origin");
  return Boolean(origin);
}

export function sessionCookieHeader(value: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE_NAME}=${value}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}
