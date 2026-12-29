import { calendarDaysBetween, formatDay, pktYmd } from "./dates";
import { LIST_NAMES, LISTS, displayMemberName, projectType } from "./lists";
import { measureUrl, type MetricSnapshot } from "./metrics";
import { postCardComment } from "./trello";
import type { BoardSnapshot, Card, Checklist, Health, Label, Member } from "./types";
import { buildDashboard } from "./dashboard";

export type ReportLink = { label: string; url: string; cardUrl: string };

export type ProjectReport = {
  id: string;
  name: string;
  type: "Website" | "SEO" | "Maintenance";
  cardUrl: string;
  health: Health;
  healthLabel: string;
  daysSinceStart: number;
  plannedLaunch: string;
  expectedLaunch: string;
  holding: string;
  pages: {
    designed: number;
    developed: number;
    qa: number;
    done: number;
    total: number;
    rows: Array<{ name: string; designed: boolean; developed: boolean; qa: boolean; done: boolean; cardUrl: string }>;
    note: string;
  };
  pending: {
    ours: Array<{ name: string; owner: string; days: number; cardUrl: string }>;
    client: Array<{ name: string; owner: string; days: number; cardUrl: string }>;
  };
  scope: { present: boolean; pct: number; items: Array<{ name: string; state: string; due: string }> };
  launch: {
    pre: { done: number; total: number; failing: string[]; cardUrl: string } | null;
    post: { done: number; total: number; failing: string[]; cardUrl: string } | null;
    note: string;
  };
  metrics: {
    oldUrl: string;
    newUrl: string;
    note: string;
    snapshots: MetricSnapshot[];
    trafficNote: string;
  };
  timeline: Array<{ phase: string; planned: string; actual: string; moves: number; reason: string; cardUrl: string }>;
  inputs: { present: boolean; daysWaiting: number; items: Array<{ name: string; done: boolean }> };
  approvals: { dates: string[]; revisions: number; note: string };
  outOfScope: { present: boolean; items: string[] };
  readiness: Array<{ name: string; ready: boolean }>;
  effort: { planned: number; logged: number; members: string[] };
  caseStudy: Array<{ name: string; ready: boolean; detail: string; cardUrl: string }>;
  tasks: Array<{ name: string; list: string; owner: string; due: string; cardUrl: string }>;
};

export async function buildProjectReport(board: BoardSnapshot, projectId: string): Promise<ProjectReport | null> {
  const labels = new Map(board.labels.map((label) => [label.id, label]));
  const members = new Map(board.members.map((member) => [member.id, member]));
  const project = board.cards.find((card) => card.id === projectId && card.listId === LISTS.projects);
  if (!project) return null;
  const label = primaryLabel(project, labels);
  const tasks = board.cards.filter((card) => card.listId !== LISTS.projects && label && card.labelIds.includes(label.id));
  const dash = buildDashboard(board, { name: "Viewer", simulated: false });
  const row = dash.projects.find((item) => item.id === project.id);
  const today = pktYmd();
  const start = project.start ? pktYmd(project.start) : "";
  const type = projectType(project.name, project.labelIds.map((id) => labels.get(id)?.name || ""));
  const name = project.name.replace(/\s*[-–]\s*project card\s*$/i, "").trim() || label?.name || project.name;

  const designCards = tasks.filter((card) => /design/i.test(card.name));
  const devCards = tasks.filter((card) => /develop/i.test(card.name));
  const pages = pageRows(designCards, devCards);
  const launchCards = tasks.filter((card) => /^launch\b/i.test(card.name.trim()));
  const launchCard = launchCards[0];

  const urls = siteUrls(project, tasks);
  const snapshots = await metricsFor(project, urls, today);

  return {
    id: project.id,
    name,
    type,
    cardUrl: project.url,
    health: row?.health ?? "at-risk",
    healthLabel: row?.healthLabel ?? "At risk",
    daysSinceStart: start ? Math.max(0, calendarDaysBetween(start, today)) : 0,
    plannedLaunch: project.due ? formatDay(project.due) : "Not set",
    expectedLaunch: expectedLaunch(project, tasks),
    holding: row ? `${row.holdOwner}${row.holdReason ? ` · ${row.holdReason}` : ""}` : "No open hold",
    pages,
    pending: pendingLists(tasks, members, today),
    scope: scopeSection(project, tasks),
    launch: launchSection(launchCard),
    metrics: {
      oldUrl: urls.oldUrl,
      newUrl: urls.newUrl,
      note: urls.note,
      snapshots,
      trafficNote: "Connect after launch",
    },
    timeline: timelineRows(tasks),
    inputs: inputsSection(project, start, today),
    approvals: approvalSection(project, tasks),
    outOfScope: namedChecklist(project, "out of scope"),
    readiness: readinessRows(launchCard),
    effort: effortSection(project, tasks, members),
    caseStudy: caseStudyRows(project, tasks, snapshots),
    tasks: tasks.map((card) => ({
      name: card.name,
      list: LIST_NAMES[card.listId] ?? "Unknown",
      owner: ownerName(card, members),
      due: card.due ? formatDay(card.due) : "No due date",
      cardUrl: card.url,
    })),
  };
}

