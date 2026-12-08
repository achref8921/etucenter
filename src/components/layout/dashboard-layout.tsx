"use client";

import { useEffect, useState, Suspense } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "./sidebar";
import Header from "./header";
import BottomNav from "./bottom-nav";
import { NavModeProvider } from "@/components/nav-mode-provider";
import SessionGuard from "@/components/session-guard";
import { ToastProvider } from "@/components/ui/toast";
import BackButton from "@/components/ui/back-button";
import { Role } from "@/types/role";
import AssistantWidget from "@/components/assistant/assistant-widget";
import UsageTracker from "@/components/usage-tracker";
import CenterWatermark from "./center-watermark";
import RouteTransition from "./route-transition";
import { setCachedBranding } from "@/lib/branding-cache";
import { ChatUnreadProvider } from "@/components/chat/chat-unread-provider";
import { WhatsNewProvider } from "@/components/whats-new/whats-new-provider";
import { AlertTriangle, Clock, CreditCard } from "lucide-react";
import type { CenterSubscriptionNotice } from "@/lib/subscription-service";
import { formatDateLong } from "@/lib/timezone";

interface DashboardLayoutProps {
  children: React.ReactNode;
  user: {
    id: string;
    nom: string;
    prenom: string;
    email: string;
    image?: string | null;
    role: Role;
    centerId?: string;
    frozen?: boolean;
    peutGererEleves?: boolean;
    peutEncaisserReverse?: boolean;
  };
  centerName?: string;
  centerLogo?: string | null;
  frozen?: boolean;
  subscriptionNotice?: CenterSubscriptionNotice | null;
}

const GRACE_DAYS = 3;

function formatNoticeDate(iso: string): string {
  if (!iso) return "—";
  return formatDateLong(iso);
}

