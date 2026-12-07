import { globalBrandTier, normalizeBrandKey } from "./tire-brand-reference";
/**
 * Pneumatiques — intégré au Tour Véhicule (aucun module séparé).
 *
 * Le chiffrage passe par le moteur central : prix fournisseur + politique
 * commerciale (marge) + montage. La source tarifaire est un adaptateur
 * interchangeable : catalogue local administrable aujourd'hui, API fournisseur
 * réelle demain. Aucun tarif externe n'est simulé.
 */
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { CommercialSettings, Priority, ServicePackage } from "./pricing-engine";
import type { TireWheelAi } from "./tire-types";
import { safeDistricashProductUrl } from "./districash";

export type TireOffer = Database["public"]["Tables"]["tire_offers"]["Row"];

export type TireTier = "entree" | "milieu" | "haut";
export type TireSeason = "ete" | "quatre_saisons" | "hiver";

export const TIER_LABEL: Record<TireTier, string> = {
  entree: "Entrée de gamme",
  milieu: "Milieu de gamme",
  haut: "Haut de gamme",
};

export const SEASON_LABEL: Record<TireSeason, string> = {
  ete: "Été",
  quatre_saisons: "4 saisons",
  hiver: "Hiver",
};

/** Références V1 par gamme (le catalogue reste administrable). */
export const REFERENCE_BRANDS: Record<TireTier, string> = {
  entree: "Sailun",
  milieu: "Kleber",
  haut: "Michelin",
};

/* --------------------------- Politique commerciale ------------------------ */

/**
 * Marge appliquée = MAX(base HT × pourcentage ; marge minimale fixe HT).
 * Taux de MARGE (sur la base), pas taux de marque : 100 € HT à 20 % => 120 € HT.
 */
export function applyMargin(
  purchaseHt: number,
  settings: Pick<CommercialSettings, "margin_pct" | "min_margin_ht"> | null,
): { sellHt: number; marginHt: number; pct: number; min: number } {
  const pct = Number(settings?.margin_pct ?? 0);
  const min = Number(settings?.min_margin_ht ?? 0);
  const marginHt = Math.max(purchaseHt * (pct / 100), min);
  return {
    sellHt: Math.round((purchaseHt + marginHt) * 100) / 100,
    marginHt: Math.round(marginHt * 100) / 100,
    pct,
    min,
  };
}

/* ------------------------- Adaptateur fournisseur ------------------------- */

export type TireSupplier = {
  key: string;
  label: string;
  configured: boolean;
  /** Retourne les offres disponibles pour une dimension donnée. */
  listOffers: (size: string | null) => Promise<TireOffer[]>;
};

/** Catalogue local administrable (Paramétrage → Chiffrage & pneumatiques). */
export const localCatalogSupplier: TireSupplier = {
  key: "catalogue_local",
  label: "Catalogue local administrable",
  configured: true,
  async listOffers(size) {
    let q = supabase.from("tire_offers").select("*").eq("active", true);
    if (size) q = q.or(`size.eq.${size},size.is.null`);
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []) as TireOffer[];
  },
};

/** Fournisseur externe non encore raccordé : état « non configuré », jamais simulé. */
export function externalSupplier(key: string, label: string): TireSupplier {
  return {
    key,
    label,
    configured: false,
    async listOffers() {
      throw new Error(`${label} : source tarifaire non configurée.`);
    },
  };
}

export const TIRE_SUPPLIERS: TireSupplier[] = [
  localCatalogSupplier,
  externalSupplier("centralepneus", "CentralePneus (accès technique à confirmer)"),
  externalSupplier("api_fournisseur", "API fournisseur (à raccorder)"),
];

export function supplierByKey(key: string | null | undefined): TireSupplier {
  return TIRE_SUPPLIERS.find((s) => s.key === key) ?? localCatalogSupplier;
}

/** Fournisseurs sélectionnables pour les devis pneus (défaut par site, modifiable au devis). */
export type QuoteTireSupplierKey = "centralepneus" | "catalogue_local" | "districash";
export const QUOTE_TIRE_SUPPLIERS: { key: QuoteTireSupplierKey; label: string; shortLabel: string; available: boolean }[] = [
  { key: "centralepneus", label: "CentralePneus (prix publics) + catalogue local", shortLabel: "CentralePneus", available: true },
  { key: "catalogue_local", label: "Catalogue local uniquement", shortLabel: "Catalogue local", available: true },
  { key: "districash", label: "Districash (prix d'achat portail, compte du site)", shortLabel: "Districash", available: true },
];
export function quoteSupplierKey(v: string | null | undefined): QuoteTireSupplierKey {
  return QUOTE_TIRE_SUPPLIERS.some((s) => s.key === v) ? (v as QuoteTireSupplierKey) : "centralepneus";
}

/* ------------------------------ Analyse usure ----------------------------- */

export type TireCondition = "bon" | "a_surveiller" | "a_remplacer_prochainement" | "urgent";

export const CONDITION_LABEL: Record<TireCondition, string> = {
  bon: "Bon état",
  a_surveiller: "À surveiller",
  a_remplacer_prochainement: "À remplacer prochainement",
  urgent: "Urgent",
};

export type WearPattern =
  | "reguliere"
  | "importante"
  | "proche_temoin"
  | "au_temoin"
  | "lisse"
  | "interieure"
  | "exterieure"
  | "centrale"
  | "irreguliere";

export const WEAR_LABEL: Record<WearPattern, string> = {
  reguliere: "Usure régulière",
  importante: "Usure importante",
  proche_temoin: "Usure proche du témoin",
  au_temoin: "Usure au témoin",
  lisse: "Pneu lisse",
  interieure: "Usure intérieure",
  exterieure: "Usure extérieure",
  centrale: "Usure centrale",
  irreguliere: "Usure irrégulière",
};

export type TireAnalysis = {
  condition: TireCondition;
  patterns: WearPattern[];
  /** Profondeur en mm uniquement si une réglette était visible sur la photo. */
  depthMm: number | null;
  rulerVisible: boolean;
  confidence: "elevee" | "moyenne" | "faible";
  recommendations: string[];
  usable: boolean;
};

const IRREGULAR: WearPattern[] = ["interieure", "exterieure", "irreguliere"];

/** Recommandations dérivées : jamais de kilométrage restant, jamais de diagnostic péremptoire. */
export function tireRecommendations(a: Pick<TireAnalysis, "patterns" | "condition">): string[] {
  const out: string[] = [];
  if (a.patterns.some((p) => IRREGULAR.includes(p))) {
    out.push("Usure irrégulière détectée — contrôle géométrie conseillé");
  }
  if (a.condition === "urgent" || a.condition === "a_remplacer_prochainement") {
    out.push("Remplacement des pneus à proposer au client");
  }
  return out;
}

export function conditionPriority(c: TireCondition): Priority {
  if (c === "urgent") return "urgent";
  if (c === "a_remplacer_prochainement") return "a_remplacer";
  if (c === "a_surveiller") return "a_surveiller";
  return "a_prevoir";
}

/** Âge du pneu d'après le DOT (semaine + année), utilisé comme alerte. */
export function tireAgeFromDot(dot: string | null | undefined): { years: number; alert: boolean } | null {
  const m = /(\d{2})(\d{2})\s*$/.exec((dot ?? "").trim());
  if (!m) return null;
  const week = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (week < 1 || week > 53 || year > new Date().getFullYear()) return null;
  const years = Math.max(0, new Date().getFullYear() - year);
  return { years, alert: years >= 6 };
}

