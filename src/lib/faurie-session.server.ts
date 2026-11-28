/**
 * Session Faurie AutoConnect côté serveur (lecture seule), parcours normal du portail.
 * - Hôte épinglé autoconnect.reyrey-neo.fr ; chemins de consultation connus uniquement.
 * - Panier, commande, devis : refusés. Une seule tentative de connexion, aucune relance.
 * - Les valeurs de contexte (idSession, groupe…) viennent exclusivement des pages reçues.
 * - Ne renvoie ni cookies, ni jetons, ni identifiants, ni valeurs de champs cachés.
 */
export const FAURIE_HOST = "autoconnect.reyrey-neo.fr";
const BASE = `https://${FAURIE_HOST}`;
export const FAURIE_ENTRY = "/autoconnect/neo/FAURIEHUBPR";
const P = {
  login: "/autoconnect/jsp/accueil/login.jsp",
  menu: "/autoconnect/jsp/menu.jsp",
  catalogue: "/autoconnect/jsp/PR/catalogue/catalogue.jsp",
  search: "/autoconnect/jsp/PR/catalogue/rechercheAutre.jsp",
  tyre: "/autoconnect/jsp/PR/catalogue/recherchePneu.jsp",
  results: "/autoconnect/jsp/PR/catalogue/resultats.jsp",
} as const;
const ALLOWED = new Set<string>([FAURIE_ENTRY, ...Object.values(P)]);
const FORBIDDEN = /(panier|cart|basket|commande|order|devis|quote|checkout|valid|paiement|payment)/i;
const UA = "DDA-Connect/1.0 (consultation catalogue, compte client)";
const STEP_TIMEOUT_MS = 12_000;

export type FaurieStep = { step: string; status: number | null; note: string };
type Jar = Map<string, string>;
type Fields = Record<string, string>;

export function assertFauriePath(path: string): string {
  const u = new URL(path, BASE);
  if (u.protocol !== "https:" || u.host !== FAURIE_HOST) throw new Error("Hôte non autorisé.");
  const clean = u.pathname.replace(/\/[^/]+\/\.\.\//g, "/");
  if (FORBIDDEN.test(clean) || !ALLOWED.has(clean)) throw new Error("Chemin non autorisé.");
  return `${BASE}${clean}`;
}

function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}
const attr = (tag: string, name: string) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? "") : null;
};

/** Champs du portail : par nom et par classe (le JS du portail assemble data-form par classes). */
export function faurieFields(html: string): { byName: Fields; byClass: Record<string, Fields> } {
  const byName: Fields = {};
  const byClass: Record<string, Fields> = {};
  for (const tag of html.match(/<(input|select|textarea)\b[^>]*>/gi) ?? []) {
    const name = attr(tag, "name");
    if (!name) continue;
    let value = attr(tag, "value") ?? "";
    if (/^<select/i.test(tag)) {
      const rest = html.slice(html.indexOf(tag));
      const sel = /<option\b[^>]*selected[^>]*>/i.exec(rest.slice(0, rest.search(/<\/select>/i)));
      value = sel ? attr(sel[0], "value") ?? "" : value;
    }
    if (!(name in byName)) byName[name] = value;
    for (const c of (attr(tag, "class") ?? "").split(/\s+/).filter(Boolean)) {
      (byClass[c] ??= {})[name] ??= value;
    }
  }
  return { byName, byClass };
}

