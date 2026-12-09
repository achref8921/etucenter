"use client";

import { useRef } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

interface DayNavigatorProps {
  /** Jour affiché (clé `YYYY-MM-DD`). */
  day: string;
  /** Clé du jour courant : borne la navigation vers le futur. */
  todayKey: string;
  /** Mois sélectionné, conservé dans l'URL. */
  month: string;
  /** Libellé français du jour affiché. */
  label: string;
  /** Page qui porte le paramètre `jour` (tableau de bord admin ou prof). */
  basePath?: string;
}

function shiftKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export function DayNavigator({
  day,
  todayKey,
  month,
  label,
  basePath = "/admin",
}: DayNavigatorProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  // `scroll: false` conserve la position de lecture : sans cela, Next remonte
  // en haut de page à chaque changement de jour (très gênant sur mobile).
  const go = (key: string) =>
    router.push(`${basePath}?month=${month}&jour=${key}`, { scroll: false });
  const canGoNext = shiftKey(day, 1) <= todayKey;

  const openPicker = () => {
    const input = inputRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") {
      try {
        input.showPicker();
        return;
      } catch {
        /* Certains navigateurs refusent showPicker : on retombe sur le clic natif. */
      }
    }
    input.click();
    input.focus();
  };

  return (
    <div className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] p-0.5">
      <button
        type="button"
        onClick={() => go(shiftKey(day, -1))}
        aria-label="Jour précédent"
        title="Jour précédent"
        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--foreground-subtle)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
      >
        <ChevronLeft className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={openPicker}
        aria-label={`Choisir une date — ${label}`}
        title="Choisir une date"
        className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[12px] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
      >
        <CalendarDays className="h-3.5 w-3.5 text-[var(--foreground-faint)]" />
        <span className="first-letter:uppercase">{label}</span>
      </button>
      <input
        ref={inputRef}
        type="date"
        value={day}
        max={todayKey}
        onChange={(event) => {
          const value = event.target.value;
          if (value) go(value);
        }}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={() => go(shiftKey(day, 1))}
        disabled={!canGoNext}
        aria-label="Jour suivant"
        title="Jour suivant"
        className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--foreground-subtle)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] disabled:pointer-events-none disabled:opacity-40"
      >
        <ChevronRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
