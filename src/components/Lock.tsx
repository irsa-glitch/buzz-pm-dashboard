"use client";

import { FormEvent, useState } from "react";
import { readJson } from "@/lib/readJson";

export function Lock({ configured }: { configured: boolean }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!configured || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ password }),
      });
      const body = await readJson(response);
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : "Could not unlock");
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unlock");
      setBusy(false);
    }
  }

  return (
    <main className="lock-shell">
      <form className="lock-card" onSubmit={onSubmit}>
        <h1>Project health</h1>
        <p>This dashboard is locked.</p>
        {configured ? (
          <>
            <label htmlFor="dashboard-password">Password</label>
            <input
              id="dashboard-password"
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button type="submit" disabled={busy || password.length === 0}>
              Unlock
            </button>
          </>
        ) : (
          <p className="quiet">The password has not been set yet.</p>
        )}
        {error && <p className="error">{error}</p>}
      </form>
    </main>
  );
}
