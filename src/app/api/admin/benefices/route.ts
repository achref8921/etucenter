import { NextRequest, NextResponse } from "next/server";
import { requireActiveCenter, ADMIN_ROLES } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { round2 } from "@/lib/teacher-finance";
import { getAdminDashboardMonthData, getReversePendingCenterParts } from "@/lib/admin-dashboard-data";
import { getCenterMiscHistory, getCenterMiscForMonth } from "@/lib/center-finance";
import {
  APP_TIMEZONE,
  appNow,
  endOfMonthInstant,
  monthKey,
  startOfMonthInstant,
  zonedParts,
} from "@/lib/timezone";

export async function GET(request: NextRequest) {
  try {
    const { session, error } = await requireActiveCenter("GET", ADMIN_ROLES);
    if (error) return error;

    const { searchParams } = new URL(request.url);
    const monthParam = searchParams.get("month");

    const now = appNow();
    const selectedMonth = monthParam || monthKey(now);
    const [yearStr, monthStr] = selectedMonth.split("-");
    const year = parseInt(yearStr);
    const month = parseInt(monthStr);

    const monthAnchor = new Date(Date.UTC(year, month - 1, 15));
    const startDate = startOfMonthInstant(monthAnchor);
    const endDate = endOfMonthInstant(monthAnchor);

    const centreId = (session.user as any).centerId;

    const dashboardData = await getAdminDashboardMonthData(centreId, selectedMonth);

    const monthPaiements = await prisma.paiement.findMany({
      where: {
        groupe: { centerId: centreId },
        datePaiement: { gte: startDate, lte: endDate },
      },
      orderBy: { datePaiement: "desc" },
      include: {
        eleve: { select: { id: true, nom: true, prenom: true } },
        groupe: { select: { id: true, nom: true } },
      },
    });

    const reversePendingProfs = await getReversePendingCenterParts(centreId);

    const profsData = dashboardData.profs.map((p) => ({
      prof: p.prof,
      tauxPourcentage: p.taux,
      totalRecu: p.netRevenue,
      beneficeCentre: round2(p.beneficeCentre + (p.reverseSettledRevenue ?? 0)),
      salaireProf: p.salaireProf,
      nombreEleves: p.nombreEleves,
    }));

    const totalRecu = dashboardData.netPaidSessionsRevenue;
    const totalBenefice = dashboardData.totalCenterBenefit;
    const totalSalaire = totalRecu - dashboardData.netCenterEarnings;

    const [misc, miscHistory, monthlyHistory] = await Promise.all([
      getCenterMiscForMonth(centreId, selectedMonth),
      getCenterMiscHistory(centreId, 12, now),
      computeMonthlyHistory(centreId, now),
    ]);

    const totalExpenses = misc.expensesTotal;
    const totalDirectRevenue = misc.revenuesTotal;
    // Bénéfice net = bénéfice centre (séances + règlements)
    //               + revenus directs (ex. contribution d'un prof)
    //               − dépenses opérationnelles
    const netProfit = round2(totalBenefice + totalDirectRevenue - totalExpenses);

    const miscByMonth = new Map(miscHistory.map((m) => [m.month, m]));
    const historyWithMisc = monthlyHistory.map((h) => {
      const m = miscByMonth.get(h.month);
      const expenses = m?.expenses ?? 0;
      const revenues = m?.revenues ?? 0;
      return {
        ...h,
        expenses,
        revenues,
        netProfit: round2(h.totalBenefice + revenues - expenses),
      };
    });

    return NextResponse.json({
      selectedMonth,
      profs: profsData,
      totalRecu,
      totalBenefice,
      totalSalaire,
      totalExpenses,
      totalDirectRevenue,
      netProfit,
      miscEntries: misc.entries,
      reverseSettledRevenue: dashboardData.reverseSettledRevenue,
      reversePendingBalance: dashboardData.reversePendingBalance,
      reversePendingProfs,
      monthlyHistory: historyWithMisc,
      monthPaiements,
    });
  } catch (error) {
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}

async function computeMonthlyHistory(
  centreId: string,
  now: Date
): Promise<{ month: string; totalBenefice: number; totalRecu: number; totalSalaire: number }[]> {
  const p = zonedParts(now);
  const twelveMonthsAgo = startOfMonthInstant(
    new Date(Date.UTC(p.year, p.month - 12, 15))
  );

  const [paymentRows, reverseRows] = await Promise.all([
    prisma.$queryRawUnsafe<
      { month: string; prof_id: string | null; recu: number; benefice: number }[]
    >(
      `
      SELECT TO_CHAR(pa.date_paiement AT TIME ZONE '${APP_TIMEZONE}', 'YYYY-MM') AS month, g.prof_id,
             SUM(pa.montant)::float AS recu,
             SUM(COALESCE(pa.part_centre, (pa.montant * COALESCE(tb.taux_pourcentage, 20)) / 100))::float AS benefice
      FROM paiements pa
      JOIN groupes g ON pa.groupe_id = g.id
      LEFT JOIN taux_benefices tb ON tb.prof_id = g.prof_id
      WHERE g.center_id = $1::uuid AND pa.date_paiement >= $2::timestamptz
        AND pa.collecte_par_prof = false
      GROUP BY TO_CHAR(pa.date_paiement AT TIME ZONE '${APP_TIMEZONE}', 'YYYY-MM'), g.prof_id
      `,
      centreId,
      twelveMonthsAgo
    ),
    prisma.$queryRawUnsafe<{ month: string; settled: number }[]>(
      `
      SELECT TO_CHAR(tt.date, 'YYYY-MM') AS month, COALESCE(SUM(tt.amount), 0)::float AS settled
      FROM teacher_transactions tt
      WHERE tt.center_id = $1::uuid AND tt.mode = 'REVERSE' AND tt.type = 'CENTER_SETTLEMENT' AND tt.status = 'active'
        AND tt.date >= $2::timestamptz
      GROUP BY TO_CHAR(tt.date, 'YYYY-MM')
      `,
      centreId,
      twelveMonthsAgo
    ),
  ]);

  const monthAgg = new Map<string, { recu: number; benefice: number; settled: number }>();
  for (const r of paymentRows) {
    const agg = monthAgg.get(r.month) ?? { recu: 0, benefice: 0, settled: 0 };
    agg.recu += Number(r.recu || 0);
    agg.benefice += Number(r.benefice || 0);
    monthAgg.set(r.month, agg);
  }
  for (const r of reverseRows) {
    const agg = monthAgg.get(r.month) ?? { recu: 0, benefice: 0, settled: 0 };
    agg.settled += Number(r.settled || 0);
    monthAgg.set(r.month, agg);
  }

  const monthlyHistory: { month: string; totalBenefice: number; totalRecu: number; totalSalaire: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.UTC(p.year, p.month - 1 - i, 1));
    const mLabel = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const agg = monthAgg.get(mLabel) ?? { recu: 0, benefice: 0, settled: 0 };
    monthlyHistory.push({
      month: mLabel,
      totalBenefice: round2(agg.benefice + agg.settled),
      totalRecu: agg.recu,
      totalSalaire: round2(agg.recu - agg.benefice),
    });
  }

  return monthlyHistory;
}
