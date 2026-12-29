import {
  calendarDaysBetween,
  formatDay,
  formatNthMonth,
  formatPktDateTime,
  formatTodayLabel,
  pktYmd,
  trelloIdCreatedAt,
  weekBounds,
  workingDaysAfter,
  workingDaysUntil,
} from "./dates";
import { extractLinks } from "./links";
import {
  GENERIC_LABELS,
  LIST_NAMES,
  LIST_ORDER,
  LISTS,
  displayMemberName,
  isHiddenFromTeam,
  isRetainerProject,
  isSmallTaskCard,
  projectType,
} from "./lists";
import type {
  BoardSnapshot,
  Card,
  CardView,
  Dashboard,
  Health,
  Label,
  Member,
  ProjectRow,
  ReviewRow,
  SlipRow,
  TeamRow,
} from "./types";

const SKIP_PROJECT_NAMES = new Set(["how this board works"]);

const HEALTH_LABEL: Record<Health, string> = {
  "on-track": "On track",
  "at-risk": "At risk",
  "off-track": "Off track",
};

export function buildDashboard(
  board: BoardSnapshot,
  viewer: { name: string; simulated: boolean },
  now = new Date(),
): Dashboard {
  const today = pktYmd(now);
  const labels = new Map(board.labels.map((label) => [label.id, label]));
  const members = new Map(board.members.map((member) => [member.id, member]));
  const taskCards = board.cards.filter((card) => card.listId !== LISTS.projects && !isSmallTaskCard(card.name));
  const projects = projectRows(board, taskCards, labels, members, today);
  const projectByLabel = indexProjects(projects, board, labels);
  const views = new Map(
    taskCards.map((card) => [card.id, toView(card, labels, members, projectByLabel)]),
  );
  const openTasks = taskCards.filter((card) => card.listId !== LISTS.done && !card.dueComplete);

  const overdue = openTasks
    .filter((card) => overdueDays(card, today) > 0)
    .map((card) => slipRow(card, views, today))
    .sort((a, b) => b.daysLate - a.daysLate || a.card.name.localeCompare(b.card.name));

  const slipped = openTasks
    .filter((card) => slipCount(card) >= 2)
    .map((card) => slipRow(card, views, today))
    .sort((a, b) => b.slips - a.slips || a.card.name.localeCompare(b.card.name));

  const blocked = taskCards
    .filter((card) => card.listId === LISTS.blocked && !card.dueComplete)
    .map((card) => slipRow(card, views, today))
    .sort((a, b) => b.daysBlocked - a.daysBlocked || a.card.name.localeCompare(b.card.name));

  const review = taskCards
    .filter(
      (card) =>
        (card.listId === LISTS.internalReview || card.listId === LISTS.clientReview) && !card.dueComplete,
    )
    .map((card) => reviewRow(card, views, today))
    .sort((a, b) => b.daysWaiting - a.daysWaiting || a.card.name.localeCompare(b.card.name));

  const team = teamRows(board, openTasks, views, today);

  return {
    source: board.source,
    updatedAt: board.fetchedAt,
    updatedLabel: formatPktDateTime(board.fetchedAt),
    today,
    todayLabel: formatTodayLabel(now),
    viewerName: viewer.name,
    simulated: viewer.simulated,
    counts: {
      onTrack: projects.filter((project) => project.health === "on-track").length,
      atRisk: projects.filter((project) => project.health === "at-risk").length,
      offTrack: projects.filter((project) => project.health === "off-track").length,
      overdueTasks: overdue.length,
      waitingOnReview: review.length,
      blockedCards: blocked.length,
    },
    projects,
    overdue,
    slipped,
    blocked,
    review,
    team,
    people: board.members
      .filter((member) => !isHiddenFromTeam(member.fullName))
      .map((member) => ({ id: member.id, name: displayMemberName(member.fullName, member.username) })),
  };
}