/* --------------------------- Dimension homologuée ------------------------- */

export type TireSizeCheck = {
  status: "conforme" | "a_verifier" | "inconnue";
  message: string;
};

export function normalizeTireSize(v: string | null | undefined): string {
  return (v ?? "").toUpperCase().replace(/\s+/g, "").replace(/[^0-9A-Z/]/g, "");
}

/**
 * Lecture déterministe d'une référence pneumatique saisie ou lue au flanc
 * (« 195/55 R16 87H », « 195/55R16 87 H XL »). Aucun appel IA : simple analyse
 * de la chaîne. Renvoie ce qui est réellement reconnu, jamais une déduction.
 */
export type TireReference = {
  size: string | null;
  width: number | null;
  height: number | null;
  rim: number | null;
  load: string | null;
  speed: string | null;
  marks: string[];
  complete: boolean;
  display: string;
};

const TIRE_MARKS = ["3PMSF", "M+S", "MS", "XL", "RUNFLAT", "ROF", "RFT", "SSR", "DEMO"];

export function parseTireReference(input: string | null | undefined): TireReference {
  const raw = (input ?? "").toUpperCase().replace(/\u00A0/g, " ").trim();
  const empty: TireReference = {
    size: null,
    width: null,
    height: null,
    rim: null,
    load: null,
    speed: null,
    marks: [],
    complete: false,
    display: "",
  };
  if (!raw) return empty;

  const marks = TIRE_MARKS.filter((m) => raw.includes(m));
  const m = /(\d{3})\s*\/\s*(\d{2})\s*[ZR]?\s*R?\s*(\d{2})/.exec(raw);
  if (!m) return { ...empty, marks };
  const width = Number(m[1]);
  const height = Number(m[2]);
  const rim = Number(m[3]);
  const rest = raw.slice(m.index + m[0].length);
  const idx = /(\d{2,3})\s*([A-Z])\b/.exec(rest);
  const load = idx ? (idx[1] as string) : null;
  const speed = idx ? (idx[2] as string) : null;
  const size = `${width}/${height}R${rim}`;
  return {
    size,
    width,
    height,
    rim,
    load,
    speed,
    marks,
    complete: Boolean(load && speed),
    display: `${width}/${height} R${rim}${load && speed ? ` ${load}${speed}` : ""}`,
  };
}


/**
 * On ne suppose jamais que la monte en place est correcte : la dimension lue au
 * flanc est comparée à la dimension homologuée (WinMotor/Xelio, base technique
 * ou photo de l'étiquette constructeur).
 */
export function checkTireSize(mounted: string | null, homologated: string | null): TireSizeCheck {
  const m = normalizeTireSize(mounted);
  const h = normalizeTireSize(homologated);
  if (!m || !h) {
    return {
      status: "inconnue",
      message: "Dimension homologuée inconnue — photographiez l'étiquette pneumatiques / pressions.",
    };
  }
  if (m === h) return { status: "conforme", message: "Dimension conforme à l'homologation." };
  return {
    status: "a_verifier",
    message: "Dimension montée à vérifier avant chiffrage",
  };
}

/** Nombre de pneus selon le constat (avant = 2, arrière = 2, quatre = 4). */
export function tireQuantity(scope: "avant" | "arriere" | "quatre" | "unite"): number {
  if (scope === "quatre") return 4;
  if (scope === "unite") return 1;
  return 2;
}

/* ========================================================================== */
/*  MODULE PNEUMATIQUES — grille d'usure, sévérité, marques et 7 propositions  */
/* ========================================================================== */

export type BrandTierRow = Database["public"]["Tables"]["tire_brand_tiers"]["Row"];
export type TireQuoteOffer = Database["public"]["Tables"]["tire_quote_offers"]["Row"];

/* ------------------------------ Grille d'usure ---------------------------- */

export type WearGrid = { good: number; soon: number; legal: number };

/** Seuils administrables (Paramétrage → Chiffrage & pneumatiques). */
export function wearGrid(s: CommercialSettings | null): WearGrid {
  return {
    good: Number(s?.tire_depth_good_mm ?? 4),
    soon: Number(s?.tire_depth_soon_mm ?? 3),
    legal: Number(s?.tire_depth_legal_mm ?? 1.6),
  };
}

export type TireGrade = "correct" | "a_prevoir" | "rapide" | "imperatif";

export const GRADE_LABEL: Record<TireGrade, string> = {
  correct: "Pneumatique correct",
  a_prevoir: "Remplacement à prévoir",
  rapide: "Remplacement à prévoir rapidement / urgent",
  imperatif: "Remplacement impératif",
};

const GRADE_ORDER: TireGrade[] = ["correct", "a_prevoir", "rapide", "imperatif"];

export function worstGrade(a: TireGrade, b: TireGrade): TireGrade {
  return GRADE_ORDER.indexOf(a) >= GRADE_ORDER.indexOf(b) ? a : b;
}

/**
 * Grille objective : > good = correct ; [soon ; good] = remplacement à prévoir ;
 * ] legal ; soon [ = rapidement / urgent ; <= legal = impératif.
 * À 4 mm exactement : « Remplacement à prévoir ».
 */
export function gradeFromDepth(depthMm: number | null | undefined, grid: WearGrid): TireGrade | null {
  if (depthMm == null || !Number.isFinite(depthMm)) return null;
  if (depthMm <= grid.legal) return "imperatif";
  if (depthMm < grid.soon) return "rapide";
  if (depthMm <= grid.good) return "a_prevoir";
  return "correct";
}

export type SeverityLevel = "permissif" | "standard" | "severe";

export const SEVERITY_LABEL: Record<SeverityLevel, string> = {
  permissif: "Permissif",
  standard: "Standard",
  severe: "Sévère",
};

export function severityOf(s: CommercialSettings | null): SeverityLevel {
  const v = (s?.ai_severity_level ?? "standard") as SeverityLevel;
  return v === "permissif" || v === "severe" ? v : "standard";
}

function step(grade: TireGrade, by: number): TireGrade {
  const i = Math.min(GRADE_ORDER.length - 1, Math.max(0, GRADE_ORDER.indexOf(grade) + by));
  return GRADE_ORDER[i]!;
}

export type TireJudgement = {
  grade: TireGrade;
  /** Niveau strictement issu de la grille objective (jamais adouci). */
  objectiveGrade: TireGrade | null;
  reasons: string[];
  /** Vrai quand la profondeur n'a pas pu être établie. */
  depthUnknown: boolean;
};

/**
 * Jugement final d'une roue : la grille objective et les dangers manifestes
 * priment toujours ; le niveau de sévérité global ne module que les
 * appréciations subjectives (craquelures, vieillissement, usure irrégulière).
 */
