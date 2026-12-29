import { json } from "@/lib/http";
import { probeTrelloBoard, trelloPresence } from "@/lib/trello";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const VERSION = "0.2.0";

export async function GET() {
  try {
    const presence = trelloPresence();
    const probe = await probeTrelloBoard();
    return json({
      version: VERSION,
      keyPresent: presence.keyPresent,
      tokenPresent: presence.tokenPresent,
      trelloStatus: probe.status,
      trelloMs: probe.ms,
      trelloOk: probe.ok,
    });
  } catch {
    const presence = trelloPresence();
    return json({
      version: VERSION,
      keyPresent: presence.keyPresent,
      tokenPresent: presence.tokenPresent,
      trelloStatus: null,
      trelloMs: null,
      trelloOk: false,
    });
  }
}
