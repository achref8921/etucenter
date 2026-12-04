import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { sendPushToUsers } from "@/lib/push";
import { Prisma } from "@prisma/client";

const DAY_MS = 86_400_000;
const GRACE_DAYS = 3;
const REMINDER_DAYS_BEFORE = 3;

export type SubscriptionDuration = "month" | "quarter" | "year";

export const SUBSCRIPTION_DURATIONS: SubscriptionDuration[] = ["month", "quarter", "year"];

export type SubscriptionState =
  | "none"
  | "active"
  | "due_soon"
  | "due_today"
  | "grace"
  | "overdue"
  | "suspended";

export interface SubscriptionOverview {
  centerId: string;
  centerName: string;
  centerActive: boolean;
  usersCount: number;
  subscriptionId: string | null;
  montant: number;
  duree: string | null;
  lastPaymentDate: string | null;
  periodStart: string | null;
  dateFin: string | null;
  daysLeft: number | null;
  daysSincePayment: number | null;
  periodDays: number | null;
  progress: number;
  paidThisMonth: boolean;
  suspendedAt: string | null;
  state: SubscriptionState;
}

export function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Nombre de jours calendaires entre deux dates (négatif si `to` est passé). */
export function daysBetween(from: Date, to: Date): number {
  const a = startOfUtcDay(from).getTime();
  const b = startOfUtcDay(to).getTime();
  return Math.round((b - a) / DAY_MS);
}

