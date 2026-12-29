"use client";

import { useEffect, useState } from "react";
import { Shell } from "@/components/Shell";
import { readJson } from "@/lib/readJson";
import type { ProjectReport } from "@/lib/report";
import type { Dashboard } from "@/lib/types";

export function Report({ projectId }: { projectId: string }) {
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [report, setReport] = useState<ProjectReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      fetch("/api/dashboard", { cache: "no-store", credentials: "same-origin" }).then(readJson),
      fetch(`/api/projects/${projectId}`, { cache: "no-store", credentials: "same-origin" }).then(readJson),
    ])
      .then(([board, detail]) => {
        if (typeof board.error === "string") throw new Error(board.error);
        if (typeof detail.error === "string") throw new Error(detail.error);
        setDash(board as unknown as Dashboard);
        setReport(detail as unknown as ProjectReport);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load"));
  }, [projectId]);

  if (error) return <p className="error shell">{error}</p>;
  if (!dash || !report) return <p className="shell">Loading</p>;

  return (
    <Shell projects={dash.projects} activeId={report.id}>
      <main className="report">
        <header className="report-head">
          <div>
            <p className="quiet">{report.type}</p>
            <h1>{report.name}</h1>
          </div>
          <a href={report.cardUrl} target="_blank" rel="noreferrer">
            Open project card
          </a>
        </header>

        <section className="kpis">
          <Kpi label="Health" value={report.healthLabel} tone={report.health} />
          <Kpi label="Days since start" value={String(report.daysSinceStart)} />
          <Kpi label="Planned launch" value={report.plannedLaunch} />
          <Kpi label="Expected launch" value={report.expectedLaunch} />
        </section>
        <p className="hold-line">{report.holding || "Nothing holding it up."}</p>

        {report.type !== "Website" && (
          <section className="panel">
            <h2>Available now</h2>
            <p className="quiet">The {report.type} report theme is not defined yet. These are the open cards on this project.</p>
            <TaskTable rows={report.tasks} />
          </section>
        )}

        {report.type === "Website" && (
          <>
            <section className="panel">
              <h2>Pages</h2>
              <div className="funnel">
                <span>{report.pages.designed} designed</span>
                <span>{report.pages.developed} of {report.pages.total} developed</span>
                <span>{report.pages.qa} in QA</span>
                <span>{report.pages.done} done</span>
              </div>
              {report.pages.note && <p className="quiet">{report.pages.note}</p>}
              {report.pages.rows.map((row) => (
                <a key={row.name} className="line" href={row.cardUrl} target="_blank" rel="noreferrer">
                  <strong>{row.name}</strong>
                  <span>{row.designed ? "Designed" : "Not designed"}</span>
                  <span>{row.developed ? "Developed" : "Not developed"}</span>
                  <span>{row.qa ? "QA" : "Not in QA"}</span>
                </a>
              ))}
            </section>

            <section className="split">
              <Pending title="Our side" rows={report.pending.ours} />
              <Pending title="Client side" rows={report.pending.client} />
            </section>

            <section className="panel">
              <h2>Scope coverage</h2>
              {!report.scope.present && <p className="quiet">Scope checklist not added yet</p>}
              {report.scope.present && <p>{report.scope.pct}% done</p>}
              {report.scope.items.map((item) => (
                <p key={item.name} className="line">
                  <strong>{item.name}</strong>
                  <span>{item.state}{item.due ? ` · ${item.due}` : ""}</span>
                </p>
              ))}
            </section>

            <section className="panel">
              <h2>Launch checklists</h2>
              {report.launch.note && <p className="quiet">{report.launch.note}</p>}
              {report.launch.pre && <ChecklistScore title="Pre-launch" score={report.launch.pre} />}
              {report.launch.post && <ChecklistScore title="Post-launch" score={report.launch.post} />}
            </section>

            <section className="panel">
              <h2>Before vs after</h2>
              {report.metrics.note && <p className="quiet">{report.metrics.note}</p>}
              <p className="quiet">Old site: {report.metrics.oldUrl || "missing"} · New site: {report.metrics.newUrl || "missing"}</p>
              {report.metrics.snapshots.map((shot) => (
                <p key={shot.stage} className="line">
                  <strong>{shot.stage}</strong>
                  <span>
                    Mobile {shot.mobile.performance ?? "—"} / SEO {shot.mobile.seo ?? "—"} · Desktop {shot.desktop.performance ?? "—"}
                    {shot.cwv.lcp != null ? ` · LCP ${shot.cwv.lcp}` : ""}
                  </span>
                </p>
              ))}
              <p className="quiet">Traffic and leads: {report.metrics.trafficNote}</p>
            </section>

            <section className="panel">
              <h2>Timeline</h2>
              {report.timeline.map((row) => (
                <a key={row.phase} className="line" href={row.cardUrl || report.cardUrl} target="_blank" rel="noreferrer">
                  <strong>{row.phase}</strong>
                  <span>Planned {row.planned} · Actual {row.actual} · {row.moves} date notes</span>
                  {row.reason && <span className="quiet">{row.reason}</span>}
                </a>
              ))}
            </section>

            <section className="panel">
              <h2>Client inputs</h2>
              {!report.inputs.present && <p className="quiet">Client inputs checklist not added yet. Waiting {report.inputs.daysWaiting} days since start.</p>}
              {report.inputs.items.map((item) => (
                <p key={item.name}>{item.done ? "Received" : "Waiting"} · {item.name}</p>
              ))}
            </section>

            <section className="panel">
              <h2>Approvals and revisions</h2>
              <p>{report.approvals.revisions} revision or feedback notes</p>
              {report.approvals.dates.map((date) => (
                <p key={date}>Approval mentioned {date}</p>
              ))}
              {report.approvals.note && <p className="quiet">{report.approvals.note}</p>}
            </section>

            <section className="panel">
              <h2>Out of scope</h2>
              {!report.outOfScope.present && <p className="quiet">Out of scope checklist not added yet</p>}
              {report.outOfScope.items.map((item) => (
                <p key={item}>{item}</p>
              ))}
            </section>

            <section className="panel">
              <h2>Launch readiness</h2>
              <div className="ready-grid">
                {report.readiness.map((item) => (
                  <span key={item.name} className={item.ready ? "ready" : ""}>
                    {item.name}: {item.ready ? "Ready" : "Not ready"}
                  </span>
                ))}
              </div>
            </section>

            <section className="panel">
              <h2>Effort</h2>
              <p>{report.effort.planned} points planned · {report.effort.logged} logged from card points</p>
              <p className="quiet">{report.effort.members.join(", ") || "No members listed"}</p>
            </section>

            <section className="panel">
              <h2>Case study readiness</h2>
              {report.caseStudy.map((item) => (
                <a key={item.name} className="line" href={item.cardUrl} target="_blank" rel="noreferrer">
                  <strong>{item.name}</strong>
                  <span>{item.ready ? "Ready" : item.detail}</span>
                </a>
              ))}
            </section>
          </>
        )}
      </main>
    </Shell>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className={`kpi ${tone ?? ""}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Pending({ title, rows }: { title: string; rows: ProjectReport["pending"]["ours"] }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {rows.length === 0 && <p className="quiet">None</p>}
      {rows.map((row) => (
        <a key={row.cardUrl + row.name} className="line" href={row.cardUrl} target="_blank" rel="noreferrer">
          <strong>{row.name}</strong>
          <span>{row.owner} · {row.days}d waiting</span>
        </a>
      ))}
    </section>
  );
}

function ChecklistScore({ title, score }: { title: string; score: { done: number; total: number; failing: string[]; cardUrl: string } }) {
  return (
    <div>
      <a href={score.cardUrl} target="_blank" rel="noreferrer">{title}: {score.done}/{score.total}</a>
      {score.failing.map((item) => (
        <p key={item} className="quiet">{item}</p>
      ))}
    </div>
  );
}

function TaskTable({ rows }: { rows: ProjectReport["tasks"] }) {
  return (
    <>
      {rows.map((row) => (
        <a key={row.cardUrl} className="line" href={row.cardUrl} target="_blank" rel="noreferrer">
          <strong>{row.name}</strong>
          <span>{row.list} · {row.owner} · {row.due}</span>
        </a>
      ))}
    </>
  );
}
