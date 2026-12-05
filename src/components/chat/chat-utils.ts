import type { ChatRole, ChatUser } from "@/types/chat";
import {
  APP_TIMEZONE,
  addDaysToKey,
  appNow,
  dateKey,
  formatDate as formatDateTz,
  formatTime as formatTimeTz,
  todayKey,
  zonedParts,
} from "@/lib/timezone";

export const ROLE_LABELS: Record<ChatRole, string> = {
  admin: "Administration",
  prof: "Professeur",
  eleve: "Élève",
};

export const ROLE_PLURALS: Record<ChatRole, string> = {
  admin: "Administration",
  prof: "Professeurs",
  eleve: "Élèves",
};

export const ROLE_ORDER: ChatRole[] = ["prof", "admin", "eleve"];

export function fullName(user: Pick<ChatUser, "prenom" | "nom"> | null | undefined): string {
  if (!user) return "";
  return `${user.prenom || ""} ${user.nom || ""}`.trim();
}

export function initialsOf(user: Pick<ChatUser, "prenom" | "nom"> | null | undefined): string {
  if (!user) return "?";
  const first = (user.prenom || "").trim().charAt(0);
  const last = (user.nom || "").trim().charAt(0);
  return (first + last).toUpperCase() || "?";
}

export function isOnline(lastSeenAt: string | null | undefined): boolean {
  if (!lastSeenAt) return false;
  const time = new Date(lastSeenAt).getTime();
  if (Number.isNaN(time)) return false;
  return appNow().getTime() - time < 2 * 60 * 1000;
}

export function lastSeenLabel(lastSeenAt: string | null | undefined): string {
  if (!lastSeenAt) return "Hors ligne";
  if (isOnline(lastSeenAt)) return "En ligne";
  const diff = appNow().getTime() - new Date(lastSeenAt).getTime();
  if (Number.isNaN(diff) || diff < 0) return "Hors ligne";
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `Vu il y a ${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Vu il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "Vu hier";
  if (days < 7) return `Vu il y a ${days} j`;
  return `Vu le ${formatDateTz(lastSeenAt)}`;
}

export function isSameDay(first: string | Date, second: string | Date): boolean {
  const a = first instanceof Date ? first : new Date(first);
  const b = second instanceof Date ? second : new Date(second);
  return dateKey(a) === dateKey(b);
}

export function formatMessageTime(value: string | Date): string {
  return formatTimeTz(value instanceof Date ? value : new Date(value));
}

export function formatListTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  const now = appNow();
  const today = todayKey();
  const key = dateKey(date);

  if (key === today) return formatMessageTime(date);
  if (key === addDaysToKey(today, -1)) return "Hier";

  const diffDays = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${key}T00:00:00Z`)) / 86400000
  );
  if (diffDays > 1 && diffDays < 7) {
    return new Intl.DateTimeFormat("fr-FR", {
      weekday: "short",
      timeZone: APP_TIMEZONE,
    })
      .format(date)
      .replace(".", "");
  }
  if (zonedParts(date).year === zonedParts(now).year) {
    return new Intl.DateTimeFormat("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      timeZone: APP_TIMEZONE,
    }).format(date);
  }
  return formatDateTz(date);
}

export function formatDayLabel(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  const now = appNow();
  const today = todayKey();
  const key = dateKey(date);

  if (key === today) return "Aujourd'hui";
  if (key === addDaysToKey(today, -1)) return "Hier";

  const diffDays = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${key}T00:00:00Z`)) / 86400000
  );
  if (diffDays > 1 && diffDays < 7) {
    return new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      timeZone: APP_TIMEZONE,
    }).format(date);
  }
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: zonedParts(date).year === zonedParts(now).year ? undefined : "numeric",
    timeZone: APP_TIMEZONE,
  }).format(date);
}

export function previewText(content: string): string {
  const singleLine = content.replace(/\s+/g, " ").trim();
  return singleLine.length > 90 ? `${singleLine.slice(0, 87)}…` : singleLine;
}

export function groupContactsByRole<T extends { role: ChatRole }>(contacts: T[]): {
  role: ChatRole;
  label: string;
  items: T[];
}[] {
  return ROLE_ORDER.map((role) => ({
    role,
    label: ROLE_PLURALS[role],
    items: contacts.filter((contact) => contact.role === role),
  })).filter((group) => group.items.length > 0);
}
