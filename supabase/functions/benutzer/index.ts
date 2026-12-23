// Benutzerverwaltung. Nur aktive Administratoren duerfen Konten anlegen und aendern.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const antwort = (status: number, daten: unknown) =>
  new Response(JSON.stringify(daten), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
const fehler = (status: number, text: string) => antwort(status, { fehler: text });

const passwortFehler = (p: unknown) =>
  typeof p !== "string" || p.length < 6
    ? "Das Passwort muss mindestens 6 Zeichen haben."
    : new TextEncoder().encode(p).length > 72
    ? "Das Passwort ist zu lang (höchstens 72 Zeichen)."
    : null;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fehler(405, "Methode nicht erlaubt.");

  const db = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await db.auth.getUser(token);
  if (!user) return fehler(401, "Nicht angemeldet.");
  const { data: ich } = await db.from("profile").select("ist_admin, aktiv").eq("id", user.id).maybeSingle();
  if (!ich?.aktiv || !ich.ist_admin) return fehler(403, "Nur für Administratoren.");

  // deno-lint-ignore no-explicit-any
  let b: any;
  try {
    b = await req.json();
  } catch {
    return fehler(400, "Ungültige Anfrage.");
  }

  if (b?.aktion === "anlegen") {
    const benutzername = String(b.benutzername ?? "").trim().toLowerCase();
    const anzeigename = String(b.anzeigename ?? "").trim() || benutzername;
    if (!/^[a-z0-9._-]{2,30}$/.test(benutzername) || !/^[a-z0-9]+([._-][a-z0-9]+)*$/.test(benutzername)) {
      return fehler(400, "Benutzername: 2 bis 30 Zeichen, nur a bis z, Ziffern, Punkt, Binde- und Unterstrich.");
    }
    if (anzeigename.length > 80) return fehler(400, "Der Name ist zu lang.");
    const pf = passwortFehler(b.passwort);
    if (pf) return fehler(400, pf);
    const { data: vorhanden } = await db.from("profile").select("id").eq("benutzername", benutzername).maybeSingle();
    if (vorhanden) return fehler(409, "Dieser Benutzername ist bereits vergeben.");

    const { data, error } = await db.auth.admin.createUser({
      email: `${benutzername}@baustellendoku.local`,
      password: b.passwort,
      email_confirm: true,
    });
    if (error || !data.user) {
      console.error(error);
      return fehler(400, "Benutzer konnte nicht angelegt werden. Eventuell ist der Name vergeben oder das Passwort zu schwach.");
    }
    const { error: pe } = await db.from("profile").insert({
      id: data.user.id,
      benutzername,
      anzeigename,
      ist_admin: b.ist_admin === true,
    });
    if (pe) {
      console.error(pe);
      await db.auth.admin.deleteUser(data.user.id);
      return fehler(500, "Benutzer konnte nicht angelegt werden.");
    }
    return antwort(200, { id: data.user.id });
  }

  const { data: ziel } = await db.from("profile").select("id").eq("id", String(b?.id ?? "")).maybeSingle();
  if (!ziel) return fehler(404, "Benutzer nicht gefunden.");

  if (b.aktion === "passwort") {
    const pf = passwortFehler(b.passwort);
    if (pf) return fehler(400, pf);
    const { error } = await db.auth.admin.updateUserById(ziel.id, { password: b.passwort });
    if (error) {
      console.error(error);
      return fehler(400, "Passwort wurde nicht angenommen. Bitte ein stärkeres wählen.");
    }
    return antwort(200, { ok: true });
  }

  if (b.aktion === "status") {
    if (typeof b.aktiv !== "boolean" || typeof b.ist_admin !== "boolean") return fehler(400, "Ungültige Anfrage.");
    // Verhindert, dass sich der letzte Administrator aussperrt.
    if (ziel.id === user.id) return fehler(400, "Das eigene Konto kann hier nicht geändert werden.");
    const { error } = await db.from("profile").update({ aktiv: b.aktiv, ist_admin: b.ist_admin }).eq("id", ziel.id);
    if (error) {
      console.error(error);
      return fehler(500, "Änderung fehlgeschlagen.");
    }
    // Die Sperre ueber das Profil wirkt sofort, der Bann verhindert zusaetzlich neue Sitzungen.
    const { error: be } = await db.auth.admin.updateUserById(ziel.id, { ban_duration: b.aktiv ? "none" : "876000h" });
    if (be) console.error(be);
    return antwort(200, { ok: true });
  }

  return fehler(400, "Unbekannte Aktion.");
});