function projectRows(
  board: BoardSnapshot,
  taskCards: Card[],
  labels: Map<string, Label>,
  members: Map<string, Member>,
  today: string,
): ProjectRow[] {
  return board.cards
    .filter(
      (card) =>
        card.listId === LISTS.projects &&
        !SKIP_PROJECT_NAMES.has(card.name.trim().toLowerCase()),
    )
    .map((project) => {
      const ownedLabels = project.labelIds
        .map((id) => labels.get(id))
        .filter((label): label is Label => Boolean(label));
      const label = primaryLabel(project, labels);
      const tasks = taskCards.filter((card) => cardMatchesProject(card, project, label));
      const openTasks = tasks.filter((card) => card.listId !== LISTS.done && !card.dueComplete);
      const start = projectStart(project);
      const end = project.due ? pktYmd(project.due) : null;
      const pending = pendingText(openTasks);
      const daysPassed = start ? Math.max(0, calendarDaysBetween(start, today)) : 0;
      const name = projectName(project, label);
      const startText = start ? formatNthMonth(start, today) : "date not set";
      const health = projectHealth(project, tasks, today);
      const lastMove = latestActivity([project, ...tasks]);
      const slips = openTasks.reduce((sum, card) => sum + slipCount(card), 0);
      const views = new Map(tasks.map((card) => [card.id, toView(card, labels, members, new Map())]));
      const tasksByList = LIST_ORDER.map((listId) => ({
        listName: LIST_NAMES[listId] ?? listId,
        cards: tasks.filter((card) => card.listId === listId).map((card) => views.get(card.id)!),
      })).filter((group) => group.cards.length > 0);
      const tasksDone = tasks.filter((card) => card.listId === LISTS.done || card.dueComplete).length;
      const hold = holdingLine(project, openTasks, members, today, health);

      return {
        id: project.id,
        name,
        kind: isRetainerProject(project.name, ownedLabels.map((item) => item.name)) ? "retainer" : "build",
        type: projectType(project.name, ownedLabels.map((item) => item.name)),
        started: start ?? "",
        startedLabel: start ? formatDay(start) : "Not set",
        targetEnd: end,
        targetEndLabel: end ? formatDay(end) : "Not set",
        daysPassed,
        currentPhase: currentPhase(openTasks),
        pendingItems: pending,
        overdueTasks: openTasks.filter((card) => overdueDays(card, today) > 0).length,
        slips,
        daysSinceMovement: lastMove ? Math.max(0, calendarDaysBetween(pktYmd(lastMove), today)) : 0,
        owners: ownerNames(project, members, openTasks.flatMap((card) => card.memberIds)),
        ownerIds: [...new Set([...project.memberIds, ...openTasks.flatMap((card) => card.memberIds)])],
        health: health.health,
        healthLabel: HEALTH_LABEL[health.health],
        healthReason: health.reason,
        statusLine: `${name} - started on ${startText} - Pending ${pending} - ${daysPassed} days passed`,
        tasksDone,
        tasksTotal: tasks.length,
        plannedDays: start && end ? Math.max(0, calendarDaysBetween(start, end)) : null,
        holdOwner: hold.owner,
        holdReason: hold.reason,
        tasksByList,
        overdueItems: openTasks
          .filter((card) => overdueDays(card, today) > 0)
          .map((card) => slipRow(card, views, today)),
        slippedItems: openTasks
          .filter((card) => slipCount(card) >= 2)
          .map((card) => slipRow(card, views, today)),
      };
    });
}

function teamRows(
  board: BoardSnapshot,
  openTasks: Card[],
  views: Map<string, CardView>,
  today: string,
): TeamRow[] {
  const week = weekBounds(today);
  return board.members
    .filter((member) => !isHiddenFromTeam(member.fullName))
    .map((member) => {
      const mine = openTasks.filter((card) => card.memberIds.includes(member.id));
      return {
        memberId: member.id,
        name: displayMemberName(member.fullName, member.username),
        inProgress: mine.filter((card) => card.listId === LISTS.inProgress).map((card) => views.get(card.id)!),
        overdueCount: mine.filter((card) => overdueDays(card, today) > 0).length,
        dueThisWeek: mine.filter((card) => {
          if (!card.due) return false;
          const due = pktYmd(card.due);
          return due >= week.start && due <= week.end;
        }).length,
      };
    });
}

export function overdueDays(card: Card, today: string): number {
  if (!card.due || card.dueComplete || card.listId === LISTS.done) return 0;
  const due = pktYmd(card.due);
  if (due >= today) return 0;
  return calendarDaysBetween(due, today);
}

