export type Health = "on-track" | "at-risk" | "off-track";

export type Label = {
  id: string;
  name: string;
  color: string;
};

export type Member = {
  id: string;
  fullName: string;
  username: string;
};

export type Comment = {
  id: string;
  text: string;
  date: string;
  author: string;
};

export type Attachment = {
  id: string;
  name: string;
  url: string;
};

export type CheckItem = {
  id: string;
  name: string;
  complete: boolean;
  due: string | null;
};

export type Checklist = {
  id: string;
  name: string;
  items: CheckItem[];
};

export type DueChange = {
  date: string;
  oldDue: string | null;
  newDue: string | null;
};

export type Card = {
  id: string;
  name: string;
  desc: string;
  url: string;
  listId: string;
  due: string | null;
  dueComplete: boolean;
  start: string | null;
  lastActivityAt: string;
  createdAt: string;
  labelIds: string[];
  memberIds: string[];
  comments: Comment[];
  attachments: Attachment[];
  checklists: Checklist[];
  dueHistory: DueChange[];
  enteredListAt: string | null;
};

export type BoardSnapshot = {
  source: "trello" | "sample";
  fetchedAt: string;
  boardUrl: string;
  members: Member[];
  labels: Label[];
  cards: Card[];
};

export type ReviewLink = {
  url: string;
  label: string;
};

export type CardView = {
  id: string;
  name: string;
  url: string;
  listId: string;
  listName: string;
  project: string;
  projectId: string | null;
  labelColor: string;
  ownerId: string | null;
  ownerName: string;
  due: string | null;
  dueLabel: string;
  complete: boolean;
};

export type ProjectRow = {
  id: string;
  name: string;
  kind: "build" | "retainer";
  type: "Website" | "SEO" | "Maintenance";
  started: string;
  startedLabel: string;
  targetEnd: string | null;
  targetEndLabel: string;
  daysPassed: number;
  currentPhase: string;
  pendingItems: string;
  overdueTasks: number;
  slips: number;
  daysSinceMovement: number;
  owners: string;
  ownerIds: string[];
  health: Health;
  healthLabel: string;
  healthReason: string;
  statusLine: string;
  tasksDone: number;
  tasksTotal: number;
  plannedDays: number | null;
  holdOwner: string;
  holdReason: string;
  tasksByList: { listName: string; cards: CardView[] }[];
  overdueItems: SlipRow[];
  slippedItems: SlipRow[];
};

export type SlipRow = {
  card: CardView;
  dueLabel: string;
  daysLate: number;
  slips: number;
  daysBlocked: number;
  latestReason: string;
};

export type ReviewRow = {
  card: CardView;
  daysWaiting: number;
  links: ReviewLink[];
};

export type TeamRow = {
  memberId: string;
  name: string;
  inProgress: CardView[];
  overdueCount: number;
  dueThisWeek: number;
};

export type Dashboard = {
  source: "trello" | "sample";
  updatedAt: string;
  updatedLabel: string;
  today: string;
  todayLabel: string;
  viewerName: string;
  simulated: boolean;
  counts: {
    onTrack: number;
    atRisk: number;
    offTrack: number;
    overdueTasks: number;
    waitingOnReview: number;
    blockedCards: number;
  };
  projects: ProjectRow[];
  overdue: SlipRow[];
  slipped: SlipRow[];
  blocked: SlipRow[];
  review: ReviewRow[];
  team: TeamRow[];
  people: { id: string; name: string }[];
};
