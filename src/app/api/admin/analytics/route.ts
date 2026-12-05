import { NextResponse } from "next/server";
import { requireActiveCenter, ADMIN_ROLES } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import {
  APP_TIMEZONE,
  appNow,
  startOfMonthInstant,
} from "@/lib/timezone";


function n(v: unknown): number {
  return Number(v ?? 0);
}

export async function GET() {
  try {
    const { session, error } = await requireActiveCenter("GET", ADMIN_ROLES);
    if (error) return error;
    const centerId = (session.user as any).centerId;

    const now = appNow();
    const startOfMonth = startOfMonthInstant(now);
    const startOfLastMonth = startOfMonthInstant(
      new Date(now.getTime() - 32 * 24 * 60 * 60 * 1000)
    );
    const endOfLastMonth = new Date(startOfMonth.getTime() - 1);

    const [
      totalStudents,
      studentsThisMonth,
      studentsLastMonth,
      totalTeachers,
      totalSeances,
      seancesThisMonth,
      totalRevenue,
      revenueThisMonth,
      revenueLastMonth,
      totalUnpaid,
      topAbsenceTeacher,
      topProfitSubject,
      monthlyRevenue,
      monthlyStudents,
      monthlyPresences,
    ] = await Promise.all([
      prisma.utilisateur.count({ where: { centerId, role: "eleve", deletedAt: null, ghost: false } }),
      prisma.utilisateur.count({ where: { centerId, role: "eleve", createdAt: { gte: startOfMonth }, deletedAt: null, ghost: false } }),
      prisma.utilisateur.count({ where: { centerId, role: "eleve", createdAt: { gte: startOfLastMonth, lte: endOfLastMonth }, deletedAt: null, ghost: false } }),
      prisma.utilisateur.count({ where: { centerId, role: "prof", deletedAt: null, ghost: false } }),
      prisma.seance.count({ where: { groupe: { centerId }, statut: "terminee" } }),
      prisma.seance.count({ where: { groupe: { centerId }, statut: "terminee", date: { gte: startOfMonth } } }),
      prisma.paiement.aggregate({ where: { groupe: { centerId } }, _sum: { montant: true } }),
      prisma.paiement.aggregate({ where: { groupe: { centerId }, datePaiement: { gte: startOfMonth } }, _sum: { montant: true } }),
      prisma.paiement.aggregate({ where: { groupe: { centerId }, datePaiement: { gte: startOfLastMonth, lte: endOfLastMonth } }, _sum: { montant: true } }),

      prisma.$queryRawUnsafe<Record<string, unknown>[]>(`
        SELECT COALESCE(SUM(GREATEST(
          (due_per_student.total_due - COALESCE(pa.total_paid, 0)::numeric), 0
        )::float), 0) AS total_unpaid
        FROM (
          SELECT pr.eleve_id, s.groupe_id,
            SUM(
              CASE
                WHEN i.forfait_montant IS NOT NULL AND i.forfait_seances IS NOT NULL AND i.forfait_seances > 0
                THEN (i.forfait_montant / i.forfait_seances)
                ELSE COALESCE(s.prix_par_seance, g.prix_par_seance)
              END
            ) as total_due
          FROM presences pr
          JOIN seances s ON pr.seance_id = s.id
          JOIN groupes g ON s.groupe_id = g.id
          LEFT JOIN LATERAL (
            SELECT i2.forfait_montant, i2.forfait_seances
            FROM inscriptions i2
            WHERE i2.eleve_id = pr.eleve_id
              AND i2.groupe_id = g.id
              AND (
                i2.statut = 'actif'
                OR (i2.date_fin IS NOT NULL AND i2.date_debut <= s.date AND i2.date_fin >= s.date)
              )
            ORDER BY
              CASE WHEN i2.date_fin IS NOT NULL AND i2.date_debut <= s.date AND i2.date_fin >= s.date THEN 0 ELSE 1 END,
              CASE WHEN i2.statut = 'actif' THEN 0 ELSE 1 END,
              i2.date_debut DESC NULLS LAST
            LIMIT 1
          ) i ON TRUE
          WHERE pr.statut = 'present' AND s.statut <> 'annulee' AND g.center_id = $1::uuid
          GROUP BY pr.eleve_id, s.groupe_id
        ) due_per_student
        LEFT JOIN (
          SELECT eleve_id, groupe_id, SUM(montant)::float AS total_paid
          FROM paiements GROUP BY eleve_id, groupe_id
        ) pa ON due_per_student.eleve_id = pa.eleve_id AND due_per_student.groupe_id = pa.groupe_id
      `, centerId),

      prisma.$queryRawUnsafe<Record<string, unknown>[]>(`
        SELECT u.id, u.nom, u.prenom,
          COUNT(CASE WHEN pr.statut = 'absent' THEN 1 END)::int AS absences
        FROM presences pr
        JOIN seances s ON pr.seance_id = s.id
        JOIN groupes g ON s.groupe_id = g.id
        JOIN utilisateurs u ON g.prof_id = u.id
        WHERE g.center_id = $1::uuid AND s.statut = 'terminee'
        GROUP BY u.id, u.nom, u.prenom ORDER BY absences DESC LIMIT 5
      `, centerId),

      prisma.$queryRawUnsafe<Record<string, unknown>[]>(`
        SELECT m.id, m.nom, COALESCE(SUM(pa.montant), 0)::float AS total_revenue
        FROM matieres m JOIN groupes g ON g.matiere_id = m.id
        LEFT JOIN paiements pa ON pa.groupe_id = g.id
        WHERE m.center_id = $1::uuid
        GROUP BY m.id, m.nom ORDER BY total_revenue DESC LIMIT 5
      `, centerId),

      prisma.$queryRawUnsafe<Record<string, unknown>[]>(`
        SELECT TO_CHAR(pa.date_paiement AT TIME ZONE '${APP_TIMEZONE}', 'YYYY-MM') AS month, SUM(pa.montant)::float AS revenue
        FROM paiements pa JOIN groupes g ON pa.groupe_id = g.id
        WHERE g.center_id = $1::uuid AND pa.date_paiement >= NOW() - INTERVAL '6 months'
        GROUP BY TO_CHAR(pa.date_paiement AT TIME ZONE '${APP_TIMEZONE}', 'YYYY-MM') ORDER BY month ASC
      `, centerId),

      prisma.$queryRawUnsafe<Record<string, unknown>[]>(`
        SELECT TO_CHAR(u.created_at AT TIME ZONE '${APP_TIMEZONE}', 'YYYY-MM') AS month, COUNT(*)::int AS count
        FROM utilisateurs u
        WHERE u.center_id = $1::uuid AND u.role = 'eleve' AND u.created_at >= NOW() - INTERVAL '6 months'
        GROUP BY TO_CHAR(u.created_at AT TIME ZONE '${APP_TIMEZONE}', 'YYYY-MM') ORDER BY month ASC
      `, centerId),

      prisma.$queryRawUnsafe<Record<string, unknown>[]>(`
        SELECT TO_CHAR(s.date, 'YYYY-MM') AS month,
          COUNT(CASE WHEN pr.statut = 'present' THEN 1 END)::int AS present,
          COUNT(CASE WHEN pr.statut = 'absent' THEN 1 END)::int AS absent
        FROM presences pr
        JOIN seances s ON pr.seance_id = s.id
        JOIN groupes g ON s.groupe_id = g.id
        WHERE g.center_id = $1::uuid AND s.date >= NOW() - INTERVAL '6 months'
        GROUP BY TO_CHAR(s.date, 'YYYY-MM') ORDER BY month ASC
      `, centerId),
    ]);

    const totalPaid = n(totalRevenue._sum.montant);
    const paidThisMonth = n(revenueThisMonth._sum.montant);
    const paidLastMonth = n(revenueLastMonth._sum.montant);
    const unpaidAmount = Array.isArray(totalUnpaid) ? n(totalUnpaid[0]?.total_unpaid) : 0;
    const revenueChange = paidLastMonth > 0 ? ((paidThisMonth - paidLastMonth) / paidLastMonth * 100) : 0;

    const mp = Array.isArray(monthlyPresences) ? monthlyPresences : [];
    const totalPresences = mp.reduce((s, m) => s + n(m.present) + n(m.absent), 0);
    const totalAbsences = mp.reduce((s, m) => s + n(m.absent), 0);
    const absenceRate = totalPresences > 0 ? (totalAbsences / totalPresences * 100) : 0;

    const studentsChange = studentsLastMonth > 0 ? ((studentsThisMonth - studentsLastMonth) / studentsLastMonth * 100) : 0;

    return NextResponse.json({
      totalStudents: n(totalStudents),
      studentsThisMonth: n(studentsThisMonth),
      studentsChange: Math.round(studentsChange * 10) / 10,
      totalTeachers: n(totalTeachers),
      totalSeances: n(totalSeances),
      seancesThisMonth: n(seancesThisMonth),
      totalPaid,
      paidThisMonth,
      paidLastMonth,
      revenueChange: Math.round(revenueChange * 10) / 10,
      unpaidAmount,
      absenceRate: Math.round(absenceRate * 10) / 10,
      topAbsenceTeacher: (Array.isArray(topAbsenceTeacher) ? topAbsenceTeacher : []).map((t) => ({
        id: String(t.id), nom: String(t.nom), prenom: String(t.prenom), absences: n(t.absences),
      })),
      topProfitSubject: (Array.isArray(topProfitSubject) ? topProfitSubject : []).map((s) => ({
        id: String(s.id), nom: String(s.nom), totalRevenue: n(s.total_revenue),
      })),
      monthlyRevenue: (Array.isArray(monthlyRevenue) ? monthlyRevenue : []).map((m) => ({
        month: String(m.month), revenue: n(m.revenue),
      })),
      monthlyStudents: (Array.isArray(monthlyStudents) ? monthlyStudents : []).map((m) => ({
        month: String(m.month), count: n(m.count),
      })),
      monthlyPresences: mp.map((m) => ({
        month: String(m.month), present: n(m.present), absent: n(m.absent),
      })),
    });
  } catch (error) {
    console.error("Admin analytics error:", error);
    return NextResponse.json({ error: "Erreur interne" }, { status: 500 });
  }
}