export function slipCount(card: Card): number {
  let slips = 0;
  for (const change of card.dueHistory) {
    if (!change.oldDue || !change.newDue) continue;
    if (pktYmd(change.newDue) > pktYmd(change.oldDue)) slips += 1;
  }
  return slips;
}

function projectHealth(project: Card, tasks: Card[], today: string): { health: Health; reason: string } {
  const openTasks = tasks.filter((card) => card.listId !== LISTS.done && !card.dueComplete);
  const overdue = openTasks.filter((card) => overdueDays(card, today) > 0);
  if (overdue.length > 0) {
    return { health: "off-track", reason: `${overdue.length} overdue task${overdue.length === 1 ? "" : "s"}` };
  }
  if (project.due && pktYmd(project.due) < today && !project.dueComplete) {
    return { health: "off-track", reason: "Project is past its end date" };
  }
  const lastMove = latestActivity([project, ...tasks]);
  if (lastMove && workingDaysAfter(pktYmd(lastMove), today) >= 5) {
    return { health: "off-track", reason: "No card movement for 5+ working days" };
  }
  const dueSoon = openTasks.some((card) => {
    if (!card.due) return false;
    const until = workingDaysUntil(today, pktYmd(card.due));
    return until >= 0 && until <= 2;
  });
  if (dueSoon) return { health: "at-risk", reason: "Something is due within 2 working days" };
  if (openTasks.some((card) => slipCount(card) >= 2)) {
    return { health: "at-risk", reason: "A card slipped 2+ times" };
  }
  if (openTasks.some((card) => card.listId === LISTS.blocked)) {
    return { health: "at-risk", reason: "A card is blocked" };
  }
  return { health: "on-track", reason: "On track" };
}

function holdingLine(
  project: Card,
  openTasks: Card[],
  members: Map<string, Member>,
  today: string,
  health: { health: Health; reason: string },
): { owner: string; reason: string } {
  if (health.health === "on-track") return { owner: "", reason: "" };
  const overdue = openTasks
    .filter((card) => overdueDays(card, today) > 0)
    .sort((a, b) => overdueDays(b, today) - overdueDays(a, today))[0];
  const blocked = openTasks.find((card) => card.listId === LISTS.blocked);
  const slipped = openTasks.find((card) => slipCount(card) >= 2);
  const focus = overdue || blocked || slipped || openTasks[0];
  if (!focus) {
    return { owner: ownerNames(project, members), reason: health.reason };
  }
  const ownerId = focus.memberIds[0];
  const owner = ownerId ? members.get(ownerId) : undefined;
  return {
    owner: owner ? displayMemberName(owner.fullName, owner.username) : "Unassigned",
    reason: `${focus.name}: ${latestReason(focus).replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim() || "No reason on the card"}`,
  };
}

function pendingText(openTasks: Card[]): string {
  const names = openTasks.map((card) => card.name);
  if (names.length === 0) return "none";
  if (names.length <= 4) return names.join(", ");
  return `${names.slice(0, 4).join(", ")} +${names.length - 4} more`;
}

function currentPhase(openTasks: Card[]): string {
  if (openTasks.length === 0) return "No open tasks";
  const rank = new Map<string, number>(LIST_ORDER.map((id, index) => [id, index]));
  const furthest = [...openTasks].sort((a, b) => (rank.get(b.listId) ?? -1) - (rank.get(a.listId) ?? -1))[0];
  const phase = LIST_NAMES[furthest.listId] ?? "Unknown";
  const blocked = openTasks.some((card) => card.listId === LISTS.blocked);
  if (blocked && furthest.listId !== LISTS.blocked) return `${phase} · Blocked`;
  return phase;
}

