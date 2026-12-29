"use client";

import { useUnsavedWork } from "./useUnsavedWork";
import Link from "next/link";
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState } from "react";

export type QueueEntry = {
  file: File;
  status: string;
  saving?: boolean;
  id?: string;
  outcome: "pending" | "saved" | "skipped" | "failed";
};

type Work = {
  editor: { fields: FormData; detailsOpen: boolean; fileError: string };
  batch: { queue: QueueEntry[] };
};
type Copy = { path: string; needsReview: boolean } & (
  | { kind: "editor"; data: Work["editor"] }
  | { kind: "batch"; data: Work["batch"] }
);
type Recovery = {
  copies: Copy[];
  keep: (copy: Copy) => void;
  forget: (copy: Copy) => void;
};

export const InterruptedWork = createContext<Recovery | null>(null);

// Lives only in the protected layout. No module cache, history payload or disk
// storage. Leaving the workspace, signing out or reloading releases the copies.
export default function WorkRecovery({ children }: { children: React.ReactNode }) {
  const [copies, setCopies] = useState<Copy[]>([]);
  const keep = useCallback((copy: Copy) => {
    setCopies(old => [...old.filter(item => item.path !== copy.path), copy]);
  }, []);
  const forget = useCallback((copy: Copy) => {
    setCopies(old => old.filter(item => item !== copy));
  }, []);

  useUnsavedWork(copies.length > 0, "Leave the studio and discard the unfinished work in this tab?", undefined, true);

  return <InterruptedWork.Provider value={{ copies, keep, forget }}>
    <RecoveryNotices copies={copies} forget={forget}/>
    {children}
  </InterruptedWork.Provider>;
}

export function RecoveryNotices({ copies, forget }: Pick<Recovery, "copies" | "forget">) {
  return <>
    <span className="sr-only" role="status">{copies.length > 0 &&
      `${copies.length} unfinished ${copies.length === 1 ? "item" : "items"} in this tab. Return before leaving the studio.`}</span>
    {copies.map((copy, index) => {
      const title = copy.kind === "editor" ? copy.data.fields.get("title") : null;
      const painting = typeof title === "string" && title.trim() ? title.trim() : "Untitled";
      const item = copy.kind === "editor" ? `painting “${painting}”` : "photo queue";
      const position = copies.length > 1 ? ` · ${index + 1} of ${copies.length}` : "";
      const label = item + position;
      return <div className="studio-notice recovery-notice" key={copy.path} role="group" aria-label={"Unfinished " + label}>
        <div>
          <strong>Unfinished <bdi>{item}</bdi>{position}</strong>
          <p>{copy.needsReview ? "Check Paintings before retrying a save. " : ""}
            Return before refreshing, signing out or leaving the studio.</p>
        </div>
        <div className="actions">
          <Link className="text-link" href={copy.path} aria-label={copy.kind === "editor" ? "Return to " + label : "Return to queue"}>
            {copy.kind === "editor" ? "Return to painting" : "Return to queue"}
          </Link>
          <button type="button" className="muted-btn" aria-label={"Discard unfinished " + label} onClick={event => {
            if (!window.confirm(`Discard unfinished ${label}? Saved changes will stay in the studio.`)) return;
            // Move focus before removing the button so Tab stays in the workspace.
            const main = event.currentTarget.closest("main");
            const links = main?.querySelectorAll<HTMLAnchorElement>(".recovery-notice a");
            (links?.[index + 1] ?? links?.[index - 1] ?? main)?.focus();
            forget(copy);
          }}>Discard</button>
        </div>
      </div>;
    })}
  </>;
}

// A browser can commit a second Back without a cancellable event or popstate.
// Capture just before React removes the form. Explicit discard and save opt out.
export function useInterruptedWork(path: string) {
  const recovery = useContext(InterruptedWork);
  const [restored] = useState(() => recovery?.copies.find(item => item.path === path));
  const keep = recovery?.keep;
  const forget = recovery?.forget;
  const snapshot = useRef<(() => Copy | undefined) | null>(null);
  const register = useCallback((capture: (() => Copy) | null) => { snapshot.current = capture; }, []);
  const discard = useCallback(() => register(null), [register]);

  useLayoutEffect(() => {
    if (restored) forget?.(restored);
    return () => {
      const copy = snapshot.current?.();
      if (copy) keep?.(copy);
    };
  }, [keep, forget, restored]);
  return { restored, register, discard };
}
