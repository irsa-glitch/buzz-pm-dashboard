"use client";

import Link from "next/link";
import type { ProjectRow } from "@/lib/types";

const TYPES = ["Website", "SEO", "Maintenance"] as const;

export function Shell({
  projects,
  activeId,
  children,
}: {
  projects: ProjectRow[];
  activeId?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/" className="brand">
          Project health
        </Link>
        {TYPES.map((type) => {
          const rows = projects.filter((project) => project.type === type);
          if (rows.length === 0) return null;
          return (
            <div key={type} className="side-group">
              <p>{type}</p>
              {rows.map((project) => (
                <Link key={project.id} href={`/projects/${project.id}`} className={project.id === activeId ? "on" : ""}>
                  <span className={`dot ${project.health}`} />
                  {project.name}
                </Link>
              ))}
            </div>
          );
        })}
      </aside>
      <div className="app-main">{children}</div>
    </div>
  );
}
