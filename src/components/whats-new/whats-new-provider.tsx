"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getWhatsNewForRole, type WhatsNewFeature } from "@/lib/whats-new";
import { WhatsNewDialog } from "./whats-new-dialog";

interface WhatsNewContextValue {
  /** Au moins une annonce existe pour le rôle courant. */
  available: boolean;
  /** Une annonce n'a pas encore été vue sur cet appareil. */
  hasUnseen: boolean;
  /** Annonce à signaler par une bulle ancrée à l'icône du header. */
  hint: WhatsNewFeature | null;
  /** Ferme la bulle d'information. */
  dismissHint: () => void;
  /** Ouvre l'annonce détaillée (permet de la relire à tout moment). */
  openWhatsNew: (featureId?: string) => void;
}

const WhatsNewContext = createContext<WhatsNewContextValue>({
  available: false,
  hasUnseen: false,
  hint: null,
  dismissHint: () => {},
  openWhatsNew: () => {},
});

export function useWhatsNew() {
  return useContext(WhatsNewContext);
}

/** Préfixe du stockage local : une entrée par utilisateur et par appareil. */
const STORAGE_PREFIX = "etudnet:whats-new-seen:";
/** Laisse le tableau de bord s'afficher avant l'ouverture de l'annonce. */
const SHOW_DELAY_MS = 900;

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

function readSeen(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((value): value is string => typeof value === "string") : [];
  } catch {
    // Stockage indisponible (mode privé, quota) : on repart de zéro.
    return [];
  }
}

function writeSeen(userId: string, ids: string[]) {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(ids));
  } catch {
    // Sans stockage, l'annonce se réaffichera : aucune incidence sur l'app.
  }
}

interface WhatsNewProviderProps {
  userId: string;
  role: string;
  children: React.ReactNode;
}

export function WhatsNewProvider({ userId, role, children }: WhatsNewProviderProps) {
  const features = useMemo(() => getWhatsNewForRole(role), [role]);
  const [seenIds, setSeenIds] = useState<string[] | null>(null);
  const [queue, setQueue] = useState<WhatsNewFeature[]>([]);
  const [open, setOpen] = useState(false);
  const [hint, setHint] = useState<WhatsNewFeature | null>(null);
  const dialogOpenRef = useRef(false);
  // Garde anti-doublon (StrictMode en développement, re-rendus).
  const autoShownFor = useRef<string | null>(null);

  // Recharge l'état « déjà vu » quand l'utilisateur change (bascule de compte).
  useEffect(() => {
    setOpen(false);
    setQueue([]);
    setHint(null);
    setSeenIds(userId ? readSeen(userId) : []);
  }, [userId]);

  const seenSet = useMemo(() => new Set(seenIds ?? []), [seenIds]);
  const unseen = useMemo(
    () => features.filter((feature) => !seenSet.has(feature.id)),
    [features, seenSet]
  );

  const markSeen = useCallback(
    (ids: string[]) => {
      if (!userId || ids.length === 0) return;
      setSeenIds((previous) => {
        const merged = Array.from(new Set([...(previous ?? []), ...ids]));
        writeSeen(userId, merged);
        return merged;
      });
    },
    [userId]
  );

  // Garde le reflet de l'état du dialogue pour le minuteur ci-dessous.
  useEffect(() => {
    dialogOpenRef.current = open;
  }, [open]);

  /**
   * Première ouverture après la sortie d'une nouveauté : une seule fois par
   * utilisateur et par appareil. On lit le stockage ici (et non l'état) pour
   * que le marquage « vue » pendant l'affichage ne relance pas l'annonce.
   */
  useEffect(() => {
    if (!userId) return;
    if (autoShownFor.current === userId) return;
    autoShownFor.current = userId;

    const alreadySeen = new Set(readSeen(userId));
    const pending = getWhatsNewForRole(role).filter((feature) => !alreadySeen.has(feature.id));
    if (pending.length === 0) return;

    // Le minuteur n'est volontairement pas annulé : au double montage du
    // StrictMode, l'effet est rejoué et ne peut pas replanifier (garde
    // ci-dessus). Le laisser vivre garantit l'annonce en développement.
    window.setTimeout(() => {
      // L'utilisateur a déjà ouvert le détail entre-temps : pas de doublon.
      if (dialogOpenRef.current) return;
      setHint(pending[0]);
      // Une seule bulle par appareil : on marque toutes les annonces en
      // attente comme vues. Les plus anciennes restent lisibles via l'icône.
      markSeen(pending.map((feature) => feature.id));
    }, SHOW_DELAY_MS);
  }, [userId, role, markSeen]);

  const openWhatsNew = useCallback((featureId?: string) => {
    if (features.length === 0) return;
    setHint(null);
    // Depuis la bulle, on ouvre uniquement l'annonce signalée ; depuis
    // l'icône, on présente les annonces non lues (ou tout l'historique).
    const targeted = featureId ? features.filter((feature) => feature.id === featureId) : [];
    const list = targeted.length > 0 ? targeted : unseen.length > 0 ? unseen : features;
    setQueue(list);
    setOpen(true);
  }, [features, unseen]);

  const dismissHint = useCallback(() => setHint(null), []);

  const close = useCallback(() => setOpen(false), []);

  const handleView = useCallback(
    (id: string) => {
      markSeen([id]);
    },
    [markSeen]
  );

  const value = useMemo<WhatsNewContextValue>(
    () => ({
      available: features.length > 0,
      // Tant que le stockage local n'est pas lu, on n'affiche pas de point :
      // évite un clignotement sur les appareils où l'annonce a déjà été vue.
      hasUnseen: seenIds !== null && unseen.length > 0,
      hint,
      dismissHint,
      openWhatsNew,
    }),
    [features.length, seenIds, unseen.length, hint, dismissHint, openWhatsNew]
  );

  return (
    <WhatsNewContext.Provider value={value}>
      {children}
      {open && queue.length > 0 && (
        <WhatsNewDialog features={queue} onClose={close} onView={handleView} />
      )}
    </WhatsNewContext.Provider>
  );
}