function pageRows(designCards: Card[], devCards: Card[]) {
  const names = new Set<string>();
  for (const card of [...designCards, ...devCards]) {
    for (const list of card.checklists) {
      if (!/page|homepage/i.test(list.name) && !/page/i.test(card.name)) continue;
      for (const item of list.items) {
        if (/qa fixes|changes|version/i.test(item.name)) continue;
        names.add(normalizePage(item.name, card.name));
      }
    }
  }
  if (names.size === 0 && (designCards.length || devCards.length)) {
    if (designCards.some((card) => /homepage/i.test(card.name)) || devCards.some((card) => /homepage/i.test(card.name))) names.add("Homepage");
  }
  const rows = [...names].map((name) => {
    const designed = designCards.some((card) => pageDone(card, name) || (card.dueComplete && /homepage/i.test(card.name) && name === "Homepage"));
    const developed = devCards.some((card) => pageDone(card, name));
    const qa = [...designCards, ...devCards].some((card) => card.listId === LISTS.internalReview && (pageDone(card, name) || /homepage/i.test(card.name) && name === "Homepage" || !/homepage/i.test(card.name)));
    const done = [...designCards, ...devCards].some((card) => (card.listId === LISTS.done || card.dueComplete) && (pageDone(card, name) || name === "Homepage" && /homepage/i.test(card.name)));
    const cardUrl = (devCards.find((card) => /homepage/i.test(card.name) === (name === "Homepage")) || designCards[0] || devCards[0])?.url || "";
    return { name, designed, developed, qa: qa && developed, done, cardUrl };
  });
  return {
    designed: rows.filter((row) => row.designed).length,
    developed: rows.filter((row) => row.developed).length,
    qa: rows.filter((row) => row.qa).length,
    done: rows.filter((row) => row.done).length,
    total: rows.length,
    rows,
    note: rows.length ? "" : "No page checklist items found on the design or development cards.",
  };
}

function normalizePage(item: string, cardName: string): string {
  if (/home/i.test(item) || (/homepage/i.test(cardName) && /develop|design|change/i.test(item))) return "Homepage";
  return item.replace(/^development\s+/i, "").trim();
}

function pageDone(card: Card, page: string): boolean {
  return card.checklists.some((list) =>
    list.items.some((item) => item.complete && normalizePage(item.name, card.name) === page),
  );
}

function pendingLists(tasks: Card[], members: Map<string, Member>, today: string) {
  const ours: ProjectReport["pending"]["ours"] = [];
  const client: ProjectReport["pending"]["client"] = [];
  for (const card of tasks) {
    if (card.listId === LISTS.done || card.dueComplete) continue;
    const days = Math.max(0, calendarDaysBetween(pktYmd(card.lastActivityAt), today));
    const row = { name: card.name, owner: ownerName(card, members), days, cardUrl: card.url };
    const clientish =
      card.listId === LISTS.clientReview ||
      card.listId === LISTS.blocked ||
      card.comments.some((comment) => /\bclient\b/i.test(comment.text)) ||
      card.checklists.some((list) => list.items.some((item) => !item.complete && /\bclient\b/i.test(item.name)));
    (clientish ? client : ours).push(row);
  }
  return { ours, client };
}

function scopeSection(project: Card, tasks: Card[]) {
  const list = findChecklist(project, /^scope$/i);
  if (!list) return { present: false, pct: 0, items: [] };
  const items = list.items.map((item) => {
    const task = tasks.find((card) => card.name.toLowerCase().includes(item.name.toLowerCase()));
    const inProgress = task && task.listId !== LISTS.done && !task.dueComplete && task.listId !== LISTS.backlog;
    const state = item.complete ? "Done" : inProgress ? "In progress" : "Not started";
    return { name: item.name, state, due: item.due ? formatDay(item.due) : "" };
  });
  const done = items.filter((item) => item.state === "Done").length;
  return { present: true, pct: items.length ? Math.round((done / items.length) * 100) : 0, items };
}

