/**
 * Source de temps unique de l'application.
 *
 * Règles :
 *  - Toutes les dates « métier » (séances, échéances, mois comptables,
 *    « aujourd'hui », etc.) sont exprimées dans le fuseau du centre
 *    (`Africa/Tunis` par défaut), jamais dans le fuseau de l'appareil.
 *  - Les horodatages techniques (`createdAt`, `paidAt`, …) sont affichés
 *    dans ce même fuseau.
 *  - Les champs `@db.Date` / `@db.Time` de Prisma sont stockés à minuit UTC
 *    (ou à l'heure « murale » en UTC) : on les manipule avec les helpers
 *    `…DayValue` / `formatTimeUtc` pour ne pas les décaler.
 *  - L'heure « maintenant » peut être recalée sur celle du serveur côté
 *    navigateur (`syncClock`), pour ne jamais dépendre de l'horloge du PC.
 */

export const APP_TIMEZONE =
  process.env.NEXT_PUBLIC_APP_TIMEZONE || "Africa/Tunis";

const DAY_MS = 86_400_000;

export interface ZonedParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    partsFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Découpe un instant dans le fuseau demandé. */
export function zonedParts(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(date);
  const value = (type: string) => {
    const part = parts.find((p) => p.type === type);
    return part ? parseInt(part.value, 10) : 0;
  };
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

/** Décalage (en ms) du fuseau par rapport à UTC pour un instant donné. */
function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Convertit une date/heure « murale » du fuseau en instant UTC réel.
 * Gère les changements d'heure (boucle de correction).
 */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  timeZone: string = APP_TIMEZONE
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  let offset = timeZoneOffsetMs(new Date(guess), timeZone);
  let ts = guess - offset;
  const corrected = timeZoneOffsetMs(new Date(ts), timeZone);
  if (corrected !== offset) {
    offset = corrected;
    ts = guess - offset;
  }
  return new Date(ts);
}

