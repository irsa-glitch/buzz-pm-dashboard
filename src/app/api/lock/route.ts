import { fail, json } from "@/lib/http";
import { sameOriginPost, sessionCookieHeader } from "@/lib/gate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOriginPost(request)) return fail("Could not lock", 403);
  const response = json({ ok: true });
  response.headers.append("set-cookie", sessionCookieHeader("", 0));
  return response;
}