function launchSection(card: Card | undefined) {
  if (!card) return { pre: null, post: null, note: "No Launch card found." };
  const pre = checklistScore(card, /pre-?launch/i);
  const post = checklistScore(card, /post-?launch/i);
  return {
    pre,
    post,
    note: pre || post ? "" : "Launch card has no Pre-Launch or Post-Launch checklist.",
  };
}

function checklistScore(card: Card, pattern: RegExp) {
  const list = card.checklists.find((item) => pattern.test(item.name));
  if (!list) return null;
  return {
    done: list.items.filter((item) => item.complete).length,
    total: list.items.length,
    failing: list.items.filter((item) => !item.complete).map((item) => item.name),
    cardUrl: card.url,
  };
}

function siteUrls(project: Card, tasks: Card[]) {
  const text = [project.desc, ...project.attachments.map((item) => `${item.name} ${item.url}`), ...project.comments.map((item) => item.text), ...tasks.flatMap((card) => card.comments.map((comment) => comment.text))].join("\n");
  const urls = [...text.matchAll(/https?:\/\/[^\s)>\]]+/g)].map((match) => match[0].replace(/[.,]$/, ""));
  const oldUrl = urls.find((url) => !/webflow|trello|figma|drive.google|gloomaps|instagram/i.test(url)) || "";
  const newUrl = urls.find((url) => /webflow\.io/i.test(url)) || "";
  const note = !oldUrl && !newUrl ? "Add the old site URL and the new site URL on the project card." : !newUrl ? "Add the new site URL on the project card." : "";
  return { oldUrl, newUrl, note };
}

async function metricsFor(project: Card, urls: { oldUrl: string; newUrl: string }, today: string): Promise<MetricSnapshot[]> {
  const saved = readSnapshots(project);
  const stages: Array<MetricSnapshot["stage"]> = ["before", "launch", "plus30", "plus90"];
  const out: MetricSnapshot[] = [];
  for (const stage of stages) {
    const existing = saved.find((item) => item.stage === stage);
    if (existing) {
      out.push(existing);
      continue;
    }
    const url = stage === "before" ? urls.oldUrl : urls.newUrl;
    if (!url) continue;
    if (stage !== "before" && stage !== "launch") continue;
    const measured = await measureUrl(url);
    const snapshot: MetricSnapshot = { stage, url, capturedAt: today, ...measured };
    out.push(snapshot);
    await postCardComment(project.id, `[Grok] Metrics snapshot ${JSON.stringify(snapshot)}`);
  }
  return out;
}

function readSnapshots(project: Card): MetricSnapshot[] {
  const found: MetricSnapshot[] = [];
  for (const comment of project.comments) {
    if (!comment.text.startsWith("[Grok] Metrics snapshot")) continue;
    const json = comment.text.replace(/^\[Grok\] Metrics snapshot\s*/, "");
    try {
      const parsed = JSON.parse(json) as MetricSnapshot;
      if (parsed?.stage) found.push(parsed);
    } catch {
      // Ignore a malformed snapshot comment.
    }
  }
  return found;
}

function timelineRows(tasks: Card[]) {
  const phases = [
    { phase: "Design", match: /design/i },
    { phase: "Development", match: /develop/i },
    { phase: "QA", match: /^qa\b/i },
    { phase: "Launch", match: /^launch\b/i },
  ];
  return phases.map(({ phase, match }) => {
    const cards = tasks.filter((card) => match.test(card.name));
    const card = cards[0];
    const text = cards.map((item) => `${item.desc}\n${item.comments.map((comment) => comment.text).join("\n")}`).join("\n");
    const moves = (text.match(/moved to|due date/gi) || []).length;
    const reason = cards.flatMap((item) => item.comments).find((comment) => /due|moved|late|slip/i.test(comment.text))?.text || "";
    return {
      phase,
      planned: card?.due ? formatDay(card.due) : "Not set",
      actual: card ? formatDay(card.lastActivityAt) : "Not started",
      moves,
      reason: reason.replace(/\s+/g, " ").slice(0, 180),
      cardUrl: card?.url || "",
    };
  });
}

