"use client";

import { useEffect } from "react";
import { syncClock } from "@/lib/timezone";

const SYNC_INTERVAL_MS = 15 * 60 * 1000;

/**
 * Recale l'horloge du navigateur sur l'heure du serveur au montage puis
 * périodiquement. Aucun rendu : le module `timezone` est mis à jour et
 * `appNow()` renvoie ensuite l'heure fiable.
 */
export default function ClockSync() {
  useEffect(() => {
    let cancelled = false;

    const sync = async () => {
      try {
        const res = await fetch("/api/time", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { now?: number };
        if (!cancelled && typeof data.now === "number") {
          syncClock(data.now);
        }
      } catch {
        // Réseau indisponible : on garde l'heure courante.
      }
    };

    void sync();
    const interval = window.setInterval(sync, SYNC_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
