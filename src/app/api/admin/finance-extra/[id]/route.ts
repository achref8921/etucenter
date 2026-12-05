import { NextRequest, NextResponse } from "next/server";
import { requireActiveCenter, ADMIN_ROLES } from "@/lib/auth-helpers";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";

/**
 * Suppression d'une dépense ou d'un revenu direct.
 *   DELETE /api/admin/finance-extra/[id]?kind=expense|revenue
 * Isolation multi-tenant : on ne supprime que si la ligne appartient au centre.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, error } = await requireActiveCenter("DELETE", ADMIN_ROLES);
    if (error) return error;

    const centerId = (session.user as any).centerId;
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const kind = searchParams.get("kind");

    if (kind !== "expense" && kind !== "revenue") {
      return NextResponse.json({ error: "Type invalide" }, { status: 400 });
    }

    if (kind === "expense") {
      const existing = await prisma.centerExpense.findFirst({
        where: { id, centerId },
        select: { id: true },
      });
      if (!existing) {
        return NextResponse.json({ error: "Dépense introuvable" }, { status: 404 });
      }
      await prisma.centerExpense.delete({ where: { id: existing.id } });
    } else {
      const existing = await prisma.centerRevenue.findFirst({
        where: { id, centerId },
        select: { id: true },
      });
      if (!existing) {
        return NextResponse.json({ error: "Revenu introuvable" }, { status: 404 });
      }
      await prisma.centerRevenue.delete({ where: { id: existing.id } });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    logger.error("Erreur finances diverses (DELETE)", { error });
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