export function judgeTire(ai: Partial<TireWheelAi>, grid: WearGrid, severity: SeverityLevel): TireJudgement {
  const objective = gradeFromDepth(ai.depth_mm ?? null, grid);
  const reasons: string[] = [];
  let grade: TireGrade = objective ?? "correct";

  // Dangers manifestes : jamais atténués par le réglage de sévérité.
  if (ai.bulges) {
    grade = "imperatif";
    reasons.push("Hernie constatée sur le flanc");
  }
  if (ai.cuts) {
    grade = worstGrade(grade, "imperatif");
    reasons.push("Coupure constatée");
  }
  if (ai.sidewall_damage) {
    grade = worstGrade(grade, "rapide");
    reasons.push("Flanc endommagé");
  }
  if (ai.foreign_objects) {
    grade = worstGrade(grade, "rapide");
    reasons.push("Corps étranger visible dans la bande de roulement");
  }

  // Appréciations subjectives : modulées par le niveau de sévérité global.
  const subjective: string[] = [];
  if (ai.cracks) subjective.push("Craquelures relevées");
  if (ai.wear === "irreguliere") subjective.push("Usure irrégulière relevée — contrôle géométrie conseillé");
  if (subjective.length) {
    reasons.push(...subjective);
    if (severity === "severe") grade = worstGrade(grade, step(grade, 1));
    else if (severity === "standard") grade = worstGrade(grade, "a_prevoir");
  }

  return { grade, objectiveGrade: objective, reasons, depthUnknown: ai.depth_mm == null };
}

export function gradeToPriority(grade: TireGrade): Priority {
  if (grade === "imperatif") return "urgent";
  if (grade === "rapide") return "urgent";
  if (grade === "a_prevoir") return "a_remplacer";
  return "a_prevoir";
}

/** Le chiffrage est préparé dès qu'un remplacement est annoncé. */
export function needsQuote(grade: TireGrade): boolean {
  return grade !== "correct";
}

/* --------------------------- Marques par gamme ---------------------------- */

export async function fetchBrandTiers(): Promise<BrandTierRow[]> {
  const { data, error } = await supabase
    .from("tire_brand_tiers")
    .select("*")
    .order("tier")
    .order("sort_order");
  if (error) throw error;
  return applyBrandReference((data ?? []) as BrandTierRow[]);
}

/**
 * Paramétrage garage aligné sur le référentiel mondial : une marque référencée
 * prend sa gamme globale (le garage garde seulement l'activation et l'ordre de
 * préférence) ; une marque déplacée perd son statut « par défaut ». Les marques
 * absentes ou divergentes gardent provisoirement la gamme saisie (à vérifier).
 */
export function applyBrandReference(rows: BrandTierRow[]): BrandTierRow[] {
  return rows.map((r) => {
    const g = globalBrandTier(r.brand);
    return g && g !== r.tier ? { ...r, tier: g, is_default: false } : r;
  });
}

/** Lignes du paramétrage contredites par le référentiel (diagnostic de transition). */
export function brandReferenceConflicts(rows: BrandTierRow[]): { brand: string; configured: string; global: TireTier }[] {
  return rows.flatMap((r) => {
    const g = globalBrandTier(r.brand);
    return g && g !== r.tier ? [{ brand: r.brand, configured: r.tier, global: g }] : [];
  });
}

export function defaultBrandOf(rows: BrandTierRow[], tier: TireTier): string | null {
  const active = rows.filter((r) => r.tier === tier && r.active);
  return (active.find((r) => r.is_default) ?? active[0])?.brand ?? null;
}

/* ---------------------------- Forfait de montage -------------------------- */

/**
 * Montage : uniquement les forfaits déjà référencés (Renault/Dacia).
 * Aucun prix n'est recréé, aucun équilibrage/valve/recyclage n'est ajouté deux fois.
 */
export function mountPackageFor(
  packages: ServicePackage[],
  quantity: number,
): { label: string; unitTtc: number; totalTtc: number } | null {
  const pool = packages.filter(
    (p) => p.active !== false && /pneu/i.test(`${p.operation_code} ${p.label}`) && p.price_ttc != null,
  );
  if (!pool.length) return null;
  const exact = pool.find((p) => new RegExp(`(^|[^0-9])${quantity}([^0-9]|$)`).test(p.label));
  const chosen = exact ?? pool[0]!;
  const unitTtc = exact ? Number(chosen.price_ttc) / quantity : Number(chosen.price_ttc);
  return {
    label: chosen.label,
    unitTtc: Math.round(unitTtc * 100) / 100,
    totalTtc: Math.round(unitTtc * quantity * 100) / 100,
  };
}

/* ------------------------------ Compatibilité ----------------------------- */

/** Classement des indices de vitesse usuels, du plus faible au plus élevé. */
export const SPEED_ORDER = "LMNPQRSTUHVWY";

/** Indice de charge exploitable : un indice multiple (91/89) donne le principal. */
export function loadIndexValue(v: string | null | undefined): number | null {
  const m = /(\d{2,3})/.exec(String(v ?? ""));
  return m ? Number(m[1]) : null;
}

/** Rang d'un indice de vitesse (null si inconnu / non classé). */
export function speedRank(v: string | null | undefined): number | null {
  const c = String(v ?? "").toUpperCase().trim().slice(0, 1);
  const i = c ? SPEED_ORDER.indexOf(c) : -1;
  return i < 0 ? null : i;
}

/**
 * Conformité réelle d'un produit à la demande.
 * — charge : jamais inférieure à la demande (aucune dérogation) ;
 * — vitesse été : jamais inférieure ;
 * — vitesse 4 saisons : un seul cran en dessous toléré si le pneu est 3PMSF
 *   (règle maison).
 * Charge et vitesse sont des MINIMA : un indice supérieur est toujours accepté.
 * Un indice non publié n'est pas une non-conformité : il reste « à confirmer ».
 */
export function offerMeetsRequirement(args: {
  offerLoad: string | null;
  offerSpeed: string | null;
  season: TireSeason | null;
  is3pmsf?: boolean;
  requiredLoad: string | null;
  requiredSpeed: string | null;
}): boolean {
  const rl = loadIndexValue(args.requiredLoad);
  if (rl != null) {
    const ol = loadIndexValue(args.offerLoad);
    if (ol != null && ol < rl) return false;
  }
  const rs = speedRank(args.requiredSpeed);
  if (rs != null) {
    const os = speedRank(args.offerSpeed);
    if (os != null && os < rs) {
      const tolerated =
        args.season === "quatre_saisons" && args.is3pmsf === true && os === rs - 1;
      if (!tolerated) return false;
    }
  }
  return true;
}

/** Marquage 3PMSF porté par une offre consultée (absent du catalogue local). */
export function offerIs3pmsf(offer: TireOffer): boolean {
  return (offer as unknown as { is3pmsf?: boolean }).is3pmsf === true;
}

export type Compatibility = "compatible" | "a_confirmer";


export function checkCompatibility(args: {
  offerSize: string | null;
  offerLoad: string | null;
  offerSpeed: string | null;
  requiredSize: string | null;
  requiredLoad: string | null;
  requiredSpeed: string | null;
}): { status: Compatibility; message: string } {
  const o = normalizeTireSize(args.offerSize);
  const r = normalizeTireSize(args.requiredSize);
  if (!o || !r || o !== r) return { status: "a_confirmer", message: "Compatibilité à confirmer" };

  const ol = Number(args.offerLoad);
  const rl = Number(args.requiredLoad);
  if (Number.isFinite(rl)) {
    if (!Number.isFinite(ol) || ol < rl) return { status: "a_confirmer", message: "Compatibilité à confirmer" };
  }

  const os = (args.offerSpeed ?? "").toUpperCase().slice(0, 1);
  const rs = (args.requiredSpeed ?? "").toUpperCase().slice(0, 1);
  if (rs) {
    if (!os || SPEED_ORDER.indexOf(os) < SPEED_ORDER.indexOf(rs)) {
      return { status: "a_confirmer", message: "Compatibilité à confirmer" };
    }
  }
  return { status: "compatible", message: "Compatible" };
}

