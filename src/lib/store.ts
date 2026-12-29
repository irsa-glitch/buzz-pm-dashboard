import { sampleBoard } from "./sample";
import { fetchTrelloBoard, trelloConfigured } from "./trello";
import type { BoardSnapshot } from "./types";

export async function loadBoard(): Promise<BoardSnapshot> {
  if (trelloConfigured()) return fetchTrelloBoard();
  return sampleBoard();
}