function inputsSection(project: Card, start: string, today: string) {
  const list = findChecklist(project, /client inputs/i);
  return {
    present: Boolean(list),
    daysWaiting: start ? Math.max(0, calendarDaysBetween(start, today)) : 0,
    items: list ? list.items.map((item) => ({ name: item.name, done: item.complete })) : [],
  };
}

function approvalSection(project: Card, tasks: Card[]) {
  const comments = [project, ...tasks].flatMap((card) => card.comments);
  const dates = comments.filter((comment) => /approv/i.test(comment.text)).map((comment) => formatDay(comment.date));
  const revisions = comments.filter((comment) => /^revision\b/i.test(comment.text.trim()) || /\bfeedback\b|\bchanges\b/i.test(comment.text)).length;
  return { dates, revisions, note: dates.length ? "" : "No approval comment found yet." };
}

function namedChecklist(project: Card, name: string) {
  const list = findChecklist(project, new RegExp(name, "i"));
  return { present: Boolean(list), items: list ? list.items.map((item) => item.name) : [] };
}

function readinessRows(card: Card | undefined) {
  const keys = ["domain", "ssl", "301", "ga4", "search console", "sitemap", "schema", "form", "backup"];
  const items = card?.checklists.flatMap((list) => list.items) ?? [];
  return keys.map((key) => {
    const match = items.find((item) => item.name.toLowerCase().includes(key));
    return { name: key === "301" ? "301 redirects" : key, ready: Boolean(match?.complete) };
  });
}

function effortSection(project: Card, tasks: Card[], members: Map<string, Member>) {
  let planned = 0;
  for (const card of tasks) {
    const match = card.desc.match(/Points:\s*(\d+)/i);
    if (match) planned += Number(match[1]);
  }
  const ids = new Set([project, ...tasks].flatMap((card) => card.memberIds));
  return {
    planned,
    logged: planned,
    members: [...ids].map((id) => members.get(id)).filter((member): member is Member => Boolean(member)).map((member) => displayMemberName(member.fullName, member.username)),
  };
}

function caseStudyRows(project: Card, tasks: Card[], snapshots: MetricSnapshot[]) {
  const design = tasks.filter((card) => /design/i.test(card.name));
  const dev = tasks.filter((card) => /develop/i.test(card.name));
  const figma = design.some((card) => /figma\.com/i.test(`${card.desc} ${card.comments.map((comment) => comment.text).join(" ")}`));
  const video = dev.some((card) => /video|loom|youtube/i.test(`${card.desc} ${card.comments.map((comment) => comment.text).join(" ")}`));
  const note = [project, ...tasks].some((card) => card.comments.some((comment) => /^case study:/i.test(comment.text.trim())));
  return [
    { name: "Figma link on design cards", ready: figma, detail: figma ? "Found" : "Missing", cardUrl: design[0]?.url || project.url },
    { name: "Build video on development cards", ready: video, detail: video ? "Found" : "Missing", cardUrl: dev[0]?.url || project.url },
    { name: "Case study comment", ready: note, detail: note ? "Found" : "No comment starting Case study:", cardUrl: project.url },
    { name: "Before metrics captured", ready: snapshots.some((item) => item.stage === "before"), detail: snapshots.some((item) => item.stage === "before") ? "Captured" : "Not captured", cardUrl: project.url },
  ];
}

function expectedLaunch(project: Card, tasks: Card[]): string {
  const dates = [project.due, ...tasks.filter((card) => card.listId !== LISTS.done).map((card) => card.due)].filter((value): value is string => Boolean(value));
  if (dates.length === 0) return "Not set";
  return formatDay(dates.sort().at(-1)!);
}

function findChecklist(card: Card, pattern: RegExp): Checklist | undefined {
  return card.checklists.find((list) => pattern.test(list.name.trim()));
}

function ownerName(card: Card, members: Map<string, Member>): string {
  const member = card.memberIds[0] ? members.get(card.memberIds[0]) : undefined;
  return member ? displayMemberName(member.fullName, member.username) : "Unassigned";
}

function primaryLabel(project: Card, labels: Map<string, Label>): Label | null {
  const owned = project.labelIds.map((id) => labels.get(id)).filter((label): label is Label => Boolean(label));
  return owned.find((label) => label.name.trim()) ?? owned[0] ?? null;
}
