import { type ClassValue, clsx } from "clsx";
import {
  APP_TIMEZONE,
  appNow,
  dateKey,
  dayValue,
  endOfDayInstant,
  formatDate as formatDateTz,
  formatDateTime as formatDateTimeTz,
  startOfDayInstant,
  timeValueToHm,
  todayKey,
} from "./timezone";

export { APP_TIMEZONE };

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatDate(date: Date | string): string {
  return formatDateTz(date);
}

export function formatDateTime(date: Date | string): string {
  return formatDateTimeTz(date);
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("fr-TN", {
    style: "decimal",
    minimumFractionDigits: 2,
  }).format(amount) + " DT";
}

/**
 * Heure d'un champ `@db.Time` (stocké comme une date UTC dont seules les
 * heures/minutes portent le sens métier).
 */
export function formatTime(time: Date | string | null): string {
  if (!time) return "";
  return timeValueToHm(time);
}

/**
 * Date du jour au format `YYYY-MM-DD` dans le fuseau de référence,
 * utilisable telle quelle par un `<input type="date">` et comparable
 * lexicographiquement.
 */
export function todayDateInputValue(
  now: Date = appNow(),
  timeZone: string = APP_TIMEZONE
): string {
  return dateKey(now, timeZone);
}

/**
 * Une séance de rattrapage (ou « séance passée ») constate un cours déjà
 * donné : sa date ne peut donc jamais être postérieure à aujourd'hui.
 */
export const RATTRAPAGE_DATE_FUTURE_MESSAGE =
  "Une séance passée ne peut pas être datée dans le futur";

/**
 * Autorise le pointage depuis le jour de la séance jusqu'à 7 jours après.
 * Les bornes sont calculées dans le fuseau du centre, indépendamment de
 * l'horloge/fuseau de l'appareil.
 */
export function canModifyAttendance(
  seanceDate: Date | string,
  _heureDebut?: Date | string | null,
  _heureFin?: Date | string | null,
  now: Date = appNow()
): boolean {
  const key =
    typeof seanceDate === "string"
      ? dateKey(new Date(seanceDate))
      : dateKey(seanceDate);
  const dayStart = startOfDayInstant(dayValue(new Date(`${key}T00:00:00Z`)));
  const windowEnd = new Date(
    endOfDayInstant(dayValue(new Date(`${key}T00:00:00Z`))).getTime() +
      7 * 24 * 60 * 60 * 1000
  );
  return now >= dayStart && now <= windowEnd;
}

/**
 * Conservé pour compatibilité : l'heure du serveur fait foi, le décalage
 * fourni par le navigateur n'est plus utilisé.
 */
export function clientNowFromOffset(_offsetMinutes?: number | null): Date {
  return appNow();
}

/** Clé de jour `YYYY-MM-DD` dans le fuseau du centre. */
export function dateKeyOf(date: Date | string = new Date()): string {
  return dateKey(new Date(date));
}

/** Clé de jour d'aujourd'hui dans le fuseau du centre. */
export function todayKeyValue(): string {
  return todayKey();
}

export function generateRandomCode(): string {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

export function generateProfCode(): string {
  return "P" + Math.floor(1000 + Math.random() * 9000).toString();
}

export function generateCenterCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function generateInitialPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const length = 8;
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

export const MAX_IMAGE_DATA_URL_LENGTH = 200_000;
export const MAX_IMAGE_URL_LENGTH = 2_000;

export function sanitizeImageValue(value: string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) return null;
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed.length <= MAX_IMAGE_URL_LENGTH ? trimmed : null;
  }
  if (/^data:image\/(png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function isValidImageDataUrl(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (trimmed.length > MAX_IMAGE_DATA_URL_LENGTH) return false;
  return /^data:image\/(png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
}
