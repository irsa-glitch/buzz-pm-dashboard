import { buildDashboard } from "@/lib/dashboard";
import { requestUnlocked } from "@/lib/gate";
import { fail, json } from "@/lib/http";
import { loadBoard } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!requestUnlocked(request)) {
    return fail("This dashboard is locked", 401);
  }
  try {
    const board = await loadBoard();
    return json(buildDashboard(board, { name: "Viewer", simulated: false }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the board";
    return fail(message, 502);
  }
}
