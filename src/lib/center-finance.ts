import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/teacher-finance";

/**
 * Finances diverses du centre : dépenses opérationnelles et revenus directs.
 *
 * Ces montants sont indépendants du modèle séance / élève. Ils servent à
 * calculer le bénéfice net du centre affiché sur la page « Bénéfices » :
 *
 *     bénéfice net = bénéfice centre (séances + règlements)
 *                    + revenus directs (ex. contribution d'un prof)
 *                    − dépenses (réparations, fournitures, …)
 */

export type MiscKind = "expense" | "revenue";

export interface CenterMiscEntry {
  id: string;
  kind: MiscKind;
  amount: number;
  description: string;
  category: string | null;
  date: string; // YYYY-MM-DD
  teacher: { id: string; nom: string; prenom: string } | null;
  createdAt: string;
}

export interface CenterMiscMonth {
  expensesTotal: number;
  revenuesTotal: number;
  entries: CenterMiscEntry[];
}

/** Bornes [1er du mois, 1er du mois suivant) en UTC pour les champs `@db.Date`. */
export function miscMonthBounds(month: string): { start: Date; next: Date } {
  const [y, m] = month.split("-").map(Number);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) {
    throw new Error("Mois invalide");
  }
  return { start: new Date(Date.UTC(y, m - 1, 1)), next: new Date(Date.UTC(y, m, 1)) };
}

/** Convertit une clé `YYYY-MM-DD` en valeur `@db.Date` (minuit UTC). */
export function parseDayKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const y = Number(match[1]);
  const mo = Number(match[2]);
  const d = Number(match[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  // Rejette les dates inexistantes (ex. 2026-02-31).
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) {
    return null;
  }
  return date;
}

/** Formate une valeur `@db.Date` en `YYYY-MM-DD`. */
export function dayKeyValue(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Totaux (sans la liste) des dépenses et revenus directs d'un mois. */
export async function getCenterMiscTotals(
  centerId: string,
  month: string
): Promise<{ expensesTotal: number; revenuesTotal: number }> {
  const { start, next } = miscMonthBounds(month);
  const [expenses, revenues] = await Promise.all([
    prisma.centerExpense.aggregate({
      _sum: { amount: true },
      where: { centerId, date: { gte: start, lt: next } },
    }),
    prisma.centerRevenue.aggregate({
      _sum: { amount: true },
      where: { centerId, date: { gte: start, lt: next } },
    }),
  ]);
  return {
    expensesTotal: round2(Number(expenses._sum.amount ?? 0)),
    revenuesTotal: round2(Number(revenues._sum.amount ?? 0)),
  };
}

/** Liste + totaux des dépenses et revenus directs d'un centre pour un mois. */
export async function getCenterMiscForMonth(
  centerId: string,
  month: string
): Promise<CenterMiscMonth> {
  const { start, next } = miscMonthBounds(month);

  const [expenses, revenues] = await Promise.all([
    prisma.centerExpense.findMany({
      where: { centerId, date: { gte: start, lt: next } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    }),
    prisma.centerRevenue.findMany({
      where: { centerId, date: { gte: start, lt: next } },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      include: {
        teacher: { select: { id: true, nom: true, prenom: true } },
      },
    }),
  ]);

  const entries: CenterMiscEntry[] = [
    ...expenses.map((e) => ({
      id: e.id,
      kind: "expense" as const,
      amount: round2(Number(e.amount)),
      description: e.description,
      category: e.category,
      date: dayKeyValue(e.date),
      teacher: null,
      createdAt: e.createdAt.toISOString(),
    })),
    ...revenues.map((r) => ({
      id: r.id,
      kind: "revenue" as const,
      amount: round2(Number(r.amount)),
      description: r.description,
      category: r.category,
      date: dayKeyValue(r.date),
      teacher: r.teacher,
      createdAt: r.createdAt.toISOString(),
    })),
  ].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const expensesTotal = round2(expenses.reduce((sum, e) => sum + Number(e.amount), 0));
  const revenuesTotal = round2(revenues.reduce((sum, r) => sum + Number(r.amount), 0));

  return { expensesTotal, revenuesTotal, entries };
}

export interface CenterMiscHistoryPoint {
  month: string;
  expenses: number;
  revenues: number;
}

/** Totaux mensuels (dépenses + revenus directs) pour les `monthsBack` derniers mois. */
export async function getCenterMiscHistory(
  centerId: string,
  monthsBack: number,
  anchor: Date = new Date()
): Promise<CenterMiscHistoryPoint[]> {
  const from = new Date(
    Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - monthsBack + 1, 1)
  );

  const [expenseRows, revenueRows] = await Promise.all([
    prisma.$queryRawUnsafe<{ month: string; total: number }[]>(
      `SELECT TO_CHAR(date, 'YYYY-MM') AS month, COALESCE(SUM(amount), 0)::float AS total
         FROM center_expenses
        WHERE center_id = $1::uuid AND date >= $2::date
        GROUP BY TO_CHAR(date, 'YYYY-MM')`,
      centerId,
      from
    ),
    prisma.$queryRawUnsafe<{ month: string; total: number }[]>(
      `SELECT TO_CHAR(date, 'YYYY-MM') AS month, COALESCE(SUM(amount), 0)::float AS total
         FROM center_revenues
        WHERE center_id = $1::uuid AND date >= $2::date
        GROUP BY TO_CHAR(date, 'YYYY-MM')`,
      centerId,
      from
    ),
  ]);

  const expenseMap = new Map<string, number>();
  for (const r of expenseRows) expenseMap.set(r.month, Number(r.total || 0));
  const revenueMap = new Map<string, number>();
  for (const r of revenueRows) revenueMap.set(r.month, Number(r.total || 0));

  const points: CenterMiscHistoryPoint[] = [];
  const y0 = anchor.getUTCFullYear();
  const m0 = anchor.getUTCMonth();
  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y0, m0 - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    points.push({
      month: key,
      expenses: round2(expenseMap.get(key) ?? 0),
      revenues: round2(revenueMap.get(key) ?? 0),
    });
  }
  return points;
}
