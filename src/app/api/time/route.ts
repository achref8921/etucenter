import { NextResponse } from "next/server";
import { APP_TIMEZONE } from "@/lib/timezone";

/**
 * Heure de référence du serveur : le navigateur s'en sert pour recaler son
 * horloge et ne plus dépendre de l'heure du PC de l'utilisateur.
 * (Route dynamique par nature : pas de config de segment, incompatible avec
 * `cacheComponents`.)
 */
export async function GET() {
  return NextResponse.json(
    { now: Date.now(), timezone: APP_TIMEZONE },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