/* ---------------------------- Sept propositions --------------------------- */

export type SevenOffer = {
  slot: string;
  kind: "identique" | "gamme";
  title: string;
  tier: TireTier | null;
  season: TireSeason | null;
  available: boolean;
  unavailableReason: string;
  brand: string | null;
  model: string | null;
  size: string | null;
  loadIndex: string | null;
  speedIndex: string | null;
  quantity: number;
  unitSourceHt: number | null;
  /** Prix public TTC affiché par la source (audit), si la source est publique. */
  unitPublicTtc?: number | null;
  /**
   * Tarif de référence unitaire HT d'UN pneu, hors montage, lu chez le fournisseur avec l'offre (jamais recalculé
   * ensuite) : sert uniquement à afficher la remise sur les documents client. Absent = aucune remise affichée.
   */
  referenceUnitHt?: number | null;
  /** Origine du tarif de référence, imprimée sur le document client. */
  referenceSource?: string | null;
  /** EAN de l'article quand il a été lu (ligne fournisseur ou fiche exacte) : trace du rattachement de référence. */
  ean?: string | null;
  /** Raison interne de l'absence de tarif de référence (jamais imprimée telle quelle au client). */
  referenceNote?: string | null;
  marginHt: number | null;
  unitSellHt: number | null;
  tiresHt: number | null;
  tiresTtc: number | null;
  mountLabel: string | null;
  mountTtc: number | null;
  totalHt: number | null;
  totalVat: number | null;
  totalTtc: number | null;
  availability: string | null;
  compatibility: Compatibility;
  compatibilityMessage: string;
  supplier: string | null;
  supplierRef: string | null;
  consultedAt: string | null;
  offerId: string | null;
  /** Fiche produit fournisseur exacte — INTERNE uniquement, jamais dans un document client. */
  productUrl?: string | null;
};

const VAT = 0.2;

/**
 * Base HT d'une offre : les catalogues publics (ex. prix public TTC d'un
 * distributeur en ligne) sont ramenés au HT avant application de la marge
 * paramétrée. Aucun prix n'est inventé.
 */
export function sourceHtOf(offer: Pick<TireOffer, "purchase_price_ht" | "price_kind">): number {
  const raw = Number(offer.purchase_price_ht);
  if (!Number.isFinite(raw)) return 0;
  return offer.price_kind === "public_ttc" ? Math.round((raw / 1.2) * 100) / 100 : raw;
}

/**
 * Montage pneumatique — règle unique et traçable : prix HT par pneu issu du
 * paramétrage global (« Prix montage par pneu HT »), multiplié par la quantité.
 * Il couvre montage + équilibrage + valve : aucune autre prestation n'est
 * ajoutée automatiquement au prix pneus.
 */
export const MOUNT_LABEL = "Montage, équilibrage, valve";

