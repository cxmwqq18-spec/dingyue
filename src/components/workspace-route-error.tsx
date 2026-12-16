"use client";

import { useEffect, useState } from "react";

/**
 * Workspace route error boundary.
 *
 * Workspace pages stay translatable (`translate="yes"`, see app/layout.tsx).
 * Browser translation tools rewrite text nodes in the DOM React owns, and a
 * later state update can throw `NotFoundError: insertBefore ...` (2026-12-15).
 * We keep translation enabled and recover in place instead of reloading:
 * `reset()` remounts this segment's tree (fresh, React-owned DOM) while the
 * customer's staged uploads are restored from sessionStorage by the workbench.
 * Guarded so a persistent failure still shows this card with a reload option.
 */
export function WorkspaceRouteError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [recovering, setRecovering] = useState(true);
  const [detail, setDetail] = useState("");

  useEffect(() => {
    setDetail(error?.message || "");
    const key = "workspace-auto-recover-at";
    let last = 0;
    try { last = Number(window.sessionStorage.getItem(key) || "0"); } catch { /* storage blocked */ }
    const now = Date.now();
    if (now - last > 15000) {
      try { window.sessionStorage.setItem(key, String(now)); } catch { /* storage blocked */ }
      // Remount the segment in place — no page reload, no lost staged uploads.
      const timer = window.setTimeout(() => reset(), 80);
      return () => window.clearTimeout(timer);
    }
    // Already retried seconds ago: stop looping and show the card.
    setRecovering(false);
  }, [error, reset]);

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: "32px 20px", background: "#0f1115", color: "#e9ecf2", fontFamily: "system-ui, -apple-system, sans-serif" }}>
      <section role="alert" style={{ width: "100%", maxWidth: 520, border: "1px solid #2a2f3a", borderRadius: 16, background: "#171a20", padding: 24, display: "grid", gap: 12 }}>
        <span style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "#9aa1ad" }}>Workspace</span>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600 }}>
          {recovering ? "Restoring the page…" : "The page hit a temporary display error"}
        </h1>
        <p style={{ margin: 0, color: "#9aa1ad", fontSize: 13, lineHeight: 1.55 }}>
          {recovering
            ? "Restoring this section in place — no reload needed."
            : "Try again to remount this section. Your staged photos, saved drafts and credits are kept."}
        </p>
        {!recovering && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ border: 0, borderRadius: 10, padding: "10px 16px", background: "#7c5cff", color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer" }}
            >
              Reload page
            </button>
            <button
              type="button"
              onClick={() => reset()}
              style={{ border: "1px solid #2a2f3a", borderRadius: 10, padding: "10px 16px", background: "transparent", color: "#c4c9d4", fontWeight: 500, fontSize: 13, cursor: "pointer" }}
            >
              Try again
            </button>
          </div>
        )}
        {detail ? <p style={{ margin: 0, color: "#6b7280", fontSize: 11, wordBreak: "break-word" }}>{detail}</p> : null}
      </section>
    </main>
  );
}
