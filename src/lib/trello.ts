import { BOARD_ID, BOARD_URL } from "./lists";
import type { Attachment, BoardSnapshot, Card, Checklist, Label, Member } from "./types";

const API = "https://api.trello.com/1";
const BOARD_FIELDS =
  "name,desc,url,shortUrl,idList,due,dueComplete,start,dateLastActivity,idMembers,idLabels,closed";

type TrelloCreds = { key: string; token: string };

export function trelloConfigured(): boolean {
  return Boolean(process.env.BUZZ_TRELLO_KEY?.trim() && process.env.BUZZ_TRELLO_TOKEN?.trim());
}

export function trelloPresence(): { keyPresent: boolean; tokenPresent: boolean } {
  return {
    keyPresent: Boolean(process.env.BUZZ_TRELLO_KEY?.trim()),
    tokenPresent: Boolean(process.env.BUZZ_TRELLO_TOKEN?.trim()),
  };
}

function creds(): TrelloCreds {
  const key = process.env.BUZZ_TRELLO_KEY?.trim() ?? "";
  const token = process.env.BUZZ_TRELLO_TOKEN?.trim() ?? "";
  if (!key || !token) throw new Error("Trello credentials are not set");
  return { key, token };
}

async function trelloResponse(path: string, timeoutMs = 12_000): Promise<{ status: number; text: string; ms: number }> {
  const { key, token } = creds();
  const url = new URL(`${API}${path}`);
  url.searchParams.set("key", key);
  url.searchParams.set("token", token);
  const started = Date.now();
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  return { status: response.status, text, ms: Date.now() - started };
}

async function trello<T>(path: string, timeoutMs = 12_000): Promise<T> {
  const { status, text } = await trelloResponse(path, timeoutMs);
  if (status < 200 || status >= 300) {
    throw new Error(`Trello request failed (${status})`);
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Trello returned a non-JSON response");
  }
}

export async function probeTrelloBoard(): Promise<{ status: number | null; ms: number | null; ok: boolean }> {
  if (!trelloConfigured()) return { status: null, ms: null, ok: false };
  try {
    const result = await trelloResponse(`/boards/${BOARD_ID}?fields=name`, 8_000);
    return { status: result.status, ms: result.ms, ok: result.status >= 200 && result.status < 300 };
  } catch {
    return { status: null, ms: null, ok: false };
  }
}

export async function fetchTrelloBoard(): Promise<BoardSnapshot> {
  const params = new URLSearchParams({
    fields: "name,url",
    lists: "open",
    list_fields: "name",
    cards: "open",
    card_fields: BOARD_FIELDS,
    card_attachments: "true",
    card_attachment_fields: "name,url",
    card_checklists: "all",
    members: "all",
    member_fields: "fullName,username",
    labels: "all",
    label_fields: "name,color",
  });
  const [board, comments] = await Promise.all([
    trello<TrelloBoard>(`/boards/${BOARD_ID}?${params.toString()}`, 12_000),
    fetchBoardComments(),
  ]);
  const cards = (board.cards || []).filter((card) => !card.closed);

  return {
    source: "trello",
    fetchedAt: new Date().toISOString(),
    boardUrl: board.url || BOARD_URL,
    members: (board.members || []).map(
      (member): Member => ({
        id: member.id,
        fullName: member.fullName,
        username: member.username,
      }),
    ),
    labels: (board.labels || []).map(
      (label): Label => ({
        id: label.id,
        name: label.name || label.color || "Label",
        color: label.color || "black",
      }),
    ),
    cards: cards.map(
      (card): Card => ({
        id: card.id,
        name: card.name,
        desc: card.desc || "",
        url: card.shortUrl || card.url,
        listId: card.idList,
        due: card.due,
        dueComplete: Boolean(card.dueComplete),
        start: card.start,
        lastActivityAt: card.dateLastActivity,
        createdAt: createdAtFromId(card.id),
        labelIds: card.idLabels || [],
        memberIds: card.idMembers || [],
        comments: comments.get(card.id) ?? [],
        attachments: (card.attachments || []).map(
          (attachment): Attachment => ({
            id: attachment.id,
            name: attachment.name,
            url: attachment.url,
          }),
        ),
        checklists: (card.checklists || []).map(
          (checklist): Checklist => ({
            id: checklist.id,
            name: checklist.name,
            items: (checklist.checkItems || []).map((item) => ({
              id: item.id,
              name: item.name,
              complete: item.state === "complete",
              due: item.due,
            })),
          }),
        ),
        dueHistory: [],
        enteredListAt: null,
      }),
    ),
  };
}

async function fetchBoardComments(): Promise<Map<string, Card["comments"]>> {
  const comments = new Map<string, Card["comments"]>();
  try {
    const actions = await trello<
      Array<{
        id: string;
        date: string;
        memberCreator?: { fullName?: string };
        data?: { text?: string; card?: { id: string } };
      }>
    >(`/boards/${BOARD_ID}/actions?filter=commentCard&limit=1000`, 12_000);
    for (const action of actions) {
      const cardId = action.data?.card?.id;
      if (!cardId || !action.data?.text) continue;
      const list = comments.get(cardId) ?? [];
      list.push({
        id: action.id,
        text: action.data.text,
        date: action.date,
        author: action.memberCreator?.fullName || "Unknown",
      });
      comments.set(cardId, list);
    }
  } catch {
    return comments;
  }
  return comments;
}

export async function postCardComment(cardId: string, text: string): Promise<boolean> {
  if (!trelloConfigured()) return false;
  try {
    const { key, token } = creds();
    const url = new URL(`${API}/cards/${cardId}/actions/comments`);
    url.searchParams.set("key", key);
    url.searchParams.set("token", token);
    const response = await fetch(url, {
      method: "POST",
      headers: { Accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ text }),
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function createdAtFromId(id: string): string {
  const seconds = Number.parseInt(id.slice(0, 8), 16);
  return new Date(seconds * 1000).toISOString();
}

type TrelloBoard = {
  id: string;
  name: string;
  url?: string;
  members?: Array<{ id: string; fullName: string; username: string }>;
  labels?: Array<{ id: string; name: string; color: string | null }>;
  cards?: TrelloCard[];
};

type TrelloCard = {
  id: string;
  name: string;
  desc: string;
  url: string;
  shortUrl: string;
  idList: string;
  due: string | null;
  dueComplete: boolean;
  start: string | null;
  dateLastActivity: string;
  idMembers: string[];
  idLabels: string[];
  closed: boolean;
  attachments?: Array<{ id: string; name: string; url: string }>;
  checklists?: Array<{
    id: string;
    name: string;
    checkItems?: Array<{ id: string; name: string; state: string; due: string | null }>;
  }>;
};