export function mountPriceFor(
  settings: Pick<CommercialSettings, "tire_mount_price_ht"> | null,
  quantity: number,
): { label: string; unitHt: number; unitTtc: number; totalHt: number; totalTtc: number } | null {
  const unitHt = Number(settings?.tire_mount_price_ht);
  if (!Number.isFinite(unitHt) || unitHt <= 0) return null;
  const totalHt = Math.round(unitHt * quantity * 100) / 100;
  return {
    label: MOUNT_LABEL,
    unitHt: Math.round(unitHt * 100) / 100,
    unitTtc: Math.round(unitHt * (1 + VAT) * 100) / 100,
    totalHt,
    totalTtc: Math.round(totalHt * (1 + VAT) * 100) / 100,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Calcul UNIQUE d'une ligne pneus (écran, levier de marge, historique, PDF) :
 *   prix de vente unitaire HT = base HT + marge HT
 *   pneus HT  = prix de vente unitaire HT × quantité
 *   pneus TTC = pneus HT × 1,20
 *   total TTC = pneus TTC + montage TTC (montage déjà multiplié par la quantité)
 *   total HT / TVA déduits du total TTC.
 * La marge est un TAUX DE MARGE sur la base HT (pas un taux de marque) :
 * voir applyMargin.
 */
export function priceTireLine(args: {
  unitSourceHt: number;
  marginHt: number;
  quantity: number;
  mountTtc: number | null;
}): {
  unitSellHt: number;
  tiresHt: number;
  tiresTtc: number;
  mountTtc: number | null;
  totalHt: number;
  totalVat: number;
  totalTtc: number;
} {
  const unitSellHt = round2(args.unitSourceHt + args.marginHt);
  const tiresHt = round2(unitSellHt * args.quantity);
  const tiresTtc = round2(tiresHt * (1 + VAT));
  const mountTtc = args.mountTtc;
  const totalTtc = mountTtc == null ? tiresTtc : round2(tiresTtc + mountTtc);
  const totalHt = round2(totalTtc / (1 + VAT));
  return { unitSellHt, tiresHt, tiresTtc, mountTtc, totalHt, totalVat: round2(totalTtc - totalHt), totalTtc };
}

/**
 * Tarif de référence porté par l'offre consultée : uniquement une valeur lue chez le fournisseur sur la même
 * ligne (reference_price_ht). Le prix public CentralePneus est un prix d'achat, jamais un tarif de référence ;
 * sa référence éventuelle est rattachée par EAN exact (tire-reference.ts). Rien pour le catalogue local.
 */
function referenceOf(offer: TireOffer): { referenceUnitHt: number | null; referenceSource: string | null; ean?: string } {
  const extra = offer as { reference_price_ht?: unknown; reference_source?: unknown; ean?: unknown };
  const ref = typeof extra.reference_price_ht === "number" ? extra.reference_price_ht : NaN;
  const label = typeof extra.reference_source === "string" ? extra.reference_source.trim() : "";
  const ean = typeof extra.ean === "string" && /^\d{13}$/.test(extra.ean) ? { ean: extra.ean } : {};
  if (Number.isFinite(ref) && ref > 0 && label) return { referenceUnitHt: round2(ref), referenceSource: label, ...ean };
  return { referenceUnitHt: null, referenceSource: null, ...ean };
}

function priceOffer(
  offer: TireOffer,
  quantity: number,
  settings: CommercialSettings | null,
  required: { size: string | null; load: string | null; speed: string | null },
) {
  const sourceHt = sourceHtOf(offer);
  const { marginHt } = applyMargin(sourceHt, settings);
  const mount = mountPriceFor(settings, quantity);
  const { unitSellHt: sellHt, tiresHt, tiresTtc, mountTtc, totalHt, totalVat, totalTtc } = priceTireLine({
    unitSourceHt: sourceHt,
    marginHt,
    quantity,
    mountTtc: mount?.totalTtc ?? null,
  });
  const compat = checkCompatibility({
    offerSize: offer.size,
    offerLoad: offer.load_index,
    offerSpeed: offer.speed_index,
    requiredSize: required.size,
    requiredLoad: required.load,
    requiredSpeed: required.speed,
  });
  return {
    brand: offer.brand,
    model: offer.model,
    size: offer.size,
    loadIndex: offer.load_index,
    speedIndex: offer.speed_index,
    unitSourceHt: sourceHt,
    unitPublicTtc: offer.price_kind === "public_ttc" ? Number(offer.purchase_price_ht) : null,
    ...referenceOf(offer),
    marginHt,
    unitSellHt: sellHt,
    tiresHt,
    tiresTtc,
    mountLabel: mount?.label ?? null,
    mountTtc,
    totalHt,
    totalVat,
    totalTtc,
    availability: offer.availability,
    compatibility: compat.status,
    compatibilityMessage: compat.message,
    supplier: offer.supplier_key ?? offer.source,
    supplierRef: offer.supplier_ref,
    consultedAt: offer.price_date,
    offerId: offer.id,
    productUrl: (offer as { product_url?: string | null }).product_url ?? null,
  };
}

const SUPPLIER_HOSTS: Record<string, { label: string; host: string }> = {
  centralepneus: { label: "CentralePneus", host: "www.centralepneus.fr" },
};

/**
 * Lien interne « Commander chez le fournisseur » : uniquement la fiche produit
 * réellement lue lors de la consultation (même fournisseur, même identifiant
 * produit). Jamais de lien de recherche ni d'URL reconstruite : sinon null.
 */
export function supplierProductLink(
  offer: Pick<SevenOffer, "available" | "supplier" | "supplierRef" | "productUrl">,
): { label: string; url: string } | null {
  if (!offer.available || !offer.productUrl || !offer.supplier) return null;
  const sup = SUPPLIER_HOSTS[offer.supplier];
  if (!sup) return null;
  let u: URL;
  try {
    u = new URL(offer.productUrl);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.host !== sup.host) return null;
  const id = (offer.supplierRef ?? "").replace(/^tyre/i, "");
  if (!id || !u.pathname.endsWith(`-${id}`)) return null;
  return { label: sup.label, url: u.toString() };
}

/** Accueil du portail Districash (connexion puis recherche manuelle). */
export const DISTRICASH_PORTAL_URL = "https://districashv2.inoshop.net/";

/**
 * Lien interne Districash : l'URL directe de la fiche produit est lue dans le
 * HTML catalogue (src/lib/districash.ts) ; à défaut on ouvre l'accueil du
 * portail (aucun identifiant, cookie ni jeton). La référence n'est renvoyée ici
 * que comme donnée interne de traçabilité : l'interface ne l'affiche pas.
 */
export function districashPortalLink(
  offer: Pick<SevenOffer, "available" | "supplier" | "supplierRef"> & { productUrl?: string | null },
): { label: string; url: string; reference: string | null; direct: boolean } | null {
  if (!offer.available || offer.supplier !== "districash") return null;
  const ref = (offer.supplierRef ?? "").trim();
  const direct = safeDistricashProductUrl(offer.productUrl ?? null);
  if (direct) return { label: "Voir chez Districash", url: direct, reference: ref || null, direct: true };
  return { label: "Ouvrir Districash", url: DISTRICASH_PORTAL_URL, reference: ref || null, direct: false };
}

/* ------------------------------ Levier de marge --------------------------- */

/** Bornes du levier commercial : −50 % à +100 % de la marge STANDARD. */
export const MARGIN_ADJ_MIN = -50;
export const MARGIN_ADJ_MAX = 100;
export const MARGIN_ADJ_STEP = 10;

export function marginAdjustmentLabel(pct: number): string {
  if (!pct) return "Marge standard";
  return `Marge ${pct > 0 ? "+" : "−"}${Math.abs(Math.round(pct))} %`;
}

export function clampMarginAdjustment(pct: number): number {
  if (!Number.isFinite(pct)) return 0;
  return Math.min(MARGIN_ADJ_MAX, Math.max(MARGIN_ADJ_MIN, Math.round(pct)));
}

/**
 * Applique le levier commercial à une offre chiffrée avec la marge STANDARD.
 * On repart toujours du prix source + marge standard (jamais d'un prix déjà
 * ajusté) : aucun effet cumulatif. Le montage n'est jamais modifié.
 */
export function adjustOfferMargin(offer: SevenOffer, adjustmentPct: number): SevenOffer {
  const pct = clampMarginAdjustment(adjustmentPct);
  if (!offer.available || offer.unitSourceHt == null || offer.marginHt == null) return offer;
  if (pct === 0) return offer;
  const factor = 1 + pct / 100;
  const marginHt = round2(offer.marginHt * factor);
  const line = priceTireLine({
    unitSourceHt: offer.unitSourceHt,
    marginHt,
    quantity: offer.quantity,
    mountTtc: offer.mountTtc,
  });
  return { ...offer, marginHt, ...line };
}

/** Applique le levier à une liste d'offres standard. */
export function adjustOffersMargin(offers: SevenOffer[], adjustmentPct: number): SevenOffer[] {
  return offers.map((o) => adjustOfferMargin(o, adjustmentPct));
}

/**
 * Marques à consulter chez le fournisseur pour chiffrer les 7 cases : toutes les
 * marques actives des trois gammes, entrelacées par rang de préférence (les
 * marques par défaut d'abord, puis les premiers replis de chaque gamme).
 */
export function quoteBrandsOf(rows: BrandTierRow[], extra: (string | null | undefined)[] = []): string[] {
  const lists = (["entree", "milieu", "haut"] as TireTier[]).map((t) => brandsOfTier(rows, t));
  const out: string[] = [];
  const push = (b: string | null | undefined) => {
    const v = (b ?? "").trim();
    if (v && !out.some((x) => x.toLowerCase() === v.toLowerCase())) out.push(v);
  };
  extra.forEach(push);
  const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i += 1) for (const l of lists) push(l[i]);
  return out.slice(0, 24);
}

/** Marques d'une gamme d'après le paramétrage : marque par défaut en premier. */
export function brandsOfTier(rows: BrandTierRow[], tier: TireTier): string[] {
  return rows
    .filter((r) => r.tier === tier && r.active)
    .slice()
    .sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.sort_order - b.sort_order)
    .map((r) => r.brand);
}

/**
 * 1 remplacement à l'identique + 6 alternatives (entrée / milieu / haut × été / 4 saisons).
 * Aucune substitution silencieuse : une gamme sans offre reste affichée « indisponible ».
 * Le produit retenu pour une gamme est réellement chiffré : parmi les produits
 * consultés (CentralePneus + catalogue local) dont la marque appartient à la
 * gamme, on prend la marque préférée puis le tarif le plus bas.
 */
