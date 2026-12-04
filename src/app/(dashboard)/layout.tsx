import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isMaintenanceMode } from "@/lib/settings";
import { getCenterSubscriptionNotice } from "@/lib/subscription-service";
import DashboardLayoutClient from "@/components/layout/dashboard-layout";
import type { SessionUser } from "@/types";

// La session et le centre sont nécessaires avant de rendre quoi que ce soit :
// ce segment doit pouvoir bloquer (pas de coquille statique partielle).
export const unstable_instant = false;

export default async function DashboardRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session) {
    redirect("/login");
  }

  const role = (session.user as any).role as string;

  if (role === "super_admin") {
    return <>{children}</>;
  }

  if (await isMaintenanceMode()) {
    redirect("/maintenance");
  }

  const centerId = (session.user as any).centerId;

  let centerName = "Étudnet";
  let centerLogo: string | null = null;

  if (centerId) {
    const center = await prisma.center.findUnique({
      where: { id: centerId },
      select: { name: true, logo: true },
    });
    centerName = center?.name ?? "Étudnet";
    centerLogo = center?.logo ?? null;
  }

  const frozen = (session.user as any).frozen === true;

  // Bandeau d'échéance d'abonnement affiché au propriétaire/gérant du centre.
  const subscriptionNotice =
    role === "admin" && centerId ? await getCenterSubscriptionNotice(centerId) : null;

  const user: SessionUser = {
    id: session.user.id,
    nom: session.user.nom,
    prenom: session.user.prenom,
    role: session.user.role as SessionUser["role"],
    email: session.user.email ?? "",
    image: session.user.image ?? null,
    centerId: session.user.centerId,
    frozen,
    peutGererEleves: (session.user as any).peutGererEleves === true,
    peutEncaisserReverse: (session.user as any).peutEncaisserReverse === true,
  };

  return (
    <DashboardLayoutClient
      user={user}
      centerName={centerName}
      centerLogo={centerLogo}
      frozen={frozen}
      subscriptionNotice={subscriptionNotice}
    >
      {children}
    </DashboardLayoutClient>
  );
}