function SubscriptionBanner({ notice }: { notice: CenterSubscriptionNotice }) {
  const dateLabel = formatNoticeDate(notice.dateFin);
  const amount = notice.montant.toLocaleString("fr-TN");

  const urgent =
    notice.state === "due_today" ||
    notice.state === "grace" ||
    notice.state === "overdue" ||
    notice.state === "suspended";

  let title = "Abonnement";
  let detail = "";

  if (notice.state === "due_soon") {
    title =
      notice.daysLeft === 1
        ? "Abonnement : échéance demain"
        : `Abonnement : ${notice.daysLeft} jours restants`;
    detail = `Échéance le ${dateLabel}. Montant à régler : ${amount} DT.`;
  } else if (notice.state === "due_today") {
    title = "Abonnement : à régler aujourd'hui";
    detail = `Échéance le ${dateLabel}. Montant : ${amount} DT.`;
  } else if (notice.state === "grace") {
    const remaining = Math.max(0, GRACE_DAYS + notice.daysLeft);
    title = `Abonnement impayé — jour ${Math.abs(notice.daysLeft)}/${GRACE_DAYS} de grâce`;
    detail =
      remaining > 0
        ? `Échéance dépassée depuis le ${dateLabel}. Sans paiement, vos comptes seront gelés dans ${remaining} jour${remaining > 1 ? "s" : ""}.`
        : `Échéance dépassée depuis le ${dateLabel}. Sans paiement, vos comptes seront gelés demain.`;
  } else if (notice.state === "overdue") {
    title = "Abonnement expiré";
    detail = `Échéance dépassée depuis le ${dateLabel}. Montant : ${amount} DT. Régularisez auprès de l'administration.`;
  } else {
    title = "Abonnement impayé : comptes gelés";
    detail = `Échéance dépassée depuis le ${dateLabel}. Régularisez auprès de l'administration pour réactiver votre centre.`;
  }

  const Icon = urgent ? AlertTriangle : Clock;

  return (
    <div
      role="status"
      className={`flex items-start gap-3 border-b px-4 py-2.5 sm:px-5 ${
        urgent
          ? "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-200"
          : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200"
      }`}
    >
      <span
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
          urgent
            ? "bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300"
            : "bg-amber-100 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300"
        }`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-[13px] font-semibold">
          {title}
          {!urgent && (
            <span className="inline-flex h-1.5 w-1.5 rounded-full bg-amber-500">
              <span className="h-1.5 w-1.5 animate-ping rounded-full bg-amber-500" />
            </span>
          )}
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed opacity-90">{detail}</p>
      </div>
      {notice.montant > 0 && (
        <span
          className={`hidden shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:flex ${
            urgent
              ? "bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200"
              : "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200"
          }`}
        >
          <CreditCard className="h-3 w-3" />
          {amount} DT
        </span>
      )}
    </div>
  );
}

export default function DashboardLayoutClient(props: DashboardLayoutProps) {
  return (
    <NavModeProvider>
      <WhatsNewProvider userId={props.user.id} role={props.user.role}>
        <DashboardShell {...props} />
      </WhatsNewProvider>
    </NavModeProvider>
  );
}

function DashboardShell({ children, user, centerName, centerLogo, frozen, subscriptionNotice }: DashboardLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [frozenState, setFrozenState] = useState(!!frozen);
  const pathname = usePathname();

  useEffect(() => {
    setCachedBranding(centerLogo ?? null, centerName ?? null);
  }, [centerLogo, centerName]);

  const roleHome =
    user.role === "admin"
      ? "/admin"
      : user.role === "eleve"
        ? "/eleve"
        : user.role === "super_admin"
          ? "/super-admin"
          : "/prof";

  const showBackButton = pathname !== roleHome;
  const isChat = pathname === "/messages";

  useEffect(() => {
    if (!user.centerId) return;
    const check = async () => {
      try {
        const sessRes = await fetch("/api/auth/session");
        const sess = await sessRes.json();
        if (sess?.user?.id !== user.id) return;
        if (typeof sess?.user?.frozen === "boolean") {
          setFrozenState(sess.user.frozen);
        }
      } catch {}
    };
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") void check();
    }, 120000);
    return () => clearInterval(interval);
  }, [user.centerId, user.id]);

  return (
    <ToastProvider>
      <ChatUnreadProvider>
      <div
        className={
          isChat
            ? "h-[100dvh] overflow-hidden overscroll-none bg-[var(--background)]"
            : "min-h-screen bg-[var(--background)]"
        }
      >
        <SessionGuard />
        <RouteTransition />
        <Suspense fallback={null}>
          <UsageTracker />
        </Suspense>
        <Sidebar
          role={user.role}
          centerName={centerName}
          centerLogo={centerLogo}
          peutGererEleves={user.peutGererEleves}
          peutEncaisserReverse={user.peutEncaisserReverse}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <div className="relative md:pl-64">
          <Header
            centerLogo={centerLogo}
            onMenuToggle={() => setSidebarOpen(!sidebarOpen)}
            fallbackUser={user}
          />
          {user.role === "admin" && subscriptionNotice && (
            <SubscriptionBanner notice={subscriptionNotice} />
          )}
          {frozenState && (
            <div className="flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-[var(--text-body)] font-medium text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
              Compte gelé : aucune modification autorisée
              <span className="hidden sm:inline">— vous pouvez uniquement consulter vos informations</span>
            </div>
          )}
          <main
            data-glass=""
            className={
              isChat
                ? `relative h-[calc(100dvh-3.5rem-4.25rem-env(safe-area-inset-bottom))] overflow-hidden overscroll-none md:h-[calc(100dvh-3.5rem)] ${frozenState ? "frozen-mode" : ""}`
                : `relative min-h-[calc(100dvh-3.5rem)] p-4 sm:p-5 lg:p-6 pb-28 md:pb-6 ${frozenState ? "frozen-mode" : ""}`
            }
          >
            <CenterWatermark logo={centerLogo} />
            {isChat ? (
              <div key={pathname} className="h-full animate-fade-in motion-reduce:animate-none">
                {children}
              </div>
            ) : (
              <div className="relative">
                {showBackButton && (
                  <div className="mb-3">
                    <BackButton fallbackHref={roleHome} />
                  </div>
                )}
                <div key={pathname} className="animate-fade-in motion-reduce:animate-none">
                  {children}
                </div>
              </div>
            )}
          </main>
        </div>

        <BottomNav role={user.role} peutGererEleves={user.peutGererEleves} peutEncaisserReverse={user.peutEncaisserReverse} />
        {!isChat && (user.role === "admin" || user.role === "prof") && (
          <AssistantWidget isProf={user.role === "prof"} />
        )}
      </div>
      </ChatUnreadProvider>
    </ToastProvider>
  );
}
