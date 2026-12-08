"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { WhatsNewFeature } from "@/lib/whats-new";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface WhatsNewDialogProps {
  features: WhatsNewFeature[];
  onClose: () => void;
  /** Appelé dès qu'une nouveauté est affichée (marquée comme vue). */
  onView: (id: string) => void;
}

/** Aperçu miniature et décoratif de la capsule de navigation par jour. */
function DayNavigatorIllustration() {
  return (
    <div
      aria-hidden="true"
      className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] font-semibold text-[var(--foreground)]">Activité du jour</p>
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--primary)]/10 px-1.5 text-[11px] font-semibold text-[var(--primary)]">
          3
        </span>
      </div>

      <div className="mt-3 rounded-[12px] border border-[var(--border)] bg-[var(--surface)] p-3">
        <div className="flex items-center justify-between gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-muted)] p-1">
          <span className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--foreground-subtle)]">
            <ChevronLeft className="h-3.5 w-3.5" />
          </span>
          <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[var(--foreground)]">
            <CalendarDays className="h-3.5 w-3.5 text-[var(--foreground-faint)]" />
            lundi 7 décembre
          </span>
          <span className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--foreground-subtle)]">
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </div>

        <div className="mt-2 space-y-1.5">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center gap-2 rounded-[9px] bg-[var(--surface-muted)] px-2 py-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]/50" />
              <span className="h-1.5 flex-1 rounded-full bg-[var(--border)]" />
              <span className="h-3.5 w-10 rounded-full bg-[var(--primary)]/10" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Aperçu miniature et décoratif du suivi des dépenses et revenus directs. */
function MiscFinanceIllustration() {
  return (
    <div
      aria-hidden="true"
      className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-muted)] p-3.5"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] font-semibold text-[var(--foreground)]">
          Dépenses &amp; revenus directs
        </p>
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--foreground-faint)]">
          Décembre
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2">
          <p className="text-[10px] font-medium text-[var(--foreground-faint)]">Revenus directs</p>
          <p className="mt-0.5 text-[12px] font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            + 250,00 DT
          </p>
        </div>
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2">
          <p className="text-[10px] font-medium text-[var(--foreground-faint)]">Dépenses</p>
          <p className="mt-0.5 text-[12px] font-bold tabular-nums text-rose-600 dark:text-rose-400">
            − 120,00 DT
          </p>
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between rounded-[10px] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2">
        <span className="text-[10.5px] font-medium text-[var(--foreground-subtle)]">
          Bénéfice net
        </span>
        <span className="text-[12px] font-bold tabular-nums text-[var(--primary)]">130,00 DT</span>
      </div>
    </div>
  );
}

const ILLUSTRATIONS: Record<NonNullable<WhatsNewFeature["illustration"]>, () => React.ReactNode> = {
  "day-navigator": DayNavigatorIllustration,
  "misc-finance": MiscFinanceIllustration,
};

/**
 * Met brièvement en évidence l'élément ciblé après la fermeture de l'annonce :
 * l'utilisateur voit immédiatement où se trouve la nouveauté.
 */
function spotlight(element: HTMLElement) {
  const previousBorder = element.style.borderColor;
  const previousShadow = element.style.boxShadow;
  element.style.borderColor = "var(--primary)";
  element.style.boxShadow = "0 0 0 3px rgba(37, 99, 235, 0.22)";
  window.setTimeout(() => {
    element.style.borderColor = previousBorder;
    element.style.boxShadow = previousShadow;
  }, 3200);
}

function centre(element: HTMLElement) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
}

function scrollToTarget(targetId: string) {
  const target = document.getElementById(targetId);
  if (!target) return false;
  centre(target);
  spotlight(target);
  return true;
}

/**
 * Après une navigation, la zone cible n'est créée qu'une fois la page montée
 * (et parfois seulement après le chargement des données). On attend donc son
 * apparition avant de faire défiler, plutôt que de compter sur le fragment
 * d'URL que Next traite trop tôt.
 */
function scrollToTargetWhenReady(targetId: string, timeoutMs = 6000) {
  const started = performance.now();
  const step = () => {
    const target = document.getElementById(targetId);
    if (target) {
      // Laisse le navigateur terminer la mise en page avant de mesurer.
      window.setTimeout(() => scrollToTarget(targetId), 120);
      return;
    }
    if (performance.now() - started < timeoutMs) {
      window.requestAnimationFrame(step);
    }
  };
  window.requestAnimationFrame(step);
}