export function buildSevenOffers(args: {
  offers: TireOffer[];
  brands: BrandTierRow[];
  /** Conservé pour compatibilité : le montage vient désormais du paramétrage global. */
  packages?: ServicePackage[];
  settings: CommercialSettings | null;
  quantity: number;
  mounted: { brand: string | null; model: string | null; size: string | null; season: TireSeason | null };
  required: { size: string | null; load: string | null; speed: string | null };
}): SevenOffer[] {
  const { offers, brands, settings, quantity, mounted, required } = args;
  const tierOfOfferInPool = poolTierResolver(brands, offers);
  const sizeMatch = (o: TireOffer) =>
    !required.size || !o.size || normalizeTireSize(o.size) === normalizeTireSize(required.size);
  const cheapest = (list: TireOffer[]) =>
    list.slice().sort((a, b) => sourceHtOf(a) - sourceHtOf(b))[0] ?? null;

  const out: SevenOffer[] = [];

  /* 1. Remplacement à l'identique (même marque/modèle, même saison). */
  // Clé de marque normalisée (« GOOD YEAR » = « Goodyear ») : même règle que le référentiel.
  const b = normalizeBrandKey(mounted.brand);
  const m = (mounted.model ?? "").trim().toLowerCase();
  const sameBrand = b
    ? offers.filter((o) => o.active && sizeMatch(o) && normalizeBrandKey(o.brand) === b)
    : [];
  const identical =
    cheapest(
      sameBrand.filter(
        (o) => (!m || o.model.toLowerCase() === m) && (!mounted.season || o.season === mounted.season),
      ),
    ) ?? cheapest(sameBrand);

  out.push(
    identical
      ? {
          slot: "identique",
          kind: "identique",
          title: "Remplacement à l'identique",
          tier: identical.tier as TireTier,
          season: identical.season as TireSeason,
          available: true,
          unavailableReason: "",
          quantity,
          ...priceOffer(identical, quantity, settings, required),
        }

      : {
          slot: "identique",
          kind: "identique",
          title: "Remplacement à l'identique",
          tier: null,
          season: mounted.season,
          available: false,
          unavailableReason: mounted.brand
            ? `Offre indisponible dans cette marque (${mounted.brand})`
            : "Monte actuelle non identifiée — remplacement à l'identique à confirmer",
          brand: mounted.brand,
          model: mounted.model,
          size: mounted.size ?? required.size,
          loadIndex: required.load,
          speedIndex: required.speed,
          quantity,
          unitSourceHt: null,
          marginHt: null,
          unitSellHt: null,
          tiresHt: null,
          tiresTtc: null,
          mountLabel: null,
          mountTtc: null,
          totalHt: null,
          totalVat: null,
          totalTtc: null,
          availability: null,
          compatibility: "a_confirmer",
          compatibilityMessage: "Compatibilité à confirmer",
          supplier: null,
          supplierRef: null,
          consultedAt: null,
          offerId: null,
        },
  );

  /* 2 à 7. Trois gammes × été et 4 saisons, marques issues du paramétrage global. */
  const used = new Set<string>();
  for (const tier of ["entree", "milieu", "haut"] as TireTier[]) {
    for (const season of ["ete", "quatre_saisons"] as TireSeason[]) {
      // Marques de la gamme dans l'ordre du paramétrage (défaut puis sort_order) :
      // la première marque offrant un produit conforme et chiffrable est retenue.
      const tierBrands = brandsOfTier(brands, tier);
      const brand = tierBrands[0] ?? defaultBrandOf(brands, tier);
      let offer: TireOffer | null = null;
      for (const candidateBrand of tierBrands) {
        const brandKey = normalizeBrandKey(candidateBrand);
        const pool = offers.filter(
          (o) =>
            o.active &&
            sizeMatch(o) &&
            !used.has(String(o.id)) &&
            normalizeBrandKey(o.brand) === brandKey &&
            sourceHtOf(o) > 0 &&
            Number.isFinite(sourceHtOf(o)) &&
            offerMeetsRequirement({
              offerLoad: o.load_index,
              offerSpeed: o.speed_index,
              season,
              is3pmsf: offerIs3pmsf(o),
              requiredLoad: required.load,
              requiredSpeed: required.speed,
            }),
        );
        // Saison identifiée obligatoire : un modèle de saison inconnue n'est jamais
        // placé dans une case « Été » ou « 4 saisons » (pas de saison devinée).
        const candidates = pool.filter((o) => o.season === season);
        offer = cheapest(candidates);
        if (offer) break;
      }
      // Repli : marques préférées absentes => marque équivalente de la même gamme
      // (gamme vérifiée portant sur l'offre), jamais une marque paramétrée ailleurs.
      if (!offer) {
        offer = cheapest(
          offers.filter(
            (o) =>
              o.active &&
              sizeMatch(o) &&
              !used.has(String(o.id)) &&
              tierOfOfferInPool(o) === tier &&
              o.season === season &&
              tierOfBrand(brands, o.brand) === null &&
              sourceHtOf(o) > 0 &&
              Number.isFinite(sourceHtOf(o)) &&
              offerMeetsRequirement({
                offerLoad: o.load_index,
                offerSpeed: o.speed_index,
                season,
                is3pmsf: offerIs3pmsf(o),
                requiredLoad: required.load,
                requiredSpeed: required.speed,
              }),
          ),
        );
      }
      const title = `${TIER_LABEL[tier]} · ${SEASON_LABEL[season]}`;
      if (offer) {
        used.add(String(offer.id));
        out.push({
          slot: `${tier}_${season}`,
          kind: "gamme",
          title,
          tier,
          season,
          available: true,
          unavailableReason: "",
          quantity,
          ...priceOffer(offer, quantity, settings, required),
        });
      } else {

        out.push({
          slot: `${tier}_${season}`,
          kind: "gamme",
          title,
          tier,
          season,
          available: false,
          unavailableReason: tierBrands.length
            ? `Aucune offre conforme dans la gamme (${tierBrands.join(", ")})`
            : "Aucune marque configurée pour cette gamme",
          brand,
          model: null,
          size: required.size,
          loadIndex: required.load,
          speedIndex: required.speed,
          quantity,
          unitSourceHt: null,
          marginHt: null,
          unitSellHt: null,
          tiresHt: null,
          tiresTtc: null,
          mountLabel: null,
          mountTtc: null,
          totalHt: null,
          totalVat: null,
          totalTtc: null,
          availability: null,
          compatibility: "a_confirmer",
          compatibilityMessage: "Compatibilité à confirmer",
          supplier: null,
          supplierRef: null,
          consultedAt: null,
          offerId: null,
        });
      }
    }
  }

  return out;
}

/** Essieu concerné par une roue (deux pneus par défaut). */
export function axleOf(code: string): { label: string; wheels: string[] } {
  const front = code.includes("av");
  return front
    ? { label: "Essieu avant", wheels: ["avg", "avd"] }
    : { label: "Essieu arrière", wheels: ["arg", "ard"] };
}

/** Roue opposée du même essieu : AVG↔AVD, ARG↔ARD. */
export function oppositeWheel(code: string): string | null {
  const map: Record<string, string> = { avg: "avd", avd: "avg", arg: "ard", ard: "arg" };
  return map[code] ?? null;
}

/* --------------------- Offres publiques (source web) ---------------------- */

export type PublicTireItem = {
  supplierRef: string;
  brand: string;
  model: string;
  size: string | null;
  loadIndex: string | null;
  speedIndex: string | null;
  season: TireSeason | null;
  /** Marquage hiver 3PMSF lu dans le libellé fournisseur. */
  is3pmsf?: boolean;

  publicPriceTtc: number;
  availability: string | null;
  sourceUrl: string;
  productUrl?: string | null;
  consultedAt: string;
  /** Gamme déclarée par la source (Top prix uniquement). */
  sourceTier?: TireTier | null;
};

/** Gamme d'une marque d'après le paramétrage (aucune gamme inventée). */
export function tierOfBrand(brands: BrandTierRow[], brand: string): TireTier | null {
  const b = normalizeBrandKey(brand);
  const row = brands.find((r) => r.active && normalizeBrandKey(r.brand) === b);
  if (!row) return null;
  // Référentiel mondial prioritaire ; sinon gamme saisie (provisoire, à vérifier).
  return globalBrandTier(brand) ?? ((row.tier as TireTier | undefined) ?? null);
}

/**
 * Conversion des offres publiques consultées en offres exploitables par le
 * moteur. Le prix public TTC reste marqué comme tel : il est ramené au HT avant
 * marge (jamais traité comme un prix d'achat HT).
 */