function projectStart(project: Card): string | null {
  if (project.start) return pktYmd(project.start);
  const match = project.desc.match(/start date:\s*(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i);
  if (match) {
    const parsed = Date.parse(`${match[1]} 12:00:00 GMT+0500`);
    if (Number.isFinite(parsed)) return pktYmd(new Date(parsed));
  }
  const created = project.createdAt || trelloIdCreatedAt(project.id);
  return created ? pktYmd(created) : null;
}

function projectName(project: Card, label: Label | null): string {
  const stripped = project.name.replace(/\s*[-–]\s*project card\s*$/i, "").trim();
  return stripped || label?.name || project.name;
}

function primaryLabel(project: Card, labels: Map<string, Label>): Label | null {
  const owned = project.labelIds.map((id) => labels.get(id)).filter((label): label is Label => Boolean(label));
  const specific = owned.find((label) => !GENERIC_LABELS.has(label.name.trim().toLowerCase()));
  return specific ?? owned[0] ?? null;
}

function cardMatchesProject(card: Card, project: Card, label: Label | null): boolean {
  if (label && card.labelIds.includes(label.id)) return true;
  if (!label && project.labelIds.some((id) => card.labelIds.includes(id))) return true;
  return false;
}

function indexProjects(
  projects: ProjectRow[],
  board: BoardSnapshot,
  labels: Map<string, Label>,
): Map<string, ProjectRow> {
  const byLabel = new Map<string, ProjectRow>();
  for (const project of projects) {
    const card = board.cards.find((item) => item.id === project.id);
    if (!card) continue;
    const label = primaryLabel(card, labels);
    if (label && !byLabel.has(label.id)) byLabel.set(label.id, project);
  }
  return byLabel;
}

function toView(
  card: Card,
  labels: Map<string, Label>,
  members: Map<string, Member>,
  projectByLabel: Map<string, ProjectRow>,
): CardView {
  const label =
    card.labelIds.map((id) => labels.get(id)).find((item) => item && !GENERIC_LABELS.has(item.name.trim().toLowerCase())) ??
    card.labelIds.map((id) => labels.get(id)).find(Boolean) ??
    null;
  const project = label ? projectByLabel.get(label.id) : undefined;
  const ownerId = card.memberIds[0] ?? null;
  const owner = ownerId ? members.get(ownerId) : undefined;
  return {
    id: card.id,
    name: card.name,
    url: card.url,
    listId: card.listId,
    listName: LIST_NAMES[card.listId] ?? "Unknown list",
    project: project?.name || label?.name || "No project",
    projectId: project?.id ?? null,
    labelColor: label?.color || "black",
    ownerId,
    ownerName: owner ? displayMemberName(owner.fullName, owner.username) : "Unassigned",
    due: card.due,
    dueLabel: card.due ? formatDay(card.due) : "No due date",
    complete: card.dueComplete,
  };
}

function slipRow(card: Card, views: Map<string, CardView>, today: string): SlipRow {
  const blockedFrom = card.enteredListAt || card.lastActivityAt;
  return {
    card: views.get(card.id)!,
    dueLabel: card.due ? formatDay(card.due) : "No due date",
    daysLate: overdueDays(card, today),
    slips: slipCount(card),
    daysBlocked: card.listId === LISTS.blocked ? Math.max(0, calendarDaysBetween(pktYmd(blockedFrom), today)) : 0,
    latestReason: latestReason(card),
  };
}

function reviewRow(card: Card, views: Map<string, CardView>, today: string): ReviewRow {
  const waitingFrom = card.enteredListAt || card.lastActivityAt;
  return {
    card: views.get(card.id)!,
    daysWaiting: Math.max(0, calendarDaysBetween(pktYmd(waitingFrom), today)),
    links: extractLinks(card),
  };
}

function ownerNames(project: Card, members: Map<string, Member>, extraIds: string[] = []): string {
  const names = [...new Set([...project.memberIds, ...extraIds])]
    .map((id) => members.get(id))
    .filter((member): member is Member => Boolean(member))
    .map((member) => displayMemberName(member.fullName, member.username));
  return names.length > 0 ? names.join(", ") : "Unassigned";
}

function latestComment(card: Card) {
  return [...card.comments].sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

function latestReason(card: Card): string {
  const comment = latestComment(card);
  if (comment?.text.trim()) return readableDates(comment.text.trim()) || "No reason on the card";
  const desc = card.desc.trim();
  if (!desc) return "No reason on the card";
  const line = desc.split("\n").find((item) => item.trim())?.trim() || "No reason on the card";
  return readableDates(line) || "No reason on the card";
}

function readableDates(text: string): string {
  return text
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (iso) => formatDay(iso))
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function latestActivity(cards: Card[]): string | null {
  let latest: string | null = null;
  for (const card of cards) {
    if (!latest || card.lastActivityAt > latest) latest = card.lastActivityAt;
  }
  return latest;
}
