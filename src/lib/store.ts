import { sampleBoard } from "./sample";
import { fetchTrelloBoard, trelloConfigured } from "./trello";
import type { BoardSnapshot } from "./types";

const CACHE_MS = 5 * 60 * 1000;

let cached: { at: number; board: BoardSnapshot } | null = null;
let inflight: Promise<BoardSnapshot> | null = null;

export async function loadBoard(): Promise<BoardSnapshot> {
  if (!trelloConfigured()) return sampleBoard();
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.board;
  if (inflight) return inflight;
  inflight = fetchTrelloBoard()
    .then((board) => {
      cached = { at: Date.now(), board };
      return board;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