export function WhatsNewDialog({ features, onClose, onView }: WhatsNewDialogProps) {
  const router = useRouter();
  const panelRef = useRef<HTMLDivElement>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const [index, setIndex] = useState(0);

  const feature = features[index] ?? features[0];
  const total = features.length;
  const isLast = index >= total - 1;

  useEffect(() => {
    setIndex(0);
  }, [features]);

  useEffect(() => {
    if (feature) onView(feature.id);
  }, [feature, onView]);

  // Verrouille le défilement, place le focus puis le restitue à la fermeture.
  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => primaryRef.current?.focus(), 60);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.({ preventScroll: true });
    };
  }, []);

  // Échap fonctionne même si le focus a momentanément quitté le panneau.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleKeyDown = useCallback((event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Tab") return;
    const nodes = panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }, [onClose]);

  if (!feature) return null;

  const Illustration = feature.illustration ? ILLUSTRATIONS[feature.illustration] : null;

  const handlePrimary = () => {
    if (!isLast) {
      setIndex((current) => current + 1);
      return;
    }
    const { targetId, href } = feature.cta;
    onClose();
    if (!targetId) {
      router.push(href);
      return;
    }
    // On attend la fermeture (déverrouillage du défilement du body) avant de
    // faire défiler la page vers la zone concernée.
    window.setTimeout(() => {
      if (scrollToTarget(targetId)) return;
      router.push(href);
      scrollToTargetWhenReady(targetId);
    }, 180);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/55 sm:items-center sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="whats-new-title"
        aria-describedby="whats-new-summary"
        onKeyDown={handleKeyDown}
        className="modal-panel w-full max-w-lg overflow-y-auto rounded-t-[22px] border border-[var(--border)] bg-[var(--surface)] shadow-[0_24px_70px_-24px_rgba(15,23,42,0.55)] animate-fade-in-up sm:rounded-[20px]"
      >
        <div className="h-1 w-full bg-[var(--primary)]" aria-hidden="true" />

        <div className="flex items-start justify-between gap-3 px-5 pt-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[var(--primary)]/10 text-[var(--primary)]">
              <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <div>
              <Badge variant="primary">Nouveauté</Badge>
              <p className="mt-1 text-[11px] font-medium text-[var(--foreground-faint)]">
                {feature.period}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer l'annonce"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--foreground-subtle)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pb-5 pt-4">
          <h2
            id="whats-new-title"
            className="text-[18px] font-semibold leading-snug tracking-tight text-[var(--foreground)]"
          >
            {feature.title}
          </h2>
          <p
            id="whats-new-summary"
            className="mt-1.5 text-[13px] leading-relaxed text-[var(--foreground-subtle)]"
          >
            {feature.summary}
          </p>

          {Illustration && (
            <div className="mt-4">
              <Illustration />
            </div>
          )}

          <ol className="mt-4 space-y-3">
            {feature.steps.map((step, stepIndex) => (
              <li key={step.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--primary)]/10 text-[11px] font-semibold text-[var(--primary)]"
                >
                  {stepIndex + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-[var(--foreground)]">
                    {step.title}
                  </p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--foreground-faint)]">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-[var(--border)] bg-[var(--surface-muted)] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center justify-center gap-2 sm:justify-start">
            {total > 1 ? (
              <>
                <span className="flex items-center gap-1" aria-hidden="true">
                  {features.map((item, dotIndex) => (
                    <span
                      key={item.id}
                      className={`h-1.5 rounded-full transition-all ${
                        dotIndex === index
                          ? "w-4 bg-[var(--primary)]"
                          : "w-1.5 bg-[var(--border)]"
                      }`}
                    />
                  ))}
                </span>
                <span className="text-[11px] font-medium text-[var(--foreground-faint)]">
                  {index + 1} sur {total}
                </span>
              </>
            ) : (
              <span className="hidden text-[11px] font-medium text-[var(--foreground-faint)] sm:inline">
                Astuce : rouvrez cette annonce depuis l&apos;icône mégaphone.
              </span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Plus tard
            </Button>
            <Button
              ref={primaryRef}
              type="button"
              variant="primary"
              size="sm"
              onClick={handlePrimary}
            >
              {isLast ? feature.cta.label : "Nouveauté suivante"}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