/** Action observée vers un chemin connu : paramètres de son formaction + champs de ses classes data-form. */
export function faurieAction(html: string, path: string): Fields | null {
  const fields = faurieFields(html);
  for (const tag of html.match(/<[a-z]+\b[^>]*\b(?:formaction|data-url|action)\s*=[^>]*>/gi) ?? []) {
    const target = attr(tag, "formaction") ?? attr(tag, "data-url") ?? attr(tag, "action");
    if (!target) continue;
    let u: URL;
    try { u = new URL(target.trim(), `${BASE}/autoconnect/jsp/x/`); } catch { continue; }
    const clean = u.pathname.replace(/\/[^/]+\/\.\.\//g, "/");
    if (u.host !== FAURIE_HOST || clean !== path) continue;
    const out: Fields = {};
    u.searchParams.forEach((v, k) => { out[k] = v; });
    const forms = [...tag.matchAll(/data-form\s*=\s*"([^"]*)"/gi)].flatMap((m) => (m[1] ?? "").split(/\s+/)).filter(Boolean);
    for (const c of forms) Object.assign(out, fields.byClass[c] ?? (c in fields.byName ? { [c]: fields.byName[c] } : {}));
    return out;
  }
  return null;
}

/** Structure assainie (noms seulement) pour diagnostic. */
export function faurieStructure(html: string) {
  const actions = [...new Set((html.match(/formaction\s*=\s*"?([^"\s>]+)/gi) ?? []).map((s) => s.replace(/^formaction\s*=\s*"?/i, "").split("?")[0]))];
  return { length: html.length, inputs: Object.keys(faurieFields(html).byName), actions };
}

export const faurieAntiRobot = (html: string) => /(captcha|g-recaptcha|hcaptcha|turnstile|cf-challenge|robot)/i.test(html);
export const faurieLoggedIn = (html: string) => /d[ée]connexion|logout|deconnect/i.test(html);
const loginError = (html: string) =>
  /(identifiant est incorrect|compte a été suspendu|Erreur lors de la connexion)/i.exec(html.replace(/<[^>]*hidden[^>]*>[\s\S]*?<\/[^>]+>/gi, ""))?.[0] ?? null;

async function post(jar: Jar, path: string, body: Fields, signal: AbortSignal) {
  const url = assertFauriePath(path);
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), STEP_TIMEOUT_MS);
  const abort = () => ctrl.abort();
  signal.addEventListener("abort", abort);
  try {
    const res = await fetch(url, {
      method: path === FAURIE_ENTRY ? "GET" : "POST",
      redirect: "manual",
      signal: ctrl.signal,
      headers: {
        "User-Agent": UA, Accept: "text/html", "X-Requested-With": "XMLHttpRequest",
        Origin: BASE, Referer: `${BASE}${FAURIE_ENTRY}`,
        Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(path === FAURIE_ENTRY ? {} : { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" }),
      },
      body: path === FAURIE_ENTRY ? null : new URLSearchParams(body).toString(),
    });
    for (const c of (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? []) {
      const pair = c.split(";")[0] ?? ""; const i = pair.indexOf("=");
      if (i > 0) jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
    }
    return { status: res.status, html: await res.text() };
  } finally { clearTimeout(t); signal.removeEventListener("abort", abort); }
}

export type FaurieSessionResult = {
  authenticated: boolean;
  stage: "portal" | "login" | "menu" | "catalogue" | "search" | "results";
  httpStatus: number | null;
  blocker: string | null;
  antiRobot: boolean;
  steps: FaurieStep[];
  resultsHtml: string | null;
  structure?: Record<string, ReturnType<typeof faurieStructure>>;
  tyreResults?: { season: string; html: string }[];
};

/** Une tentative : connexion → menu → catalogue → (recherche exacte si référence). */
export async function faurieLoginAndSearch(
  username: string, password: string, reference: string | null, signal: AbortSignal, withStructure = false,
  tyre: FaurieTyreQuery | null = null,
): Promise<FaurieSessionResult> {
  const jar: Jar = new Map();
  const steps: FaurieStep[] = [];
  const structure: Record<string, ReturnType<typeof faurieStructure>> = {};
  let stage: FaurieSessionResult["stage"] = "portal";
  let last: number | null = null;
  const done = (blocker: string | null, authenticated: boolean, resultsHtml: string | null = null, antiRobot = false): FaurieSessionResult =>
    ({ authenticated, stage, httpStatus: last, blocker, antiRobot, steps, resultsHtml, ...(withStructure ? { structure } : {}) });
  const step = async (name: string, path: string, body: Fields) => {
    const r = await post(jar, path, body, signal);
    last = r.status;
    if (withStructure) structure[name] = faurieStructure(r.html);
    steps.push({ step: name, status: r.status, note: `HTML ${r.html.length} car.` });
    return r;
  };
  const bad = (r: { status: number; html: string }) =>
    r.status !== 200 ? `Réponse HTTP ${r.status} du portail.` : faurieAntiRobot(r.html) ? "Contrôle anti-robot présenté par le portail : essai arrêté." : null;

  const entry = await step("Portail public", FAURIE_ENTRY, {});
  if (bad(entry)) return done(bad(entry), false, null, faurieAntiRobot(entry.html));
  const open = faurieAction(entry.html, P.login);
  if (!open) return done("Action de connexion introuvable sur la page publique.", false);

  stage = "login";
  const form = await step("Formulaire de connexion", P.login, open);
  if (bad(form)) return done(bad(form), false, null, faurieAntiRobot(form.html));
  const loginFields = faurieAction(form.html, P.login);
  if (!loginFields || !("login" in faurieFields(form.html).byName)) return done("Formulaire de connexion non reconnu.", false);
  const auth = await step("Connexion Castels", P.login, { ...loginFields, login: username, password });
  if (bad(auth)) return done(bad(auth), false, null, faurieAntiRobot(auth.html));
  const err = loginError(auth.html);
  const menuFields = faurieAction(auth.html, P.menu);
  if (!menuFields) return done(err ? `Connexion refusée par le portail : « ${err} ».` : "Connexion non confirmée : aucune suite vers le menu.", false);

  stage = "menu";
  const menu = await step("Menu", P.menu, menuFields);
  if (bad(menu)) return done(bad(menu), false, null, faurieAntiRobot(menu.html));
  if (!faurieLoggedIn(menu.html)) return done("Menu reçu sans action de déconnexion : session non prouvée.", false);
  const catFields = faurieAction(menu.html, P.catalogue);
  if (!catFields) return done("Session ouverte, mais action Catalogue introuvable dans le menu.", false);

  stage = "catalogue";
  const cat = await step("Catalogue", P.catalogue, catFields);
  if (bad(cat)) return done(bad(cat), false, null, faurieAntiRobot(cat.html));
  if (tyre) {
    const tyreOpen = faurieAction(cat.html, P.tyre);
    if (!tyreOpen) return done("Catalogue reçu, mais recherche pneus introuvable.", true);
    stage = "search";
    const tf = await step("Recherche pneus", P.tyre, tyreOpen);
    if (bad(tf)) return done(bad(tf), true, null, faurieAntiRobot(tf.html));
    const fields = faurieTyreFields(tf.html, tyre);
    if (!fields) return done("Formulaire de recherche pneus non reconnu.", true);
    stage = "results";
    const tyreResults: { season: string; html: string }[] = [];
    for (const season of tyre.seasons) {
      if (season && !faurieSelectOptions(tf.html, "saisonPneu").includes(season)) return done(`Saison « ${season} » absente du formulaire Faurie.`, true);
      const res = await step(season ? `Résultats pneus ${season}` : "Résultats pneus", P.results, { ...fields, saisonPneu: season });
      if (bad(res)) return { ...done(bad(res), true, null, faurieAntiRobot(res.html)), tyreResults };
      tyreResults.push({ season, html: res.html });
    }
    return { ...done(null, true), tyreResults };
  }
  const searchFields = faurieAction(cat.html, P.search);
  if (!searchFields) return done("Catalogue reçu, mais action de recherche par référence introuvable.", false);

  stage = "search";
  const form2 = await step("Recherche par référence", P.search, searchFields);
  if (bad(form2)) return done(bad(form2), false, null, faurieAntiRobot(form2.html));
  const resFields = faurieAction(form2.html, P.results);
  if (!resFields) return done("Formulaire de recherche reçu, mais action de résultats introuvable.", false);
  if (!reference) return done(null, true);

  stage = "results";
  const res = await step("Résultats", P.results, { ...resFields, reference });
  if (bad(res)) return done(bad(res), true, null, faurieAntiRobot(res.html));
  return done(null, true, res.html);
}

export type FaurieTyreQuery = { width: string; height: string; diameter: string; seasons: string[] };

export function faurieSelectOptions(html: string, name: string): string[] {
  const i = html.search(new RegExp(`<select\\b[^>]*name="${name}"`, "i"));
  if (i < 0) return [];
  const seg = html.slice(i, html.indexOf("</select>", i));
  return [...seg.matchAll(/<option\b[^>]*value="([^"]*)"/gi)].map((m) => decode(m[1] ?? ""));
}

/** Un seul accès Faurie à la fois et 10 s minimum entre deux connexions (recette et devis). */
let faurieBusy = false;
let faurieLast = 0;
export async function withFaurieSlot<T>(fn: () => Promise<T>): Promise<T | "busy" | "too_soon"> {
  if (faurieBusy) return "busy";
  if (Date.now() - faurieLast < 10_000) return "too_soon";
  faurieBusy = true; faurieLast = Date.now();
  try { return await fn(); } finally { faurieBusy = false; }
}

/** Champs de la recherche pneus observée : action vers resultats.jsp + champs dimension du formulaire. */
export function faurieTyreFields(html: string, q: FaurieTyreQuery): Fields | null {
  const base = faurieAction(html, P.results);
  if (!base || !("largeur" in base) || !("hauteur" in base) || !("diametre" in base)) return null;
  const options = (name: string) => faurieSelectOptions(html, name);
  // Seules les valeurs proposées par le formulaire sont envoyées (aucune dimension devinée).
  for (const [k, v] of [["largeur", q.width], ["hauteur", q.height], ["diametre", q.diameter]] as const)
    if (!options(k).includes(v)) return null;
  const out: Fields = { ...base, largeur: q.width, hauteur: q.height, diametre: q.diameter, charge: "", vitesse: "", saisonPneu: "", referencePneu: "" };
  // Cases à cocher : envoyées seulement si cochées par défaut (comportement navigateur).
  for (const tag of html.match(/<input\b[^>]*type="checkbox"[^>]*>/gi) ?? []) {
    const name = /name="([^"]+)"/i.exec(tag)?.[1];
    if (!name || !(name in out)) continue;
    if (/\schecked\b/i.test(tag.replace(/data-checked-if="[^"]*"/gi, ""))) out[name] = "on"; else delete out[name];
  }
  return out;
}
