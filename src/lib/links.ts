import type { Card, ReviewLink } from "./types";

const URL_RE = /https?:\/\/[^\s)\]>'"]+/gi;

export function safeHttpUrl(raw: string): string | null {
  try {
    const url = new URL(raw.replace(/[.,;]+$/, ""));
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function extractLinks(card: Card): ReviewLink[] {
  const found: ReviewLink[] = [];
  const seen = new Set<string>();

  const add = (raw: string, fallback: string) => {
    const url = safeHttpUrl(raw);
    if (!url || seen.has(url)) return;
    if (isNoise(url)) return;
    seen.add(url);
    found.push({ url, label: linkLabel(url, fallback) });
  };

  for (const attachment of card.attachments) {
    add(attachment.url, attachment.name || "Attachment");
  }
  for (const text of [card.desc, ...card.comments.map((comment) => comment.text)]) {
    const matches = text.match(URL_RE) ?? [];
    for (const match of matches) add(match, "Link");
  }
  return found;
}

function isNoise(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === "trello.com" || host.endsWith(".trello.com");
  } catch {
    return true;
  }
}

function linkLabel(url: string, fallback: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host.includes("figma.com")) return "Figma";
    if (host.includes("loom.com")) return "Loom";
    if (host.includes("drive.google.com") || host.includes("docs.google.com")) return "Google Drive";
    if (host.includes("webflow.io") || host.includes("staging") || host.includes("vercel.app")) {
      return "Staging";
    }
    if (fallback && fallback !== "Link" && fallback !== "Attachment") return fallback;
    return host;
  } catch {
    return fallback;
  }
}
