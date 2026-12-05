import { NextRequest, NextResponse } from "next/server";
import { requireActiveCenter, ADMIN_ROLES } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import {
  dayKeyValue,
  getCenterMiscForMonth,
  parseDayKey,
} from "@/lib/center-finance";
import { appNow, monthKey } from "@/lib/timezone";
import { round2 } from "@/lib/teacher-finance";

/**
 * Finances diverses du centre (hors modèle séance/élève).
 *   GET  ?month=YYYY-MM  → dépenses + revenus directs du mois + liste des profs
 *   POST                 → crée une dépense (kind="expense") ou un revenu direct
 *                          (kind="revenue", teacherId optionnel)
 */

function normalizeMonth(value: string | null): string {
  if (value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return value;
  return monthKey(appNow());
}

export async function GET(request: NextRequest) {
  try {
    const { session, error } = await requireActiveCenter("GET", ADMIN_ROLES);
    if (error) return error;

    const centerId = (session.user as any).centerId;
    const { searchParams } = new URL(request.url);
    const month = normalizeMonth(searchParams.get("month"));

    const [data, teachers] = await Promise.all([
      getCenterMiscForMonth(centerId, month),
      prisma.utilisateur.findMany({
        where: { centerId, role: "prof", deletedAt: null, ghost: false },
        select: { id: true, nom: true, prenom: true },
        orderBy: [{ nom: "asc" }, { prenom: "asc" }],
      }),
    ]);

    return NextResponse.json({
      month,
      expensesTotal: data.expensesTotal,
      revenuesTotal: data.revenuesTotal,
      entries: data.entries,
      teachers,
    });
  } catch (error) {
    logger.error("Erreur finances diverses (GET)", { error });
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { session, error } = await requireActiveCenter(request.method, ADMIN_ROLES);
    if (error) return error;

    const centerId = (session.user as any).centerId;
    const createdById = (session.user as any).id;
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Données invalides" }, { status: 400 });
    }

    const kind = body.kind;
    if (kind !== "expense" && kind !== "revenue") {
      return NextResponse.json({ error: "Type invalide" }, { status: 400 });
    }

    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: "Le montant doit être supérieur à 0" }, { status: 400 });
    }
    if (amount > 1_000_000) {
      return NextResponse.json({ error: "Montant trop élevé" }, { status: 400 });
    }

    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (description.length < 2) {
      return NextResponse.json({ error: "Description requise (au moins 2 caractères)" }, { status: 400 });
    }

    const category =
      typeof body.category === "string" && body.category.trim() ? body.category.trim().slice(0, 100) : null;

    const dateValue =
      typeof body.date === "string" && body.date.trim()
        ? parseDayKey(body.date)
        : parseDayKey(dayKeyValue(appNow()));
    if (!dateValue) {
      return NextResponse.json({ error: "Date invalide" }, { status: 400 });
    }

    const roundedAmount = round2(amount);

    if (kind === "expense") {
      const expense = await prisma.centerExpense.create({
        data: {
          centerId,
          description,
          amount: roundedAmount,
          category,
          date: dateValue,
          createdById: createdById ?? null,
        },
      });
      return NextResponse.json(
        {
          id: expense.id,
          kind: "expense",
          amount: round2(Number(expense.amount)),
          description: expense.description,
          category: expense.category,
          date: dayKeyValue(expense.date),
          teacher: null,
          createdAt: expense.createdAt.toISOString(),
        },
        { status: 201 }
      );
    }

    // Revenu direct : le professeur est optionnel mais doit appartenir au centre.
    let teacherId: string | null = null;
    if (body.teacherId != null && String(body.teacherId).trim() !== "") {
      teacherId = String(body.teacherId);
      const teacher = await prisma.utilisateur.findFirst({
        where: { id: teacherId, centerId, role: "prof", deletedAt: null },
        select: { id: true },
      });
      if (!teacher) {
        return NextResponse.json({ error: "Professeur introuvable" }, { status: 404 });
      }
    }

    const revenue = await prisma.centerRevenue.create({
      data: {
        centerId,
        teacherId,
        description,
        amount: roundedAmount,
        category,
        date: dateValue,
        createdById: createdById ?? null,
      },
      include: { teacher: { select: { id: true, nom: true, prenom: true } } },
    });

    return NextResponse.json(
      {
        id: revenue.id,
        kind: "revenue",
        amount: round2(Number(revenue.amount)),
        description: revenue.description,
        category: revenue.category,
        date: dayKeyValue(revenue.date),
        teacher: revenue.teacher,
        createdAt: revenue.createdAt.toISOString(),
      },
      { status: 201 }
    );
  } catch (error) {
    logger.error("Erreur finances diverses (POST)", { error });
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
