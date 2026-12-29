export const BOARD_ID = "686e1af11c82c8d10efb0c13";
export const BOARD_URL = "https://trello.com/b/dOsUuF56/project-management";

export const LISTS = {
  projects: "6ae47c0035282502e38f9e2e",
  backlog: "693940d350f7ad2999b9dd08",
  thisWeek: "686e1af92639c7f80a9eec38",
  inProgress: "686e1b06ece6a8695beadf0c",
  internalReview: "686e1b0ac84c08227bb3e890",
  clientReview: "698b061617e9ddad06d681b7",
  blocked: "6a5f67f796811c13e2f11df8",
  done: "686e1b0d5ce3d3fbe982639e",
} as const;

export const LIST_NAMES: Record<string, string> = {
  [LISTS.projects]: "Projects",
  [LISTS.backlog]: "Backlog",
  [LISTS.thisWeek]: "This Week",
  [LISTS.inProgress]: "In Progress",
  [LISTS.internalReview]: "Internal Review / QA",
  [LISTS.clientReview]: "Client Review",
  [LISTS.blocked]: "Blocked",
  [LISTS.done]: "Done",
};

export const LIST_ORDER = [
  LISTS.backlog,
  LISTS.thisWeek,
  LISTS.inProgress,
  LISTS.internalReview,
  LISTS.clientReview,
  LISTS.blocked,
  LISTS.done,
];

export const GENERIC_LABELS = new Set(["maintenance website", "in-house", "inhouse"]);

export function isHiddenFromTeam(name: string): boolean {
  const normalized = name.trim().toLowerCase();
  return normalized === "hamza" || normalized.startsWith("irsa");
}

export function displayMemberName(fullName: string, username = ""): string {
  const name = fullName.trim();
  if (username.trim().toLowerCase() === "buzzprojectmanager") return "Arfah";
  if (name.toLowerCase() === "buzz project manager") return "Arfah";
  return name || "Unassigned";
}

export function isSmallTaskCard(name: string): boolean {
  return /^small tasks\b/i.test(name.trim());
}

export function isRetainerProject(name: string, labelNames: string[]): boolean {
  const haystack = `${name} ${labelNames.join(" ")}`.toLowerCase();
  return /\b(seo|maintenance|social)\b/.test(haystack);
}

export function projectType(name: string, labelNames: string[]): "Website" | "SEO" | "Maintenance" {
  const haystack = `${name} ${labelNames.join(" ")}`.toLowerCase();
  if (/\bseo\b/.test(haystack)) return "SEO";
  if (/\bmaintenance\b/.test(haystack)) return "Maintenance";
  return "Website";
}