export function publicItemsToOffers(items: PublicTireItem[], brands: BrandTierRow[]): TireOffer[] {
  return items.map((it) => ({
    id: `centralepneus:${it.supplierRef}`,
    tier: tierOfBrand(brands, it.brand) ?? "",
    season: it.season ?? "",
    is3pmsf: it.is3pmsf === true,

    brand: it.brand,
    model: it.model,
    size: it.size,
    purchase_price_ht: it.publicPriceTtc,
    price_kind: "public_ttc",
    mount_price_ttc: 0,
    source: "CentralePneus (prix public TTC)",
    source_url: it.sourceUrl,
    product_url: it.productUrl ?? null,
    price_date: it.consultedAt.slice(0, 10),
    active: true,
    created_at: it.consultedAt,
    updated_at: it.consultedAt,
    load_index: it.loadIndex,
    speed_index: it.speedIndex,
    availability: it.availability,
    supplier_ref: it.supplierRef,
    supplier_key: "centralepneus",
  })) as unknown as TireOffer[];
}

/**
 * Message de dimension : on ne dit « dimension à confirmer » que si la
 * dimension est réellement inconnue. Un simple indice manquant est signalé
 * comme tel.
 */
export function sizeConfidenceMessage(args: {
  size: string | null;
  load: string | null;
  speed: string | null;
}): string | null {
  if (!args.size) return "Dimension à confirmer";
  if (!args.load) return "Indice de charge à confirmer";
  if (!args.speed) return "Indice de vitesse à confirmer";
  return null;
}

/* ------------------- Étiquette pneumatiques → dimensions ------------------ */

export type TireLabelData = {
  size_front?: string | null;
  size_rear?: string | null;
  load_index_front?: string | null;
  speed_index_front?: string | null;
  load_index_rear?: string | null;
  speed_index_rear?: string | null;
} | null;

/** Essieu concerné par le code roue (avg/avd = avant, arg/ard = arrière). */
export function axleKindOf(wheelCode: string): "avant" | "arriere" {
  return /av/.test(wheelCode) ? "avant" : "arriere";
}

/**
 * Caractéristiques exigées pour une roue, lues sur l'étiquette pneumatiques
 * déjà enregistrée. L'essieu arrière retombe sur l'avant quand l'étiquette ne
 * distingue pas les deux montes (cas le plus courant).
 */
export function requiredFromLabel(
  label: TireLabelData,
  wheelCode: string,
): { size: string | null; load: string | null; speed: string | null } {
  if (!label) return { size: null, load: null, speed: null };
  const rear = axleKindOf(wheelCode) === "arriere";
  const size = (rear ? label.size_rear : label.size_front) ?? label.size_front ?? label.size_rear ?? null;
  const load =
    (rear ? label.load_index_rear : label.load_index_front) ??
    label.load_index_front ??
    label.load_index_rear ??
    null;
  const speed =
    (rear ? label.speed_index_rear : label.speed_index_front) ??
    label.speed_index_front ??
    label.speed_index_rear ??
    null;
  return { size: size || null, load: load || null, speed: speed || null };
}

/** Diamètre de jante (pouces) lu dans une dimension pneumatique. */
export function rimDiameterOf(size: string | null | undefined): number | null {
  const m = /R\s?(\d{2})/i.exec(normalizeTireSize(size));
  const d = m ? Number(m[1]) : NaN;
  return Number.isFinite(d) ? d : null;
}

/**
 * Forfait de montage « niveau 0 » Renault/Dacia correspondant au nombre de
 * pneus montés (RTPNE0 = 1 pneu, RTPNF0 = 2 pneus, RTPNG0 = 4 pneus). Le prix
 * référencé est un forfait global : il n'est jamais multiplié par la quantité.
 * À défaut de forfait niveau 0 référencé, sélection générique — jamais de prix inventé.
 */
export function mountPackageLevel0(
  packages: ServicePackage[],
  quantity: number,
): { label: string; unitTtc: number; totalTtc: number } | null {
  const code = quantity <= 1 ? "RTPNE0" : quantity <= 2 ? "RTPNF0" : "RTPNG0";
  const chosen = packages.find(
    (p) =>
      p.active !== false &&
      p.price_ttc != null &&
      (p.operation_code ?? "").trim().toUpperCase() === code,
  );
  if (!chosen) return mountPackageFor(packages, quantity);
  const totalTtc = Math.round(Number(chosen.price_ttc) * 100) / 100;
  return {
    label: chosen.label,
    unitTtc: Math.round((totalTtc / Math.max(1, quantity)) * 100) / 100,
    totalTtc,
  };
}



/* ------------------------------- Top prix --------------------------------- */

/**
 * Offres CentralePneus pour Top prix : gamme du paramétrage DDA si la marque y
 * figure (désactivée => aucune gamme), sinon gamme déclarée par la source.
 * Le mode manuel continue d'utiliser publicItemsToOffers (inchangé).
 */
export function publicItemsToTopPriceOffers(items: PublicTireItem[], brands: BrandTierRow[]): TireOffer[] {
  const base = publicItemsToOffers(items, brands);
  return base.map((o, i) => {
    const tier = tierOfOffer(brands, { brand: o.brand, tier: items[i]!.sourceTier ?? "" });
    return { ...o, tier: tier ?? "" };
  });
}

/** Paramétrage DDA sous forme marque (minuscule) → gamme active ou null. */
export function configuredTierMap(brands: BrandTierRow[]): Record<string, TireTier | null> {
  const out: Record<string, TireTier | null> = {};
  for (const r of brands) {
    const k = normalizeBrandKey(r.brand);
    if (!k) continue;
    if (r.active) out[k] = globalBrandTier(r.brand) ?? (r.tier as TireTier);
    else if (!(k in out)) out[k] = null;
  }
  return out;
}

/** Une offre explicitement signalée indisponible / non commandable est écartée. */
export function offerIsOrderable(offer: Pick<TireOffer, "active" | "availability">): boolean {
  if (!offer.active) return false;
  const a = (offer.availability ?? "").toLowerCase();
  return !/indispon|rupture|[ée]puis[ée]|non command|sur commande uniquement|arr[êe]t/.test(a);
}

/** Rang de disponibilité (plus petit = plus rapide) ; inconnu en dernier. */
export function availabilityRank(availability: string | null | undefined): number {
  const a = (availability ?? "").toLowerCase();
  if (!a) return 9;
  if (/j\+|48|demain|24 ?h/.test(a)) return 1;
  if (/stock|disponible j|imm[ée]diat|\bj\b/.test(a)) return 0;
  return 5;
}

/**
 * Gamme d'une offre : celle de la marque paramétrée (tire_brand_tiers) ;
 * pour une marque non paramétrée, la gamme vérifiée portée par l'offre —
 * même règle que le repli de buildSevenOffers. Jamais déduite du prix.
 */
export function tierOfOffer(brands: BrandTierRow[], offer: Pick<TireOffer, "brand" | "tier">): TireTier | null {
  const k = normalizeBrandKey(offer.brand);
  const rows = brands.filter((r) => normalizeBrandKey(r.brand) === k);
  if (rows.length && !rows.some((r) => r.active)) return null; // marque désactivée par le garage
  const global = globalBrandTier(offer.brand);
  if (global) return global; // référentiel mondial : identique pour tous fournisseurs
  const configured = tierOfBrand(brands, offer.brand);
  if (configured) return configured; // provisoire (marque hors référentiel)
  return offer.tier === "entree" || offer.tier === "milieu" || offer.tier === "haut" ? offer.tier : null;
}

