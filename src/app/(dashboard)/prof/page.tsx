import { Suspense } from "react";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import {
  getProfDashboardStats,
  getProfDaySeances,
  getProfUpcomingSeances,
} from "@/lib/prof-dashboard-data";
import { SkeletonPage } from "@/components/ui/skeleton";
import ProfDashboardClient from "@/components/prof/prof-dashboard-client";
import {
  appNow,
  dateKey,
  dayValueFromKey,
  monthKey,
} from "@/lib/timezone";

async function ProfDashboardContent({ month, day }: { month: string; day: string }) {
  const session = await getServerSession(authOptions);
  const user = session?.user as
    | { id?: string; role?: string; centerId?: string; prenom?: string }
    | undefined;

  if (!user?.id) {
    redirect("/login");
  }

  if (user.role !== "prof" || !user.centerId) {
    redirect("/");
  }

  const [stats, upcomingSeances, daySeances] = await Promise.all([
    getProfDashboardStats(user.id, user.centerId),
    getProfUpcomingSeances(user.id, user.centerId),
    getProfDaySeances(user.id, user.centerId, day),
  ]);

  const todayKey = dateKey(appNow());
  const isToday = day === todayKey;
  const dayLabel = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(dayValueFromKey(day));

  return (
    <ProfDashboardClient
      prenom={user.prenom ?? "Prof"}
      stats={stats}
      upcomingSeances={upcomingSeances}
      daySeances={daySeances}
      day={day}
      todayKey={todayKey}
      month={month}
      dayLabel={dayLabel}
      isToday={isToday}
    />
  );
}

function normalizeDayParam(value?: string): string {
  const today = dateKey(appNow());
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  const parsed = dayValueFromKey(value);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return today;
  }
  return value > today ? today : value;
}

export default async function ProfDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; jour?: string }>;
}) {
  const params = await searchParams;
  const month = params.month || monthKey(appNow());
  const day = normalizeDayParam(params.jour);

  return (
    <Suspense fallback={<SkeletonPage />}>
      <ProfDashboardContent month={month} day={day} />
    </Suspense>
  );
}