export function addDuration(date: Date, duree: SubscriptionDuration): Date {
  const months = duree === "month" ? 1 : duree === "quarter" ? 3 : 12;
  const d = new Date(date.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  // Évite le débordement (31 janvier + 1 mois ≠ 3 mars).
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

function sameUtcMonth(a: Date, b: Date): boolean {
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth();
}

function formatDate(date: Date): string {
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatAmount(value: unknown): string {
  return Number(value ?? 0).toLocaleString("fr-TN");
}

function durationLabel(duree: string | null | undefined): string {
  if (duree === "quarter") return "trimestre";
  if (duree === "year") return "année";
  return "mois";
}

/**
 * Crée une notification pour chaque destinataire.
 * `dedupeSince` évite les doublons pour un même type depuis une date donnée
 * (par exemple le début de la période d'abonnement).
 */
async function createNotifications(opts: {
  recipients: string[];
  centerId: string;
  type: string;
  titre: string;
  message: string;
  lien: string;
  dedupeSince?: Date | null;
}): Promise<number> {
  if (opts.recipients.length === 0) return 0;

  let created = 0;
  const createdRecipients: string[] = [];

  for (const recipientId of opts.recipients) {
    if (opts.dedupeSince) {
      const existing = await prisma.notification.findFirst({
        where: {
          destinataireId: recipientId,
          centerId: opts.centerId,
          type: opts.type,
          createdAt: { gte: opts.dedupeSince },
        },
        select: { id: true },
      });
      if (existing) continue;
    }

    try {
      await prisma.notification.create({
        data: {
          centerId: opts.centerId,
          destinataireId: recipientId,
          titre: opts.titre,
          message: opts.message,
          type: opts.type,
          lien: opts.lien,
        },
      });
      created++;
      createdRecipients.push(recipientId);
    } catch (error) {
      logger.warn("Impossible de créer une notification d'abonnement", { error });
    }
  }

  if (createdRecipients.length > 0) {
    sendPushToUsers(createdRecipients, {
      title: opts.titre,
      body: opts.message,
      url: opts.lien,
    }).catch(() => {});
  }

  return created;
}

async function notifySuperAdmins(opts: {
  centerId: string;
  type: string;
  titre: string;
  message: string;
  dedupeSameDay?: boolean;
}): Promise<number> {
  const admins = await prisma.utilisateur.findMany({
    where: { role: "super_admin", actif: true, deletedAt: null },
    select: { id: true },
  });

  return createNotifications({
    recipients: admins.map((a) => a.id),
    centerId: opts.centerId,
    type: opts.type,
    titre: opts.titre,
    message: opts.message,
    lien: "/super-admin/abonnements",
    dedupeSince: opts.dedupeSameDay ? startOfUtcDay(new Date()) : null,
  });
}

/**
 * Notifie les administrateurs du centre (le propriétaire et ses gérants)
 * directement dans leur compte, avec un lien vers leur tableau de bord.
 */
async function notifyCenterAdmins(opts: {
  centerId: string;
  type: string;
  titre: string;
  message: string;
  dedupeSince?: Date | null;
}): Promise<number> {
  const admins = await prisma.utilisateur.findMany({
    where: {
      centerId: opts.centerId,
      role: "admin",
      actif: true,
      deletedAt: null,
    },
    select: { id: true },
  });

  return createNotifications({
    recipients: admins.map((a) => a.id),
    centerId: opts.centerId,
    type: opts.type,
    titre: opts.titre,
    message: opts.message,
    lien: "/admin",
    dedupeSince: opts.dedupeSince ?? null,
  });
}

interface CenterWithSubscription {
  id: string;
  name: string;
  active: boolean;
  subscriptionSuspendedAt: Date | null;
  _count: { utilisateurs: number };
  subscriptions: Array<{
    id: string;
    montant: unknown;
    duree: string | null;
    dateDebut: Date;
    dateFin: Date;
    paidAt: Date | null;
  }>;
}

function buildOverview(
  center: CenterWithSubscription,
  now: Date,
  today: Date
): SubscriptionOverview {
  const sub = center.subscriptions[0] ?? null;
  const base: SubscriptionOverview = {
    centerId: center.id,
    centerName: center.name,
    centerActive: center.active,
    usersCount: center._count.utilisateurs,
    subscriptionId: null,
    montant: 0,
    duree: null,
    lastPaymentDate: null,
    periodStart: null,
    dateFin: null,
    daysLeft: null,
    daysSincePayment: null,
    periodDays: null,
    progress: 0,
    paidThisMonth: false,
    suspendedAt: center.subscriptionSuspendedAt?.toISOString() ?? null,
    state: "none",
  };

  if (!sub) {
    base.state = center.subscriptionSuspendedAt ? "suspended" : "none";
    return base;
  }

  const due = startOfUtcDay(sub.dateFin);
  const daysLeft = daysBetween(today, due);
  const periodDays = Math.max(1, daysBetween(sub.dateDebut, sub.dateFin));
  const elapsed = Math.max(0, Math.min(periodDays, daysBetween(sub.dateDebut, today)));
  const lastPayment = sub.paidAt ?? sub.dateDebut;

  let state: SubscriptionState = "active";
  if (center.subscriptionSuspendedAt) {
    state = "suspended";
  } else if (daysLeft < 0) {
    state = daysLeft >= -GRACE_DAYS ? "grace" : "overdue";
  } else if (daysLeft === 0) {
    state = "due_today";
  } else if (daysLeft <= REMINDER_DAYS_BEFORE) {
    state = "due_soon";
  }

  if (!center.active && state !== "suspended") state = "overdue";

  return {
    ...base,
    subscriptionId: sub.id,
    montant: Number(sub.montant),
    duree: sub.duree,
    lastPaymentDate: lastPayment.toISOString(),
    periodStart: sub.dateDebut.toISOString(),
    dateFin: sub.dateFin.toISOString(),
    daysLeft,
    daysSincePayment: Math.max(0, daysBetween(lastPayment, today)),
    periodDays,
    progress: Math.round((elapsed / periodDays) * 100),
    paidThisMonth: sameUtcMonth(lastPayment, now),
    state,
  };
}

const CENTER_SUBSCRIPTION_INCLUDE = Prisma.validator<Prisma.CenterInclude>()({
  _count: { select: { utilisateurs: true } },
  subscriptions: {
    where: { statut: { in: ["active", "expired"] } },
    orderBy: [{ dateFin: "desc" }],
    take: 1,
  },
});

export async function getSubscriptionOverviews(): Promise<SubscriptionOverview[]> {
  const now = new Date();
  const today = startOfUtcDay(now);

  const centers = await prisma.center.findMany({
    orderBy: { name: "asc" },
    include: CENTER_SUBSCRIPTION_INCLUDE,
  });

  return centers.map((center) => buildOverview(center, now, today));
}

/** Abonnement d'un centre précis (utilisé pour le bandeau du compte centre). */
export async function getCenterSubscriptionOverview(
  centerId: string
): Promise<SubscriptionOverview | null> {
  const now = new Date();
  const today = startOfUtcDay(now);

  const center = await prisma.center.findUnique({
    where: { id: centerId },
    include: CENTER_SUBSCRIPTION_INCLUDE,
  });

  if (!center) return null;
  return buildOverview(center, now, today);
}

export type CenterSubscriptionNoticeState =
  | "due_soon"
  | "due_today"
  | "grace"
  | "overdue"
  | "suspended";

export interface CenterSubscriptionNotice {
  state: CenterSubscriptionNoticeState;
  daysLeft: number;
  dateFin: string;
  montant: number;
  duree: string | null;
}

/**
 * Renvoie le rappel à afficher dans le compte du centre, ou `null` si
 * l'abonnement est encore loin de l'échéance.
 */
export async function getCenterSubscriptionNotice(
  centerId: string
): Promise<CenterSubscriptionNotice | null> {
  const overview = await getCenterSubscriptionOverview(centerId);
  if (!overview) return null;
  if (
    overview.state !== "due_soon" &&
    overview.state !== "due_today" &&
    overview.state !== "grace" &&
    overview.state !== "overdue" &&
    overview.state !== "suspended"
  ) {
    return null;
  }

  return {
    state: overview.state,
    daysLeft: overview.daysLeft ?? 0,
    dateFin: overview.dateFin ?? "",
    montant: overview.montant,
    duree: overview.duree,
  };
}

/**
 * Enregistre un paiement d'abonnement.
 *
 * `paidAt` permet de saisir un paiement rétroactif (à une date passée).
 * Dans ce cas la période est calculée à partir de cette date ; si elle se
 * termine avant l'abonnement courant, elle est conservée comme historique
 * (`expired`) sans toucher au compteur actif ni réactiver le centre.
 */
export async function recordSubscriptionPayment(input: {
  centerId: string;
  montant: number;
  duree: SubscriptionDuration;
  notes?: string | null;
  paidAt?: string | Date | null;
}): Promise<{
  subscription: {
    id: string;
    dateDebut: Date;
    dateFin: Date;
    montant: number;
    paidAt: Date;
    duree: string;
  };
  centerName: string;
  daysRemaining: number;
  alreadyPaidThisMonth: boolean;
  backdated: boolean;
  affectsCurrentPeriod: boolean;
}> {
  const { centerId, montant, duree } = input;
  if (!centerId) throw new Error("Centre manquant");
  if (!Number.isFinite(montant) || montant < 0) throw new Error("Montant invalide");
  if (!SUBSCRIPTION_DURATIONS.includes(duree)) throw new Error("Durée d'abonnement invalide");

  const center = await prisma.center.findUnique({ where: { id: centerId } });
  if (!center) throw new Error("Centre introuvable");

  const now = new Date();
  const today = startOfUtcDay(now);

  let paymentDate = now;
  if (input.paidAt) {
    const parsed = input.paidAt instanceof Date ? input.paidAt : new Date(input.paidAt);
    if (Number.isNaN(parsed.getTime())) throw new Error("Date de paiement invalide");
    paymentDate = startOfUtcDay(parsed);
    if (paymentDate.getTime() > today.getTime()) {
      throw new Error("La date de paiement ne peut pas être dans le futur");
    }
  }

  const backdated = paymentDate.getTime() < today.getTime();

  const latest = await prisma.centerSubscription.findFirst({
    where: { centerId, statut: { in: ["active", "expired"] } },
    orderBy: [{ dateFin: "desc" }],
  });

  // Rétroactif : la période part de la date réelle du paiement.
  // Sinon renouvellement anticipé : la nouvelle période démarre à la fin de l'ancienne.
  const start = backdated
    ? paymentDate
    : latest && latest.dateFin.getTime() > now.getTime()
      ? latest.dateFin
      : now;
  const dateFin = addDuration(start, duree);

  // Un paiement rétroactif ne devient le compteur courant que s'il va plus loin
  // que l'abonnement existant ET que sa période n'est pas déjà terminée.
  const isLatestPeriod = !latest || dateFin.getTime() > latest.dateFin.getTime();
  const affectsCurrentPeriod = isLatestPeriod && dateFin.getTime() > now.getTime();

  let alreadyPaidThisMonth = false;
  if (backdated) {
    const monthStart = new Date(Date.UTC(paymentDate.getUTCFullYear(), paymentDate.getUTCMonth(), 1));
    const monthEnd = new Date(Date.UTC(paymentDate.getUTCFullYear(), paymentDate.getUTCMonth() + 1, 1));
    const sameMonthCount = await prisma.centerSubscription.count({
      where: {
        centerId,
        OR: [
          { paidAt: { gte: monthStart, lt: monthEnd } },
          { paidAt: null, dateDebut: { gte: monthStart, lt: monthEnd } },
        ],
      },
    });
    alreadyPaidThisMonth = sameMonthCount > 0;
  } else {
    const referencePayment = latest?.paidAt ?? latest?.dateDebut ?? null;
    alreadyPaidThisMonth = referencePayment ? sameUtcMonth(referencePayment, now) : false;
  }

  const subscription = await prisma.$transaction(async (tx) => {
    if (affectsCurrentPeriod) {
      await tx.centerSubscription.updateMany({
        where: { centerId, statut: "active" },
        data: { statut: "expired" },
      });
    }

    const created = await tx.centerSubscription.create({
      data: {
        centerId,
        montant,
        dateDebut: start,
        dateFin,
        paidAt: paymentDate,
        duree,
        statut: affectsCurrentPeriod ? "active" : "expired",
        notes: input.notes?.trim() || null,
      },
    });

    if (affectsCurrentPeriod) {
      await tx.center.update({
        where: { id: centerId },
        data: { active: true, subscriptionSuspendedAt: null },
      });
    }

    await tx.systemLog.create({
      data: {
        action: backdated ? "subscription_paid_backdated" : "subscription_paid",
        entity: "Center",
        entityId: centerId,
        details: {
          centerName: center.name,
          montant,
          duree,
          dateDebut: start.toISOString(),
          dateFin: dateFin.toISOString(),
          paidAt: paymentDate.toISOString(),
          backdated,
          affectsCurrentPeriod,
          alreadyPaidThisMonth,
        },
      },
    });

    return created;
  });

  const daysRemaining = daysBetween(now, dateFin);
  const suffix = alreadyPaidThisMonth
    ? " Le centre avait déjà payé l'abonnement de ce mois : le paiement est enregistré comme renouvellement anticipé."
    : "";

  const message = backdated
    ? affectsCurrentPeriod
      ? `${center.name} : paiement antérieur enregistré le ${formatDate(paymentDate)} (${durationLabel(duree)} — ${formatAmount(montant)} DT). ` +
        `Période du ${formatDate(start)} au ${formatDate(dateFin)} : prochaine échéance le ${formatDate(dateFin)} (${daysRemaining} jour${daysRemaining > 1 ? "s" : ""}).` +
        suffix
      : `${center.name} : paiement antérieur enregistré le ${formatDate(paymentDate)} (${durationLabel(duree)} — ${formatAmount(montant)} DT). ` +
        `Période historique du ${formatDate(start)} au ${formatDate(dateFin)} : le compteur actuel n'est pas modifié.` +
        suffix
    : `${center.name} a payé l'abonnement (${durationLabel(duree)} — ${formatAmount(montant)} DT). ` +
      `Compteur démarré le ${formatDate(paymentDate)} : prochaine échéance le ${formatDate(dateFin)} (${daysRemaining} jour${daysRemaining > 1 ? "s" : ""}).` +
      suffix;

  await notifySuperAdmins({
    centerId,
    type: "subscription_paid",
    titre: backdated ? "Paiement antérieur enregistré" : "Paiement d'abonnement enregistré",
    message,
  });

  // Confirmation directement dans le compte du centre.
  const centerMessage = affectsCurrentPeriod
    ? `Votre paiement de ${formatAmount(montant)} DT a bien été enregistré. ` +
      `Votre abonnement est actif jusqu'au ${formatDate(dateFin)} (${daysRemaining} jour${daysRemaining > 1 ? "s" : ""} restant${daysRemaining > 1 ? "s" : ""}).`
    : backdated
      ? `Un paiement antérieur de ${formatAmount(montant)} DT a été enregistré (période du ${formatDate(start)} au ${formatDate(dateFin)}). ` +
        `Votre abonnement actuel reste inchangé.`
      : `Votre paiement de ${formatAmount(montant)} DT a bien été enregistré.`;

  await notifyCenterAdmins({
    centerId,
    type: "subscription_payment_confirmed",
    titre: "Abonnement : paiement enregistré",
    message: centerMessage,
  });

  return {
    subscription: {
      id: subscription.id,
      dateDebut: subscription.dateDebut,
      dateFin: subscription.dateFin,
      montant: Number(subscription.montant),
      paidAt: subscription.paidAt ?? paymentDate,
      duree: subscription.duree ?? duree,
    },
    centerName: center.name,
    daysRemaining,
    alreadyPaidThisMonth,
    backdated,
    affectsCurrentPeriod,
  };
}

export interface ReminderRunResult {
  checkedCenters: number;
  reminderJ3: number;
  dueToday: number;
  graceWarnings: number;
  suspendedCenters: number;
  suspendedNames: string[];
  centerReminders: number;
  centerDueToday: number;
  centerGraceWarnings: number;
  centerSuspended: number;
}

/**
 * Cycle quotidien :
 *  - J-3 : rappel « il reste 3 jours » ;
 *  - J   : rappel « à payer aujourd'hui » ;
 *  - J+1 à J+3 : rappel de grâce (gel à venir) ;
 *  - J+4 : gel automatique du centre (Center.active = false) + notification.
 *
 * Les notifications sont dédupliquées par jour pour ne pas spammer.
 */
export async function runSubscriptionReminders(options?: {
  centerIds?: string[];
}): Promise<ReminderRunResult> {
  const now = new Date();
  const result: ReminderRunResult = {
    checkedCenters: 0,
    reminderJ3: 0,
    dueToday: 0,
    graceWarnings: 0,
    suspendedCenters: 0,
    suspendedNames: [],
    centerReminders: 0,
    centerDueToday: 0,
    centerGraceWarnings: 0,
    centerSuspended: 0,
  };

  const centers = await prisma.center.findMany({
    where:
      options?.centerIds && options.centerIds.length > 0
        ? { id: { in: options.centerIds } }
        : undefined,
    include: {
      subscriptions: {
        where: { statut: "active" },
        orderBy: [{ dateFin: "desc" }],
        take: 1,
      },
    },
  });

  for (const center of centers) {
    const sub = center.subscriptions[0];
    if (!sub) continue;
    result.checkedCenters++;

    // Centre déjà gelé (auto ou manuellement) : plus de relances.
    if (!center.active) continue;

    const due = startOfUtcDay(sub.dateFin);
    const daysLeft = daysBetween(startOfUtcDay(now), due);
    const dueLabel = formatDate(sub.dateFin);
    const amount = formatAmount(sub.montant);

    if (daysLeft > 0 && daysLeft <= REMINDER_DAYS_BEFORE) {
      // Super admin : rappel unique à J-3 (comportement historique).
      if (daysLeft === REMINDER_DAYS_BEFORE) {
        const created = await notifySuperAdmins({
          centerId: center.id,
          type: "subscription_reminder_j3",
          titre: "Abonnement : 3 jours restants",
          message:
            `Il reste 3 jours pour encaisser l'abonnement de ${center.name}. ` +
            `Échéance : ${dueLabel}. Montant attendu : ${amount} DT.`,
          dedupeSameDay: true,
        });
        result.reminderJ3 += created;
      }

      // Centre : rappel dès qu'il reste 1 à 3 jours, une seule fois par période.
      const centerCreated = await notifyCenterAdmins({
        centerId: center.id,
        type: "subscription_due_soon",
        titre:
          daysLeft === 1
            ? "Abonnement : échéance demain"
            : `Abonnement : échéance dans ${daysLeft} jours`,
        message:
          `L'abonnement de votre centre ${center.name} arrive à échéance le ${dueLabel} ` +
          `(${daysLeft} jour${daysLeft > 1 ? "s" : ""} restant${daysLeft > 1 ? "s" : ""}). ` +
          `Montant à régler : ${amount} DT. Pensez à le régulariser auprès de l'administration pour éviter le gel des comptes.`,
        // Une seule relance « échéance proche » par période d'abonnement.
        dedupeSince: startOfUtcDay(sub.dateDebut),
      });
      result.centerReminders += centerCreated;
      continue;
    }

    if (daysLeft === 0) {
      const created = await notifySuperAdmins({
        centerId: center.id,
        type: "subscription_due_today",
        titre: "Abonnement : à payer aujourd'hui",
        message:
          `L'abonnement de ${center.name} arrive à échéance aujourd'hui (${dueLabel}). ` +
          `Montant attendu : ${amount} DT. Enregistrez le paiement pour démarrer un nouveau compteur.`,
        dedupeSameDay: true,
      });
      result.dueToday += created;

      const centerCreated = await notifyCenterAdmins({
        centerId: center.id,
        type: "subscription_due_today",
        titre: "Abonnement : à régler aujourd'hui",
        message:
          `L'abonnement de votre centre ${center.name} arrive à échéance aujourd'hui (${dueLabel}). ` +
          `Montant : ${amount} DT. Réglez le paiement dès aujourd'hui pour éviter le gel des comptes.`,
        dedupeSince: startOfUtcDay(new Date()),
      });
      result.centerDueToday += centerCreated;
      continue;
    }

    if (daysLeft < 0 && daysLeft >= -GRACE_DAYS) {
      const graceDay = -daysLeft;
      const remaining = GRACE_DAYS - graceDay;
      const created = await notifySuperAdmins({
        centerId: center.id,
        type: "subscription_grace_warning",
        titre: `Abonnement impayé : jour ${graceDay}/${GRACE_DAYS} de grâce`,
        message:
          `Abonnement impayé — ${center.name} : jour ${graceDay}/${GRACE_DAYS} de grâce. ` +
          (remaining > 0
            ? `Sans paiement, les comptes du centre seront gelés automatiquement dans ${remaining} jour${remaining > 1 ? "s" : ""}.`
            : "Sans paiement, les comptes du centre seront gelés automatiquement demain."),
        dedupeSameDay: true,
      });
      result.graceWarnings += created;

      const centerCreated = await notifyCenterAdmins({
        centerId: center.id,
        type: "subscription_grace_warning",
        titre: `Abonnement impayé : jour ${graceDay}/${GRACE_DAYS} de grâce`,
        message:
          `L'abonnement de votre centre ${center.name} est impayé depuis le ${dueLabel}. ` +
          (remaining > 0
            ? `Sans paiement, vos comptes seront gelés automatiquement dans ${remaining} jour${remaining > 1 ? "s" : ""}.`
            : "Sans paiement, vos comptes seront gelés automatiquement demain."),
        dedupeSince: startOfUtcDay(new Date()),
      });
      result.centerGraceWarnings += centerCreated;
      continue;
    }

    if (daysLeft < -GRACE_DAYS) {
      await prisma.$transaction([
        prisma.center.update({
          where: { id: center.id },
          data: { active: false, subscriptionSuspendedAt: now },
        }),
        prisma.centerSubscription.update({
          where: { id: sub.id },
          data: { statut: "expired" },
        }),
        prisma.systemLog.create({
          data: {
            action: "subscription_auto_suspended",
            entity: "Center",
            entityId: center.id,
            details: {
              centerName: center.name,
              dueDate: sub.dateFin.toISOString(),
              daysOverdue: -daysLeft,
              montant: Number(sub.montant),
            },
          },
        }),
      ]);

      result.suspendedCenters++;
      result.suspendedNames.push(center.name);

      await notifySuperAdmins({
        centerId: center.id,
        type: "subscription_auto_suspended",
        titre: "Abonnement impayé : comptes gelés",
        message:
          `La période de grâce de ${GRACE_DAYS} jours est terminée pour ${center.name}. ` +
          `Ses comptes ont été gelés automatiquement. Enregistrez le paiement pour réactiver le centre.`,
      });

      const centerCreated = await notifyCenterAdmins({
        centerId: center.id,
        type: "subscription_auto_suspended",
        titre: "Abonnement : comptes gelés",
        message:
          `L'abonnement de votre centre ${center.name} est impayé depuis le ${dueLabel}. ` +
          `La période de grâce est terminée : vos comptes ont été gelés automatiquement. ` +
          `Contactez l'administration dès que possible pour régulariser et réactiver le centre.`,
      });
      result.centerSuspended += centerCreated;
    }
  }

  logger.info("Cycle de rappels d'abonnement terminé", { ...result });
  return result;
}
