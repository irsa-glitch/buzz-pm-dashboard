"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Shell } from "@/components/Shell";
import { readJson } from "@/lib/readJson";
import type { Dashboard, Health, ProjectRow, ReviewRow, SlipRow } from "@/lib/types";

type Tab = "board" | "timeline" | "team";
type TileFilter = "all" | Health | "overdue" | "review" | "blocked";

export function Home() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("board");
  const [filter, setFilter] = useState<TileFilter>("all");
  const [personId, setPersonId] = useState("all");
  const [openId, setOpenId] = useState<string | null>(null);

  async function refresh() {
    const response = await fetch("/api/dashboard", { cache: "no-store", credentials: "same-origin" });
    const body = await readJson(response);
    if (response.status === 401) {
      window.location.reload();
      return;
    }
    if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "Could not load");
    setData(body as unknown as Dashboard);
  }

  useEffect(() => {
    refresh().catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load"));
  }, []);

  useEffect(() => {
    if (!openId) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  const health = filter === "on-track" || filter === "at-risk" || filter === "off-track" ? filter : "all";
  const cardFilter = filter === "overdue" || filter === "review" || filter === "blocked" ? filter : null;

  const matchingCards = useMemo(() => {
    if (!data || !cardFilter) return [];
    const rows =
      cardFilter === "overdue"
        ? data.overdue.map((row) => cardItem(row, `${row.daysLate}d late`))
        : cardFilter === "blocked"
          ? data.blocked.map((row) => cardItem(row, row.daysBlocked > 0 ? `${row.daysBlocked}d blocked` : row.card.listName))
          : data.review.map((row) => reviewItem(row));
    return rows.filter((row) => personId === "all" || row.ownerId === personId);
  }, [data, cardFilter, personId]);

  const projects = useMemo(() => {
    if (!data) return [];
    const rank: Record<Health, number> = { "off-track": 0, "at-risk": 1, "on-track": 2 };
    const matchingCardIds = new Set(matchingCards.map((row) => row.id));
    const matchingProjectIds = new Set(matchingCards.map((row) => row.projectId).filter(Boolean));
    const matchingProjectNames = new Set(matchingCards.map((row) => row.project));
    return data.projects
      .filter((project) => health === "all" || project.health === health)
      .filter(
        (project) =>
          !cardFilter ||
          matchingProjectIds.has(project.id) ||
          matchingProjectNames.has(project.name) ||
          project.tasksByList.some((group) => group.cards.some((card) => matchingCardIds.has(card.id))),
      )
      .filter((project) => personId === "all" || project.ownerIds.includes(personId) || projectHasPerson(project, personId))
      .sort((a, b) => rank[a.health] - rank[b.health] || a.name.localeCompare(b.name));
  }, [data, health, personId, cardFilter, matchingCards]);

  const open = data?.projects.find((project) => project.id === openId) ?? null;
  const holds = useMemo(() => {
    if (!data) return [];
    const rows = [...data.overdue, ...data.blocked.filter((row) => !data.overdue.some((item) => item.card.id === row.card.id))];
    return rows
      .filter((row) => personId === "all" || row.card.ownerId === personId)
      .filter((row) => health === "all" || projects.some((project) => project.id === row.card.projectId))
      .slice(0, 8);
  }, [data, personId, health, projects]);

  function toggleFilter(next: TileFilter) {
    setFilter((current) => (current === next ? "all" : next));
    setTab("board");
  }

  return (
    <Shell projects={data?.projects ?? []}>
    <main className="shell">
      <header className="topbar">
        <div>
          <h1>Project health</h1>
          <p>{data ? `Updated ${data.updatedLabel} PKT` : "Loading"}</p>
        </div>
        <div className="top-actions">
          <nav className="tabs" aria-label="Views">
            {(["board", "timeline", "team"] as Tab[]).map((item) => (
              <button key={item} type="button" className={tab === item ? "on" : ""} onClick={() => setTab(item)}>
                {item === "board" ? "Board" : item === "timeline" ? "Timeline" : "Team"}
              </button>
            ))}
          </nav>
          <button type="button" className="ghost" onClick={() => refresh().catch((err: Error) => setError(err.message))}>
            Refresh
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              fetch("/api/lock", { method: "POST" }).finally(() => window.location.reload());
            }}
          >
            Lock
          </button>
        </div>
      </header>

      {data?.source === "sample" && <p className="note">Sample data until Trello credentials are added.</p>}
      {error && <p className="error">{error}</p>}

      {data && (
        <>
          <section className="tiles" aria-label="Status">
            <Tile label="On track" value={data.counts.onTrack} tone="green" active={filter === "on-track"} onClick={() => toggleFilter("on-track")} />
            <Tile label="At risk" value={data.counts.atRisk} tone="amber" active={filter === "at-risk"} onClick={() => toggleFilter("at-risk")} />
            <Tile label="Off track" value={data.counts.offTrack} tone="red" active={filter === "off-track"} onClick={() => toggleFilter("off-track")} />
            <Tile label="Overdue" value={data.counts.overdueTasks} tone="red" active={filter === "overdue"} onClick={() => toggleFilter("overdue")} />
            <Tile label="Waiting on review" value={data.counts.waitingOnReview} tone="amber" active={filter === "review"} onClick={() => toggleFilter("review")} />
            <Tile label="Blocked" value={data.counts.blockedCards} tone="red" active={filter === "blocked"} onClick={() => toggleFilter("blocked")} />
          </section>

          <div className="filters">
            <select value={personId} onChange={(event) => setPersonId(event.target.value)} aria-label="Person">
              <option value="all">All people</option>
              {data.people.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
            {filter !== "all" && (
              <button type="button" className="ghost" onClick={() => setFilter("all")}>
                Show all
              </button>
            )}
            {filter !== "all" && <p className="filter-label">Showing {filterLabel(filter)}</p>}
          </div>

          {tab === "board" && cardFilter && (
            <section className="card-list" aria-label={filterLabel(cardFilter)}>
              {matchingCards.length === 0 && <p className="quiet">No matching cards.</p>}
              {matchingCards.map((row) => (
                <a key={row.id} className="card-row" href={row.url} target="_blank" rel="noreferrer">
                  <strong>{row.name}</strong>
                  <span>{row.project}</span>
                  <span>{row.ownerName}</span>
                  <span>{row.dueLabel}</span>
                  <span>{row.meta}</span>
                </a>
              ))}
            </section>
          )}

          {tab === "board" && (!cardFilter || projects.length > 0) && (
            <section className={`board${cardFilter ? " solo" : ""}`}>
              <div className="grid">
                {(["Website", "SEO", "Maintenance"] as const).map((type) => {
                  const rows = projects.filter((project) => project.type === type);
                  if (rows.length === 0) return null;
                  return (
                    <div key={type} className="type-group">
                      <h2>{type}</h2>
                      {rows.map((project) => (
                        <Link key={project.id} href={`/projects/${project.id}`} className={`card ${project.health}`}>
                          <span className="card-top">
                            <strong>{project.name}</strong>
                            <span className={`pill ${project.health}`}>{project.healthLabel}</span>
                          </span>
                          <span className="phase">{project.currentPhase}</span>
                          <span className="progress" aria-hidden="true">
                            <span style={{ width: `${progressPct(project)}%` }} />
                          </span>
                          <span className="meta">
                            {project.tasksDone}/{project.tasksTotal} tasks
                            <span>
                              {project.daysPassed}
                              {project.plannedDays != null ? ` of ${project.plannedDays}` : ""} days
                            </span>
                          </span>
                          {project.health !== "on-track" && (
                            <span className="hold">
                              {project.holdOwner} · {project.holdReason}
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  );
                })}
              </div>

              {!cardFilter && (
                <aside className="holds">
                  <h2>Holding it up</h2>
                  {holds.length === 0 && <p className="quiet">Nothing blocking.</p>}
                  {holds.map((row) => (
                    <button key={row.card.id} type="button" className="hold-row" onClick={() => row.card.projectId && setOpenId(row.card.projectId)}>
                      <strong>{row.card.name}</strong>
                      <span>
                        {row.card.ownerName} · {holdMeta(row)}
                      </span>
                      <span className="quiet">{row.latestReason}</span>
                    </button>
                  ))}
                </aside>
              )}
            </section>
          )}

          {tab === "timeline" && <Timeline projects={projects} today={data.today} />}
          {tab === "team" && <Team data={data} personId={personId} />}
        </>
      )}

      {open && <Drawer project={open} today={data?.today ?? ""} onClose={() => setOpenId(null)} />}
    </main>
    </Shell>
  );
}

function Tile({
  label,
  value,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: number;
  tone?: string;
  active?: boolean;
  onClick?: () => void;
}) {
  const className = `tile${tone ? ` ${tone}` : ""}${active ? " active" : ""}`;
  return (
    <button type="button" className={className} onClick={onClick} aria-pressed={active}>
      <strong>{value}</strong>
      <span>{label}</span>
    </button>
  );
}

function Drawer({ project, today, onClose }: { project: ProjectRow; today: string; onClose: () => void }) {
  return (
    <div className="drawer-wrap">
      <button type="button" className="scrim" aria-label="Close" onClick={onClose} />
      <aside className="drawer">
        <header>
          <div>
            <span className={`pill ${project.health}`}>{project.healthLabel}</span>
            <h2>{project.name}</h2>
            <p className="quiet">{project.statusLine}</p>
          </div>
          <button type="button" className="ghost" onClick={onClose}>
            Close
          </button>
        </header>
        <dl className="facts">
          <div><dt>Phase</dt><dd>{project.currentPhase}</dd></div>
          <div><dt>Progress</dt><dd>{project.tasksDone}/{project.tasksTotal}</dd></div>
          <div><dt>Days</dt><dd>{project.daysPassed}{project.plannedDays != null ? ` of ${project.plannedDays}` : ""}</dd></div>
          <div><dt>Owners</dt><dd>{project.owners}</dd></div>
        </dl>
        {project.health !== "on-track" && <p className="hold">{project.holdOwner} · {project.holdReason}</p>}
        <MiniTimeline project={project} today={today} />
        <h3>Overdue</h3>
        {project.overdueItems.length === 0 && <p className="quiet">None</p>}
        {project.overdueItems.map((row) => (
          <p key={row.card.id}>{row.card.name} · {row.daysLate}d · {row.card.ownerName}</p>
        ))}
        <h3>Slips</h3>
        {project.slippedItems.length === 0 && <p className="quiet">None</p>}
        {project.slippedItems.map((row) => (
          <p key={row.card.id}>{row.card.name} · {row.slips} slips</p>
        ))}
        <h3>Tasks</h3>
        {project.tasksByList.map((group) => (
          <div key={group.listName} className="task-group">
            <h4>{group.listName}</h4>
            {group.cards.map((card) => (
              <p key={card.id}>
                <a href={card.url} target="_blank" rel="noreferrer">{card.name}</a>
                <span>{card.ownerName} · {card.dueLabel}</span>
              </p>
            ))}
          </div>
        ))}
      </aside>
    </div>
  );
}

function Timeline({ projects, today }: { projects: ProjectRow[]; today: string }) {
  const dated = projects.filter((project) => project.started);
  if (dated.length === 0) return <p className="quiet">No dated projects.</p>;
  const min = dated.map((project) => project.started).reduce((a, b) => (a < b ? a : b));
  const max = [...dated.map((project) => project.targetEnd || today), today].reduce((a, b) => (a > b ? a : b));
  const span = Math.max(1, dayNumber(max) - dayNumber(min));
  const todayLeft = ((dayNumber(today) - dayNumber(min)) / span) * 100;
  return (
    <section className="timeline">
      {dated.map((project) => {
        const end = project.targetEnd || today;
        const left = ((dayNumber(project.started) - dayNumber(min)) / span) * 100;
        const width = Math.max(1.5, ((dayNumber(end) - dayNumber(project.started)) / span) * 100);
        return (
          <div className="time-row" key={project.id}>
            <span>{project.name}</span>
            <div className="track">
              <i className={project.health} style={{ left: `${left}%`, width: `${width}%` }} />
              <b style={{ left: `${todayLeft}%` }} />
            </div>
          </div>
        );
      })}
    </section>
  );
}

function MiniTimeline({ project, today }: { project: ProjectRow; today: string }) {
  if (!project.started) return null;
  return (
    <div className="mini">
      <span>{project.startedLabel}</span>
      <div className="track">
        <i className={project.health} style={{ left: "0%", width: "100%" }} />
        <b style={{ left: `${todayMark(project, today)}%` }} />
      </div>
      <span>{project.targetEndLabel}</span>
    </div>
  );
}

function Team({ data, personId }: { data: Dashboard; personId: string }) {
  return (
    <section className="team">
      {data.team
        .filter((row) => personId === "all" || row.memberId === personId)
        .map((row) => (
          <article key={row.memberId}>
            <strong>{row.name}</strong>
            <span>{row.inProgress.length} in progress</span>
            <span>{row.overdueCount} overdue</span>
            <span>{row.dueThisWeek} due this week</span>
            <p>{row.inProgress.map((card) => card.name).join(" · ") || "No card in progress"}</p>
          </article>
        ))}
    </section>
  );
}

function progressPct(project: ProjectRow): number {
  if (project.tasksTotal === 0) return 0;
  return Math.round((project.tasksDone / project.tasksTotal) * 100);
}

function filterLabel(filter: TileFilter): string {
  if (filter === "on-track") return "on track";
  if (filter === "at-risk") return "at risk";
  if (filter === "off-track") return "off track";
  if (filter === "overdue") return "overdue";
  if (filter === "review") return "waiting on review";
  if (filter === "blocked") return "blocked";
  return "all";
}

function cardItem(row: SlipRow, meta: string) {
  return {
    id: row.card.id,
    name: row.card.name,
    url: row.card.url,
    project: row.card.project,
    projectId: row.card.projectId,
    ownerId: row.card.ownerId,
    ownerName: row.card.ownerName,
    dueLabel: row.dueLabel,
    meta,
  };
}

function reviewItem(row: ReviewRow) {
  return {
    id: row.card.id,
    name: row.card.name,
    url: row.card.url,
    project: row.card.project,
    projectId: row.card.projectId,
    ownerId: row.card.ownerId,
    ownerName: row.card.ownerName,
    dueLabel: row.card.dueLabel,
    meta: `${row.daysWaiting}d waiting`,
  };
}

function holdMeta(row: SlipRow): string {
  if (row.daysLate > 0) return `${row.daysLate}d late`;
  if (row.daysBlocked > 0) return `${row.daysBlocked}d blocked`;
  return row.card.listName;
}

function projectHasPerson(project: ProjectRow, personId: string): boolean {
  return project.tasksByList.some((group) => group.cards.some((card) => card.ownerId === personId));
}

function dayNumber(ymd: string): number {
  return Math.round(Date.parse(`${ymd}T00:00:00+05:00`) / 86_400_000);
}

function todayMark(project: ProjectRow, today: string): number {
  if (!project.started || !project.targetEnd) return 100;
  const span = Math.max(1, dayNumber(project.targetEnd) - dayNumber(project.started));
  return Math.min(100, Math.max(0, ((dayNumber(today) - dayNumber(project.started)) / span) * 100));
}
