"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Megaphone, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWhatsNew } from "./whats-new-provider";

interface HintPosition {
  left: number;
  top: number;
  width: number;
  caretLeft: number;
}

/**
 * Icône « Nouveautés » du header. Au premier affichage après une mise en
 * ligne, une petite bulle ancrée à l'icône signale la nouveauté ; elle ouvre
 * l'annonce détaillée et reste accessible à tout moment via l'icône.
 */
export function WhatsNewButton() {
  const { available, hasUnseen, hint, dismissHint, openWhatsNew } = useWhatsNew();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<HintPosition | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const measure = useCallback(() => {
    const element = buttonRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const center = rect.left + rect.width / 2;
    const left = Math.min(Math.max(center - width / 2, 12), window.innerWidth - width - 12);
    setPosition({
      left: Math.round(left),
      top: Math.round(rect.bottom + 10),
      width,
      // La flèche pointe vers le centre de l'icône, même quand la bulle est
      // recentrée pour ne pas dépasser de l'écran sur mobile.
      caretLeft: Math.round(Math.min(Math.max(center - left - 6, 18), width - 30)),
    });
  }, []);

  useEffect(() => {
    if (!hint) return;
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, [hint, measure]);

  // Fermeture au clic extérieur et avec Échap (la bulle n'est pas modale).
  useEffect(() => {
    if (!hint) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (bubbleRef.current?.contains(target)) return;
      if (buttonRef.current?.contains(target)) return;
      dismissHint();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissHint();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [hint, dismissHint]);

  if (!available) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => openWhatsNew()}
        aria-label={hasUnseen ? "Nouveautés : annonce non lue" : "Nouveautés"}
        title="Nouveautés"
        className="relative flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
      >
        <Megaphone className="h-[18px] w-[18px]" aria-hidden="true" />
        {hasUnseen && (
          <span
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--primary)] ring-2 ring-[var(--surface)]"
          />
        )}
      </button>

      {mounted && hint && position
        ? createPortal(
            <div
              ref={bubbleRef}
              role="dialog"
              aria-labelledby="whats-new-hint-title"
              style={{
                position: "fixed",
                left: position.left,
                top: position.top,
                width: position.width,
              }}
              className="z-[70] rounded-[14px] border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-[0_18px_50px_-18px_rgba(15,23,42,0.45)] animate-pop-in"
            >
              <span
                aria-hidden="true"
                className="absolute -top-[6.5px] h-3 w-3 rotate-45 border-l border-t border-[var(--border)] bg-[var(--surface)]"
                style={{ left: position.caretLeft }}
              />

              <div className="flex items-start gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--primary)]/10 text-[var(--primary)]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--primary)]">
                    Nouveauté · {hint.period}
                  </p>
                  <p
                    id="whats-new-hint-title"
                    className="mt-0.5 text-[12.5px] font-semibold leading-snug text-[var(--foreground)]"
                  >
                    {hint.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={dismissHint}
                  aria-label="Fermer l'annonce"
                  className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--foreground-faint)] transition-colors hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--foreground-faint)]">
                {hint.summary}
              </p>

              <div className="mt-3 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={dismissHint}
                  className="rounded-[var(--radius-sm)] px-1 py-1 text-[11px] font-medium text-[var(--foreground-faint)] transition-colors hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                >
                  Plus tard
                </button>
                <Button type="button" variant="primary" size="sm" onClick={() => openWhatsNew(hint.id)}>
                  Découvrir
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
}
