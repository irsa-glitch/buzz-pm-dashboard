import { requestUnlocked } from "@/lib/gate";
import { fail, json } from "@/lib/http";
import { buildProjectReport } from "@/lib/report";
import { loadBoard } from "@/lib/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (!requestUnlocked(request)) return fail("This dashboard is locked", 401);
    const { id } = await context.params;
    const board = await loadBoard();
    const report = await buildProjectReport(board, id);
    if (!report) return fail("Project not found", 404);
    return json(report);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the project";
    return fail(message, 502);
  }
}
