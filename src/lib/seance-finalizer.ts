import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  appNow,
  dateKey,
  dayValue,
  endOfDayInstant,
  zonedDateTimeFromParts,
} from "@/lib/timezone";

const ACTIVE_STATUSES = ["planifiee", "en_cours"] as const;

export async function finalizePassedSeances(
  centerId?: string,
  now: Date = appNow()
): Promise<number> {
  const todayKey = dateKey(now);
  // `Seance.date` est un `@db.Date` (minuit UTC) : on utilise la valeur du
  // jour calendaire du fuseau du centre.
  const dayStart = dayValue(now);

  const whereBase: any = {
    statut: { in: [...ACTIVE_STATUSES] },
    ...(centerId ? { groupe: { centerId } } : {}),
  };

  const previousDays = await prisma.seance.updateMany({
    where: { ...whereBase, date: { lt: dayStart } },
    data: { statut: "terminee" },
  });

  const todaySeances = await prisma.seance.findMany({
    where: { ...whereBase, date: dayStart },
    select: { id: true, heureDebut: true, heureFin: true },
  });

  const toFinalize: string[] = [];
  for (const s of todaySeances) {
    const t = s.heureFin || s.heureDebut;
    const end = t
      ? zonedDateTimeFromParts(todayKey, t.toISOString().split("T")[1])
      : endOfDayInstant(now);
    if (now > end) toFinalize.push(s.id);
  }

  let todayCount = 0;
  if (toFinalize.length > 0) {
    const result = await prisma.seance.updateMany({
      where: { id: { in: toFinalize } },
      data: { statut: "terminee" },
    });
    todayCount = result.count;
  }

  const total = previousDays.count + todayCount;
  if (total > 0) {
    logger.info("Séances finalisées automatiquement", { centerId, count: total });
  }
  return total;
}
