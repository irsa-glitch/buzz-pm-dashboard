import { buildDashboard } from "@/lib/dashboard";
import { fail, json } from "@/lib/http";
import { loadBoard } from "@/lib/store";
import { toViewer } from "@/lib/viewer";
import { getIdentity } from "../../../../cursor/identity";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await getIdentity(request);
  const published = Boolean(process.env.CURSOR_APP_ID?.trim());
  if (!identity.verified && !published) {
    return fail("Sign in to open this dashboard", 401);
  }
  const viewer = identity.verified
    ? toViewer(identity)
    : { name: "Viewer", simulated: false };
  try {
    const board = await loadBoard();
    return json(buildDashboard(board, viewer));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the board";
    return fail(message, 502);
  }
}
