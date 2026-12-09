import type { Role } from "@/types/role";

/**
 * Annonces « Nouveautés » affichées une seule fois par utilisateur et par
 * appareil (stockage local), au premier chargement de l'application après la
 * mise en ligne d'une fonctionnalité.
 *
 * Pour publier une nouvelle annonce :
 * 1. ajouter une entrée avec un `id` **unique et stable** (jamais réutilisé) ;
 * 2. renseigner les rôles concernés et un contenu court, orienté bénéfice ;
 * 3. fournir un lien `cta.href` vers l'écran qui contient la fonctionnalité.
 *
 * Le simple fait d'ajouter une entrée ici déclenche l'annonce sur les appareils
 * qui ne l'ont pas encore vue : aucun changement de schéma ni de migration.
 */
export interface WhatsNewStep {
  title: string;
  description: string;
}

export interface WhatsNewFeature {
  /** Identifiant stable, ex. `historique-seances-2026-12`. */
  id: string;
  /** Date de publication (ISO `YYYY-MM-DD`) : sert au tri. */
  releasedAt: string;
  /** Libellé affiché dans le badge, ex. « Décembre 2026 ». */
  period: string;
  /** Rôles qui doivent voir l'annonce. */
  roles: Role[];
  title: string;
  summary: string;
  steps: WhatsNewStep[];
  cta: { label: string; href: string; targetId?: string };
  /** Illustration optionnelle, résolue par le dialogue. */
  illustration?: "day-navigator" | "misc-finance";
}

export const WHATS_NEW_FEATURES: WhatsNewFeature[] = [
  {
    id: "depenses-revenus-directs-2026-12",
    releasedAt: "2026-12-08",
    period: "Décembre 2026",
    roles: ["admin"],
    title: "Suivez les dépenses et revenus hors séances",
    summary:
      "Enregistrez les charges du centre et les revenus qui ne viennent pas des séances. Le bénéfice net est recalculé automatiquement, ici comme sur le tableau de bord.",
    steps: [
      {
        title: "Ouvrez la page Bénéfices",
        description:
          "Dans Finances → Bénéfices, repérez la carte « Dépenses & revenus directs ».",
      },
      {
        title: "Ajoutez une ligne",
        description:
          "Cliquez sur « Ajouter » : choisissez Dépense ou Revenu direct, puis le montant, la catégorie et la date.",
      },
      {
        title: "Suivez le bénéfice net",
        description:
          "Les totaux sont intégrés au bénéfice net du mois, avec le détail Brut, Revenus directs et Dépenses.",
      },
    ],
    cta: {
      label: "Ouvrir les finances",
      href: "/admin/benefices#depenses-revenus-directs",
      targetId: "depenses-revenus-directs",
    },
    illustration: "misc-finance",
  },
  {
    id: "historique-seances-prof-2026-12",
    releasedAt: "2026-12-09",
    period: "Décembre 2026",
    roles: ["prof"],
    title: "Votre tableau de bord remonte le temps",
    summary:
      "Consultez vos séances d'un jour passé et ouvrez directement la feuille de présence. Le détail reste identique à celui du jour : groupe, horaire et statut.",
    steps: [
      {
        title: "Ouvrez le calendrier",
        description:
          "Dans la carte « Activité du jour » de votre tableau de bord, cliquez sur la date affichée.",
      },
      {
        title: "Choisissez le jour",
        description:
          "Sélectionnez la date souhaitée, ou utilisez les flèches ‹ › pour passer d'un jour à l'autre.",
      },
      {
        title: "Consultez la séance",
        description:
          "Cliquez sur une séance pour ouvrir sa feuille de présence et son détail.",
      },
    ],
    cta: {
      label: "Voir mon activité",
      href: "/prof#activite-du-jour",
      targetId: "activite-du-jour",
    },
    illustration: "day-navigator",
  },
  {
    id: "historique-seances-2026-12",
    releasedAt: "2026-12-08",
    period: "Décembre 2026",
    roles: ["admin"],
    title: "Le tableau de bord remonte le temps",
    summary:
      "Retrouvez les séances d'un jour passé en quelques clics. Le détail reste identique à celui du jour : groupe, horaire, professeur et statut.",
    steps: [
      {
        title: "Ouvrez le calendrier",
        description:
          "Dans la carte « Activité du jour », cliquez sur la date affichée sous le titre.",
      },
      {
        title: "Choisissez le jour",
        description:
          "Sélectionnez la date souhaitée, ou utilisez les flèches ‹ › pour passer d'un jour à l'autre.",
      },
      {
        title: "Revenez à aujourd'hui",
        description:
          "Le lien « Revenir à aujourd'hui » vous ramène instantanément à l'activité du jour.",
      },
    ],
    cta: {
      label: "Voir sur le tableau de bord",
      href: "/admin#activite-du-jour",
      targetId: "activite-du-jour",
    },
    illustration: "day-navigator",
  },
];

/** Annonces applicables à un rôle, de la plus récente à la plus ancienne. */
export function getWhatsNewForRole(role: string | undefined | null): WhatsNewFeature[] {
  if (!role) return [];
  return WHATS_NEW_FEATURES.filter((feature) => feature.roles.includes(role as Role)).sort(
    (a, b) => (a.releasedAt < b.releasedAt ? 1 : a.releasedAt > b.releasedAt ? -1 : 0)
  );
}
