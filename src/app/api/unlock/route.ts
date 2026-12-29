import { fail, json, readText } from "@/lib/http";
import {
  passwordConfigured,
  passwordsMatch,
  sameOriginPost,
  sessionCookieHeader,
  sessionCookieValue,
} from "@/lib/gate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOriginPost(request)) return fail("Could not unlock", 403);
  if (!passwordConfigured()) return fail("This dashboard is locked", 503);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Enter the password", 400);
  }

  const password = readText(
    body && typeof body === "object" && "password" in body ? (body as { password: unknown }).password : "",
    200,
  );
  if (!passwordsMatch(password)) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return fail("Wrong password", 401);
  }

  const response = json({ ok: true });
  response.headers.append("set-cookie", sessionCookieHeader(sessionCookieValue(), 60 * 60 * 24 * 30));
  return response;
}