/** Clé `YYYY-MM-DD` de l'instant dans le fuseau. */
export function dateKey(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): string {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Clé `YYYY-MM` de l'instant dans le fuseau. */
export function monthKey(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): string {
  const p = zonedParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}`;
}

export function todayKey(timeZone: string = APP_TIMEZONE): string {
  return dateKey(new Date(), timeZone);
}

/**
 * Normalise une date en `Date` à minuit UTC représentant le jour calendaire
 * du fuseau. Utilisable pour les champs `@db.Date` et les soustractions de
 * jours (même représentation que `startOfUtcDay` de l'ancien code).
 */
export function dayValue(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  return new Date(Date.UTC(p.year, p.month - 1, p.day));
}

/** `Date` à minuit UTC correspondant à une clé `YYYY-MM-DD` (`@db.Date`). */
export function dayValueFromKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Minuit réel (instant UTC) du jour calendaire du fuseau. */
export function startOfDayInstant(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  return zonedTimeToUtc(p.year, p.month, p.day, 0, 0, 0, timeZone);
}

/** 23:59:59.999 réel (instant UTC) du jour calendaire du fuseau. */
export function endOfDayInstant(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  const next = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  const nextStart = zonedTimeToUtc(
    next.getUTCFullYear(),
    next.getUTCMonth() + 1,
    next.getUTCDate(),
    0,
    0,
    0,
    timeZone
  );
  return new Date(nextStart.getTime() - 1);
}

/** Premier instant réel (UTC) du mois calendaire du fuseau. */
export function startOfMonthInstant(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  return zonedTimeToUtc(p.year, p.month, 1, 0, 0, 0, timeZone);
}

/** Premier instant réel (UTC) du mois suivant. */
export function startOfNextMonthInstant(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  const y = p.month === 12 ? p.year + 1 : p.year;
  const m = p.month === 12 ? 1 : p.month + 1;
  return zonedTimeToUtc(y, m, 1, 0, 0, 0, timeZone);
}

/** Dernier instant réel (UTC) du mois calendaire du fuseau. */
export function endOfMonthInstant(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  return new Date(startOfNextMonthInstant(date, timeZone).getTime() - 1);
}

/** Minuit UTC du 1er du mois calendaire du fuseau (pour les `@db.Date`). */
export function monthStartDayValue(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  return new Date(Date.UTC(p.year, p.month - 1, 1));
}

/** Minuit UTC du 1er du mois suivant (bornes exclusives). */
export function nextMonthStartDayValue(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  return new Date(Date.UTC(p.year, p.month, 1));
}

/** Ajoute des jours à une clé `YYYY-MM-DD`. */
export function addDaysToKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

/** Nombre de jours calendaires entre deux clés / dates. */
export function daysBetweenKeys(fromKey: string, toKey: string): number {
  const toUtc = (key: string) => {
    const [y, m, d] = key.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(toKey) - toUtc(fromKey)) / DAY_MS);
}

/** Ajoute des jours à une valeur « jour » (minuit UTC). */
export function addDaysToDayValue(value: Date, days: number): Date {
  return new Date(value.getTime() + days * DAY_MS);
}

/**
 * Construit l'instant réel correspondant à une date `YYYY-MM-DD` et une heure
 * murale (`HH:mm`, `HH:mm:ss`, éventuellement suffixée `Z` car les champs
 * `@db.Time` sont exposés comme des dates UTC) dans le fuseau de référence.
 */
export function zonedDateTimeFromParts(
  dateStr: string,
  timeStr?: string | null,
  timeZone: string = APP_TIMEZONE
): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  const time = (timeStr ?? "00:00:00").replace(/Z$/, "");
  const [hh = "0", mm = "0", ss = "0"] = time.split(":");
  return zonedTimeToUtc(
    y,
    m,
    d,
    parseInt(hh, 10) || 0,
    parseInt(mm, 10) || 0,
    Math.floor(parseFloat(ss)) || 0,
    timeZone
  );
}

/**
 * Valeur `@db.Time` (date UTC à 1970-01-01) portant l'heure murale de
 * l'instant dans le fuseau du centre.
 */
export function timeOfDayValue(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): Date {
  const p = zonedParts(date, timeZone);
  return new Date(Date.UTC(1970, 0, 1, p.hour, p.minute, 0));
}

/** Convertit `HH:mm` (ou une chaîne ISO contenant l'heure) en valeur `@db.Time`
 * (UTC), indépendamment de l'appareil. */
export function parseHmToTimeValue(value?: string | null): Date | null {
  if (!value) return null;
  const raw = value.trim();
  // Certains formulaires envoient une chaîne ISO (`…THH:mm:ss.sssZ`) : on ne
  // garde alors que la partie horaire.
  const clock = raw.includes("T") ? raw.slice(raw.indexOf("T") + 1) : raw;
  const match = /^(\d{1,2}):(\d{2})/.exec(clock);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return new Date(Date.UTC(1970, 0, 1, h, m, 0));
}

/** Année calendaire dans le fuseau du centre. */
export function yearValue(
  date: Date = new Date(),
  timeZone: string = APP_TIMEZONE
): number {
  return zonedParts(date, timeZone).year;
}

/** Heure « murale » `HH:mm` d'un champ `@db.Time` (stocké en UTC). */
export function timeValueToHm(value: Date | string | null): string {
  if (!value) return "";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(
    d.getUTCMinutes()
  ).padStart(2, "0")}`;
}

export function formatDate(
  date: Date | string,
  timeZone: string = APP_TIMEZONE
): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone,
  }).format(new Date(date));
}

export function formatDateLong(
  date: Date | string,
  timeZone: string = APP_TIMEZONE
): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone,
  }).format(new Date(date));
}

export function formatDateTime(
  date: Date | string,
  timeZone: string = APP_TIMEZONE
): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(date));
}

export function formatTime(
  date: Date | string,
  timeZone: string = APP_TIMEZONE
): string {
  return new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(new Date(date));
}

// ─── Horloge serveur ────────────────────────────────────────────────────────

let clockOffsetMs = 0;

/** Recale l'horloge du navigateur sur celle du serveur. */
export function syncClock(serverNow: Date | string | number): void {
  const ts = new Date(serverNow).getTime();
  if (Number.isFinite(ts)) clockOffsetMs = ts - Date.now();
}

/** Instant « maintenant » fiable (recalé sur le serveur côté client). */
export function appNow(): Date {
  return new Date(Date.now() + clockOffsetMs);
}