/**
 * Gamme d'une offre dans un lot consulté : comme tierOfOffer, mais une marque
 * hors référentiel et hors paramétrage dont les fournisseurs déclarent des
 * gammes différentes n'a AUCUNE gamme (exclue, signalée « divergente »).
 * Une même marque ne peut donc jamais occuper deux gammes selon le fournisseur.
 */
export function poolTierResolver(brands: BrandTierRow[], offers: Pick<TireOffer, "brand" | "tier">[]): (o: Pick<TireOffer, "brand" | "tier">) => TireTier | null {
  const div = new Set(divergentSourceBrands(brands, offers));
  return (o) => (div.has(normalizeBrandKey(o.brand)) ? null : tierOfOffer(brands, o));
}

/** Clés de marques hors référentiel/paramétrage aux gammes fournisseur contradictoires. */
export function divergentSourceBrands(brands: BrandTierRow[], offers: Pick<TireOffer, "brand" | "tier">[]): string[] {
  const seen = new Map<string, Set<string>>();
  for (const o of offers) {
    if (globalBrandTier(o.brand) || tierOfBrand(brands, o.brand)) continue;
    if (o.tier !== "entree" && o.tier !== "milieu" && o.tier !== "haut") continue;
    const k = normalizeBrandKey(o.brand);
    if (!seen.has(k)) seen.set(k, new Set());
    seen.get(k)!.add(o.tier);
  }
  return [...seen].filter(([, t]) => t.size > 1).map(([k]) => k).sort();
}

/**
 * « Top prix » : parmi toutes les offres consultées (tous fournisseurs), le pneu
 * le moins cher de chaque gamme pour la saison demandée, quelle que soit la
 * marque. Comparaison sur la base HT normalisée (sourceHtOf), mêmes filtres de
 * conformité que buildSevenOffers ; égalité => disponibilité la plus rapide,
 * puis ordre déterministe (fournisseur, marque, modèle, id). Chiffrage via
 * priceOffer/priceTireLine : marge et montage inchangés.
 */
type TopRequired = { size: string | null; load: string | null; speed: string | null };

/** Offres consultées conformes (commandables, dimension, saison, indices minima). */
export function topPriceEligible(offers: TireOffer[], season: TireSeason, required: TopRequired): TireOffer[] {
  const reqSize = normalizeTireSize(required.size);
  return offers.filter((o) => {
    const ht = sourceHtOf(o);
    return (
      offerIsOrderable(o) &&
      (!reqSize || (!!o.size && normalizeTireSize(o.size) === reqSize)) &&
      o.season === season &&
      Number.isFinite(ht) &&
      ht > 0 &&
      offerMeetsRequirement({
        offerLoad: o.load_index,
        offerSpeed: o.speed_index,
        season,
        is3pmsf: offerIs3pmsf(o),
        requiredLoad: required.load,
        requiredSpeed: required.speed,
      })
    );
  });
}

/** Ordre Top prix : prix HT normalisé, puis disponibilité, puis clé déterministe. */
export function compareTopPrice(a: TireOffer, b: TireOffer): number {
  const key = (o: TireOffer) =>
    [o.supplier_key ?? o.source ?? "", o.brand, o.model, String(o.id)].join("|").toLowerCase();
  return (
    sourceHtOf(a) - sourceHtOf(b) ||
    availabilityRank(a.availability) - availabilityRank(b.availability) ||
    (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)
  );
}

export const brandKeyOf = (b: string | null | undefined) => normalizeBrandKey(b);

/**
 * Alternatives d'une case Top prix : une offre par MARQUE (la moins chère
 * conforme de cette marque), même gamme et saison, triées par prix croissant.
 * La première est la proposition initiale. Uniquement des offres consultées.
 */
export function topPriceBrandAlternatives(args: {
  offers: TireOffer[];
  brands: BrandTierRow[];
  tier: TireTier;
  season: TireSeason;
  required: TopRequired;
}): TireOffer[] {
  const tierIn = poolTierResolver(args.brands, args.offers);
  const list = topPriceEligible(args.offers, args.season, args.required)
    .filter((o) => tierIn(o) === args.tier)
    .sort(compareTopPrice);
  const seen = new Set<string>();
  return list.filter((o) => {
    const k = brandKeyOf(o.brand);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Marque suivante du cycle (après la dernière : retour à la proposition initiale). */
export function nextTopPriceAlternative(alternatives: TireOffer[], currentBrand: string | null): TireOffer | null {
  if (alternatives.length < 2) return null;
  const i = alternatives.findIndex((o) => brandKeyOf(o.brand) === brandKeyOf(currentBrand));
  return alternatives[(i + 1) % alternatives.length] ?? null;
}

/** Marque précédente du cycle (avant la première : dernière alternative). */
export function prevTopPriceAlternative(alternatives: TireOffer[], currentBrand: string | null): TireOffer | null {
  if (alternatives.length < 2) return null;
  const i = alternatives.findIndex((o) => brandKeyOf(o.brand) === brandKeyOf(currentBrand));
  const n = alternatives.length;
  return alternatives[i < 0 ? n - 1 : (i - 1 + n) % n] ?? null;
}

/** Remplace l'offre d'une case en gardant slot/titre/gamme/saison ; chiffrage moteur. */
export function topPriceSlotWith(
  slot: SevenOffer,
  offer: TireOffer,
  quantity: number,
  settings: CommercialSettings | null,
  required: TopRequired,
): SevenOffer {
  return {
    ...slot,
    available: true,
    unavailableReason: "",
    ...priceOffer(offer, quantity, settings, required),
    quantity,
    slot: slot.slot,
    kind: slot.kind,
    title: slot.title,
    tier: slot.tier,
    season: slot.season,
  };
}

export function pickTopPriceOffers(args: {
  offers: TireOffer[];
  brands: BrandTierRow[];
  settings: CommercialSettings | null;
  quantity: number;
  season: TireSeason;
  required: { size: string | null; load: string | null; speed: string | null };
}): SevenOffer[] {
  const { offers, brands, settings, quantity, season, required } = args;
  const eligible = topPriceEligible(offers, season, required);
  const compare = compareTopPrice;
  const tierIn = poolTierResolver(brands, offers);

  return (["entree", "milieu", "haut"] as TireTier[]).map((tier) => {
    const best = eligible.filter((o) => tierIn(o) === tier).sort(compare)[0] ?? null;
    const base = { slot: `${tier}_${season}`, kind: "gamme" as const, title: `Top prix · ${TIER_LABEL[tier]} · ${SEASON_LABEL[season]}`, tier, season, quantity };
    if (best) return { ...base, available: true, unavailableReason: "", ...priceOffer(best, quantity, settings, required) };
    return {
      ...base,
      available: false,
      unavailableReason: "Aucune offre disponible et conforme chez les fournisseurs consultés",
      brand: null, model: null, size: required.size, loadIndex: required.load, speedIndex: required.speed,
      unitSourceHt: null, marginHt: null, unitSellHt: null, tiresHt: null, tiresTtc: null,
      mountLabel: null, mountTtc: null, totalHt: null, totalVat: null, totalTtc: null,
      availability: null, compatibility: "a_confirmer" as const, compatibilityMessage: "Compatibilité à confirmer",
      supplier: null, supplierRef: null, consultedAt: null, offerId: null,
    };
  });
}
