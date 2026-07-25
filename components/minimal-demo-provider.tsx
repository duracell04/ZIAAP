"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { PilotDemoStageId } from "@/lib/pilot/public";
import type { ActorMatterProjection } from "@/lib/pilot/schemas";

type PilotApiSuccess = {
  ok: true;
  matterId?: string;
  projection: ActorMatterProjection;
};

type PilotApiFailure = { ok: false; message: string };

type MinimalDemoContextValue = {
  matterId?: string;
  projection?: ActorMatterProjection;
  busy: boolean;
  error?: string;
  reset: () => Promise<boolean>;
  advance: (stage: PilotDemoStageId) => Promise<ActorMatterProjection | undefined>;
  clearError: () => void;
};

const MinimalDemoContext = createContext<MinimalDemoContextValue | null>(null);

async function decode(response: Response): Promise<PilotApiSuccess> {
  const payload = await response.json() as PilotApiSuccess | PilotApiFailure;
  if (!response.ok || !payload.ok) throw new Error(payload.ok ? "Pilot request failed." : payload.message);
  return payload;
}

export function MinimalDemoProvider({ children }: { children: ReactNode }) {
  const [matterId, setMatterId] = useState<string>();
  const [projection, setProjection] = useState<ActorMatterProjection>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string>();
  const initialised = useRef(false);

  const reset = useCallback(async () => {
    setBusy(true);
    setError(undefined);
    try {
      const payload = await decode(await fetch("/api/pilot/demo", { method: "POST", cache: "no-store" }));
      setMatterId(payload.matterId ?? payload.projection.matterId);
      setProjection(payload.projection);
      return true;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The synthetic protocol could not be reset.");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    window.sessionStorage.removeItem("ziaap:minimal-demo:v1");
    if (initialised.current) return;
    initialised.current = true;
    void reset();
  }, [reset]);

  const advance = useCallback(async (stage: PilotDemoStageId) => {
    if (!matterId) return undefined;
    setBusy(true);
    setError(undefined);
    try {
      const payload = await decode(await fetch(`/api/pilot/demo/${matterId}/advance`, {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stage }),
      }));
      setProjection(payload.projection);
      return payload.projection;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The synthetic protocol could not advance.");
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [matterId]);

  return (
    <MinimalDemoContext.Provider value={{ matterId, projection, busy, error, reset, advance, clearError: () => setError(undefined) }}>
      {children}
    </MinimalDemoContext.Provider>
  );
}

export function useMinimalDemo() {
  const context = useContext(MinimalDemoContext);
  if (!context) throw new Error("useMinimalDemo must be used inside MinimalDemoProvider");
  return context;
}
