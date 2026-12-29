export const TZ = "Asia/Karachi";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export function pktYmd(input: string | Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof input === "string" ? new Date(input) : input);
}

export function pktWeekday(ymd: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    weekday: "short",
  }).format(noonPkt(ymd));
}

export function isWeekend(ymd: string): boolean {
  const day = pktWeekday(ymd);
  return day === "Sat" || day === "Sun";
}

export function addDays(ymd: string, days: number): string {
  const date = noonPkt(ymd);
  date.setUTCDate(date.getUTCDate() + days);
  return pktYmd(date);
}

export function calendarDaysBetween(fromYmd: string, toYmd: string): number {
  const from = Date.parse(`${fromYmd}T00:00:00+05:00`);
  const to = Date.parse(`${toYmd}T00:00:00+05:00`);
  return Math.round((to - from) / 86_400_000);
}

/** Working days strictly after fromYmd, up to and including toYmd. */
export function workingDaysAfter(fromYmd: string, toYmd: string): number {
  if (toYmd <= fromYmd) return 0;
  let count = 0;
  let cursor = addDays(fromYmd, 1);
  while (cursor <= toYmd) {
    if (!isWeekend(cursor)) count += 1;
    cursor = addDays(cursor, 1);
  }
  return count;
}

export function workingDaysUntil(fromYmd: string, toYmd: string): number {
  if (toYmd < fromYmd) return -1;
  if (toYmd === fromYmd) return 0;
  return workingDaysAfter(fromYmd, toYmd);
}

export function ordinal(n: number): string {
  const mod = n % 100;
  if (mod >= 11 && mod <= 13) return `${n}th`;
  if (n % 10 === 1) return `${n}st`;
  if (n % 10 === 2) return `${n}nd`;
  if (n % 10 === 3) return `${n}rd`;
  return `${n}th`;
}

export function formatNthMonth(ymd: string, todayYmd = pktYmd()): string {
  const date = noonPkt(ymd);
  const day = Number(
    new Intl.DateTimeFormat("en-US", { timeZone: TZ, day: "numeric" }).format(date),
  );
  const monthIndex =
    Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "numeric" }).format(date)) - 1;
  const year = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric" }).format(date);
  const todayYear = todayYmd.slice(0, 4);
  const month = MONTHS[monthIndex] ?? "";
  return year === todayYear ? `${ordinal(day)} ${month}` : `${ordinal(day)} ${month} ${year}`;
}

export function formatDay(isoOrYmd: string): string {
  const ymd = isoOrYmd.length === 10 ? isoOrYmd : pktYmd(isoOrYmd);
  const date = noonPkt(ymd);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatTodayLabel(now = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);
}

export function formatPktDateTime(input: string | Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(typeof input === "string" ? new Date(input) : input);
}

export function weekBounds(todayYmd: string): { start: string; end: string } {
  const weekday = pktWeekday(todayYmd);
  const offset: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const start = addDays(todayYmd, -(offset[weekday] ?? 0));
  return { start, end: addDays(start, 6) };
}

export function dueAtPktEvening(ymd: string): string {
  return new Date(`${ymd}T18:00:00+05:00`).toISOString();
}

export function trelloIdCreatedAt(id: string): string | null {
  if (!/^[a-f0-9]{24}$/i.test(id)) return null;
  const seconds = Number.parseInt(id.slice(0, 8), 16);
  if (!Number.isFinite(seconds)) return null;
  return new Date(seconds * 1000).toISOString();
}

function noonPkt(ymd: string): Date {
  return new Date(`${ymd}T12:00:00+05:00`);
}
