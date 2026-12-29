import { BOARD_ID, BOARD_URL } from "./lists";
import type { Attachment, BoardSnapshot, Card, Checklist, Comment, DueChange, Label, Member } from "./types";

const API = "https://api.trello.com/1";

type TrelloCreds = { key: string; token: string };

export function trelloConfigured(): boolean {
  return Boolean(process.env.BUZZ_TRELLO_KEY?.trim() && process.env.BUZZ_TRELLO_TOKEN?.trim());
}

function creds(): TrelloCreds {
  const key = process.env.BUZZ_TRELLO_KEY?.trim() ?? "";
  const token = process.env.BUZZ_TRELLO_TOKEN?.trim() ?? "";
  if (!key || !token) throw new Error("Trello credentials are not set");
  return { key, token };
}

async function trello<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { key, token } = creds();
  const url = new URL(`${API}${path}`);
  url.searchParams.set("key", key);
  url.searchParams.set("token", token);
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  const response = await fetch(url, {
    ...init,
    headers,
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Trello request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Trello returned a non-JSON response");
  }
}

export async function fetchTrelloBoard(): Promise<BoardSnapshot> {
  const [members, labels, cards, actions] = await Promise.all([
    trello<Array<{ id: string; fullName: string; username: string }>>(
      `/boards/${BOARD_ID}/members?fields=fullName,username`,
    ),
    trello<Array<{ id: string; name: string; color: string | null }>>(
      `/boards/${BOARD_ID}/labels?fields=name,color&limit=1000`,
    ),
    trello<TrelloCard[]>(
      `/boards/${BOARD_ID}/cards/open?fields=name,desc,url,shortUrl,idList,due,dueComplete,start,dateLastActivity,idMembers,idLabels,closed&attachments=true&attachment_fields=name,url&checklists=all`,
    ),
    fetchBoardActions(),
  ]);

  const comments = new Map<string, Comment[]>();
  const dueHistory = new Map<string, DueChange[]>();
  const entered = new Map<string, string>();

  for (const action of actions) {
    const cardId = action.data?.card?.id;
    if (!cardId) continue;
    if (action.type === "commentCard" && action.data?.text) {
      const list = comments.get(cardId) ?? [];
      list.push({
        id: action.id,
        text: action.data.text,
        date: action.date,
        author: action.memberCreator?.fullName || "Unknown",
      });
      comments.set(cardId, list);
    }
    if (action.type === "updateCard" && action.data?.old && "due" in action.data.old) {
      const list = dueHistory.get(cardId) ?? [];
      list.push({
        date: action.date,
        oldDue: action.data.old.due ?? null,
        newDue: action.data.card?.due ?? null,
      });
      dueHistory.set(cardId, list);
    }
    if (action.type === "updateCard" && action.data?.listAfter?.id) {
      const previous = entered.get(cardId);
      if (!previous || action.date > previous) entered.set(cardId, action.date);
    }
  }

  const normalized: Card[] = cards
    .filter((card) => !card.closed)
    .map((card) => ({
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
      comments: (comments.get(card.id) ?? []).sort((a, b) => b.date.localeCompare(a.date)),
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
      dueHistory: dueHistory.get(card.id) ?? [],
      enteredListAt: entered.get(card.id) ?? null,
    }));

  return {
    source: "trello",
    fetchedAt: new Date().toISOString(),
    boardUrl: BOARD_URL,
    members: members.map(
      (member): Member => ({
        id: member.id,
        fullName: member.fullName,
        username: member.username,
      }),
    ),
    labels: labels.map(
      (label): Label => ({
        id: label.id,
        name: label.name || label.color || "Label",
        color: label.color || "black",
      }),
    ),
    cards: normalized,
  };
}

async function fetchBoardActions(): Promise<TrelloAction[]> {
  const all: TrelloAction[] = [];
  let before: string | undefined;
  for (let page = 0; page < 8; page += 1) {
    const params = new URLSearchParams({
      filter: "commentCard,updateCard",
      limit: "1000",
    });
    if (before) params.set("before", before);
    const batch = await trello<TrelloAction[]>(`/boards/${BOARD_ID}/actions?${params.toString()}`);
    all.push(...batch);
    if (batch.length < 1000) break;
    before = batch[batch.length - 1]?.id;
    if (!before) break;
  }
  return all;
}

function createdAtFromId(id: string): string {
  const seconds = Number.parseInt(id.slice(0, 8), 16);
  return new Date(seconds * 1000).toISOString();
}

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

type TrelloAction = {
  id: string;
  type: string;
  date: string;
  memberCreator?: { fullName?: string };
  data?: {
    text?: string;
    card?: { id: string; due?: string | null };
    old?: { due?: string | null };
    listAfter?: { id: string };
  };
};
