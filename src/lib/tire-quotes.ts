/**
 * Devis pneus manuels — nouvelle porte d'entrée vers le MOTEUR EXISTANT.
 *
 * Aucun calcul n'est refait ici : on réutilise strictement `buildSevenOffers`
 * (marques préférées, marges, montage) et la consultation CentralePneus déjà
 * employées par le chiffrage automatique des Tours Véhicule. Ce module ne fait
 * que collecter la dimension saisie, appeler le moteur et archiver le résultat.
 */
import { supabase } from "@/integrations/supabase/client";
import type { CommercialSettings, ServicePackage } from "./pricing-engine";
import { fetchPublicTireEans, fetchPublicTireOffers, fetchPublicTireOffersAllBrands } from "./tire-provider.functions";
import type { DistricashRow } from "./districash";
import { districashOffersOf, runTopPrice } from "./tire-top-price-core";
import { districashEanReferences } from "./tire-reference";
import { fetchDistricashQuoteRows } from "./districash-quote.functions";
import { fetchFaurieTyreRows } from "./faurie.functions";
import { FAURIE_SITE_CODE } from "./faurie";
import { faurieTyreOffers, type FaurieTyreRes } from "./faurie-tyres";
import { dedupeMessages, type QuoteSnapshot, type SourceReply } from "./tire-quote-preload";
import {
  buildSevenOffers,
  quoteSupplierKey,
  type QuoteTireSupplierKey,
  pickTopPriceOffers,
  type TireSeason,
  quoteBrandsOf,
  fetchBrandTiers,
  normalizeTireSize,
  publicItemsToOffers,
  publicItemsToTopPriceOffers,
  configuredTierMap,
  tierOfBrand,
  type BrandTierRow,
  type PublicTireItem,
  type SevenOffer,
  type TireOffer,
} from "./tires";


export type TireQuoteRow = {
  id: string;
  created_at: string;
  site_id: string | null;
  site_label: string | null;
  user_id: string | null;
  user_name: string | null;
  size: string;
  width: string | null;
  height: string | null;
  diameter: string | null;
  load_index: string | null;
  speed_index: string | null;
  requested_brand: string | null;
  customer_name: string | null;
  plate: string | null;
  vehicle_label: string | null;
  quantity: number;
  margin_adjustment_pct: number | null;
  offers: SevenOffer[];
};

export type TireQuoteForm = {
  width: string;
  height: string;
  diameter: string;
  load: string;
  speed: string;
  brand: string;
  customerName: string;
  plate: string;
  vehicleLabel: string;
  quantity: number;
};

export const EMPTY_TIRE_QUOTE_FORM: TireQuoteForm = {
  width: "",
  height: "",
  diameter: "",
  load: "",
  speed: "",
  brand: "",
  customerName: "",
  plate: "",
  vehicleLabel: "",
  quantity: 2,
};

/** Dimension normalisée à partir des trois champs (ex. 205/55R16). */
export function sizeFromForm(f: Pick<TireQuoteForm, "width" | "height" | "diameter">): string | null {
  const w = f.width.trim();
  const h = f.height.trim();
  const d = f.diameter.trim();
  if (!/^\d{3}$/.test(w) || !/^\d{2}$/.test(h) || !/^\d{2}$/.test(d)) return null;
  return normalizeTireSize(`${w}/${h}R${d}`);
}

/** Découpe une dimension lue par OCR (ex. « 205/55 R16 91V ») en champs de saisie. */
export function formFromReference(ref: {
  size?: string | null;
  load_index?: string | null;
  speed_index?: string | null;
  brand?: string | null;
}): Partial<TireQuoteForm> {
  const m = /(\d{3})\s*\/\s*(\d{2})\s*[RZ]{0,2}\s*(\d{2})/i.exec(ref.size ?? "");
  const out: Partial<TireQuoteForm> = {};
  if (m) {
    out.width = m[1]!;
    out.height = m[2]!;
    out.diameter = m[3]!;
  }
  if (ref.load_index) out.load = String(ref.load_index).replace(/[^\d]/g, "");
  if (ref.speed_index) out.speed = String(ref.speed_index).toUpperCase().slice(0, 1);
  if (ref.brand) out.brand = String(ref.brand);
  return out;
}

export type TireEngineData = {
  settings: CommercialSettings | null;
  catalog: TireOffer[];
  packages: ServicePackage[];
  brands: BrandTierRow[];
};

/** Mêmes sources que le chiffrage automatique du Tour Véhicule. */
export async function fetchTireEngine(): Promise<TireEngineData> {
  const [settingsRes, catalogRes, packagesRes, brands] = await Promise.all([
    supabase.from("commercial_settings").select("*").limit(1).maybeSingle(),
    supabase.from("tire_offers").select("*").eq("active", true),
    supabase.from("service_packages").select("*").eq("active", true),
    fetchBrandTiers(),
  ]);
  return {
    settings: (settingsRes.data ?? null) as CommercialSettings | null,
    catalog: (catalogRes.data ?? []) as TireOffer[],
    packages: (packagesRes.data ?? []) as ServicePackage[],
    brands,
  };
}

export type ManualQuoteResult = {
  size: string;
  quantity: number;
  requestedBrand: string | null;
  /** Offre correspondant à la marque demandée (null si aucune marque demandée). */
  requested: SevenOffer | null;
  /** Les 6 offres automatiques entrée / milieu / haut × été / 4 saisons. */
  grid: SevenOffer[];
  /** Message de consultation tarifaire (jamais de prix simulé). */
  warning: string;
  /** Offres consultées (fournisseur unique ou Top prix) et exigences, pour les flèches d'alternatives. */
  pool?: TireOffer[];
  required?: { size: string | null; load: string | null; speed: string | null };
};


type SupplierFetchArgs = {
  size: string;
  load: string | null;
  speed: string | null;
  requestedBrand: string | null;
  quantity: number;
  engine: TireEngineData;
  supplier: DirectQuoteSupplierMode;
  siteId?: string | null;
};

/** Mode fournisseur du chiffrage interne, également persisté comme défaut par site. */
export type QuoteSupplierMode = QuoteTireSupplierKey | "faurie" | "top_price";
export type DirectQuoteSupplierMode = Exclude<QuoteSupplierMode, "top_price">;

export function parseQuoteSupplierMode(value: string | null | undefined): QuoteSupplierMode {
  if (value === "faurie" || value === "top_price") return value;
  return quoteSupplierKey(value);
}

/** Aucun repli intersite : une ancienne valeur Faurie hors Castels retombe sur le comportement historique. */
export function siteQuoteSupplierMode(value: string | null | undefined, siteCode: string | null | undefined): QuoteSupplierMode {
  const mode = parseQuoteSupplierMode(value);
  return mode === "faurie" && siteCode !== FAURIE_SITE_CODE ? "centralepneus" : mode;
}

export async function fetchSiteQuoteSupplier(siteId: string, siteCode: string | null | undefined): Promise<QuoteSupplierMode> {
  const { data, error } = await supabase
    .from("tire_supplier_site_settings")
    .select("default_supplier")
    .eq("site_id", siteId)
    .maybeSingle();
  if (error) throw error;
  return siteQuoteSupplierMode(data?.default_supplier, siteCode);
}

export async function saveSiteQuoteSupplier(args: { siteId: string; siteCode: string | null; supplier: QuoteSupplierMode }): Promise<void> {
  if (args.supplier === "faurie" && args.siteCode !== FAURIE_SITE_CODE) {
    throw new Error("Faurie est réservé à Castels.");
  }
  const { error } = await supabase.from("tire_supplier_site_settings").upsert(
    { site_id: args.siteId, default_supplier: args.supplier, updated_at: new Date().toISOString() },
    { onConflict: "site_id" },
  );
  if (error) throw error;
}

/** Site et défaut d'un tour, sans jamais emprunter le compte d'un autre site. */
export async function fetchInspectionQuoteSupplier(inspectionId: string): Promise<{
  siteId: string | null;
  siteCode: string | null;
  supplier: QuoteSupplierMode;
}> {
  const inspection = await supabase.from("vehicle_inspections").select("site_id").eq("id", inspectionId).maybeSingle();
  if (inspection.error) throw inspection.error;
  const siteId = inspection.data?.site_id ?? null;
  if (!siteId) return { siteId: null, siteCode: null, supplier: "centralepneus" };
  const site = await supabase.from("sites").select("code").eq("id", siteId).maybeSingle();
  if (site.error) throw site.error;
  const siteCode = site.data?.code ?? null;
  return { siteId, siteCode, supplier: await fetchSiteQuoteSupplier(siteId, siteCode) };
}

const faurieDims = (size: string) => /^(\d{3})\/(\d{2})R(\d{2})$/.exec(normalizeTireSize(size));

async function faurieOffersFor(siteId: string, size: string, quantity: number, engine: TireEngineData) {
  const m = faurieDims(size);
  if (!m) return { ok: false, offers: [] as TireOffer[], warning: "Faurie : dimension non reconnue." };
  const res = await fetchFaurieTyreRows({ data: { siteId, width: m[1]!, height: m[2]!, diameter: m[3]! } });
  return { ok: res.ok, ...faurieTyreOffers(res as FaurieTyreRes, quantity, (b) => tierOfBrand(engine.brands, b)) };
}

/** Offres réellement consultées chez UN fournisseur (aucun prix simulé). */
async function collectSupplierOffers(args: SupplierFetchArgs): Promise<{ offers: TireOffer[]; warning: string }> {
  const { engine, supplier } = args;
  let warning = "";
  let items: PublicTireItem[] = [];
  let catalog = engine.catalog;
  if (supplier === "centralepneus") {
    // Marques réellement nécessaires : gammes paramétrées + marque demandée.
    const neededBrands = quoteBrandsOf(engine.brands, [args.requestedBrand]);
    const res = await fetchPublicTireOffers({ data: { size: args.size, brands: neededBrands } });
    if (res.ok) items = res.items as PublicTireItem[];
    else warning = res.error;
  } else if (supplier === "faurie") {
    catalog = [];
    if (!args.siteId) warning = "Faurie : aucun site sélectionné.";
    else {
      const f = await faurieOffersFor(args.siteId, args.size, args.quantity, engine);
      catalog = f.offers;
      warning = f.warning;
    }
  } else if (supplier === "districash") {
    // Uniquement des offres Districash réelles (J/J+ avec prix), jamais le catalogue local.
    catalog = [];
    const m = /^(\d{3})\/(\d{2})R(\d{2})$/.exec(normalizeTireSize(args.size));
    if (!args.siteId) warning = "Districash : aucun site sélectionné.";
    else if (!m) warning = "Districash : dimension non reconnue.";
    else {
      const res = await fetchDistricashQuoteRows({
        data: { siteId: args.siteId, width: m[1]!, height: m[2]!, diameter: m[3]!, load: args.load, speed: args.speed, quantity: args.quantity },
      });
      const d = districashOffersOf(res as never, engine.brands);
      catalog = d.offers;
      warning = d.warning;
    }
  }

  return { offers: [...publicItemsToOffers(items, engine.brands), ...catalog], warning };
}

/** Internal manual screen only: EAN of the product pages of the displayed CentralePneus offers (bounded public read). */
export async function readQuoteProductEans(urls: string[]): Promise<Record<string, string | null>> {
  return (await fetchPublicTireEans({ data: { urls } })).eans;
}

/** Internal manual screen only: a single source consultation reused by every mode. */
export async function collectPreloadedQuoteSource(supplier: DirectQuoteSupplierMode, args: QuoteSnapshot): Promise<SourceReply> {
  if (supplier === "faurie") {
    if (!args.siteId || args.siteCode !== FAURIE_SITE_CODE) throw new Error("Faurie est réservé à Castels.");
    return faurieOffersFor(args.siteId, args.size, args.quantity, args.engine);
  }
  if (supplier === "catalogue_local") return { ok: true, offers: args.engine.catalog, warning: "" };
  if (supplier === "districash") {
    const m = faurieDims(args.size);
    if (!m || !args.siteId) throw new Error("Districash : site ou dimension indisponible.");
    const width = m[1], height = m[2], diameter = m[3];
    if (!width || !height || !diameter) throw new Error("Dimension incomplète.");
    const res = await fetchDistricashQuoteRows({ data: { siteId: args.siteId, width, height, diameter,
      load: null, speed: null, quantity: args.quantity } });
    // Tarifs publics par EAN de cette même réponse (toutes lignes reçues) : références, pas des offres.
    return { ok: res.ok, ...districashOffersOf(res as never, args.engine.brands),
      references: res.ok ? districashEanReferences(res.rows as DistricashRow[]) : [] };
  }
  const configured = configuredTierMap(args.engine.brands);
  // Same existing all-brand summer/4-season + requested-brand coverage as Top Prix.
  // No fallback/retry and no second consultation when the user changes mode.
  const all = async (season: TireSeason): Promise<SourceReply> => {
    try {
      const res = await fetchPublicTireOffersAllBrands({ data: { size: args.size, season, load: args.load, speed: args.speed, configured } });
      return { ok: res.ok, offers: res.ok ? publicItemsToTopPriceOffers(res.items as PublicTireItem[], args.engine.brands) : [],
        warning: !res.ok ? res.error : res.truncated ? `Consultation ${season} limitée aux ${res.pagesRead * 50} pneus les moins chers.` : "" };
    } catch { return { ok: false, offers: [], warning: `Consultation ${season} impossible.` }; }
  };
  const legacy = async (): Promise<SourceReply> => {
    try {
      const res = await fetchPublicTireOffers({ data: { size: args.size, brands: quoteBrandsOf(args.engine.brands, [args.requestedBrand]) } });
      return { ok: res.ok, offers: res.ok ? publicItemsToOffers(res.items as PublicTireItem[], args.engine.brands) : [], warning: res.ok ? "" : res.error };
    } catch { return { ok: false, offers: [], warning: "Consultation des marques paramétrées impossible." }; }
  };
  const replies = await Promise.all([all("ete"), all("quatre_saisons"), legacy()]);
  const unique = new Map<string, TireOffer>();
  for (const offer of replies.flatMap(r => r.offers)) {
    if (!unique.has(String(offer.id))) unique.set(String(offer.id), offer);
  }
  return { ok: replies.some(r => r.ok), offers: [...unique.values()], warning: dedupeMessages(replies.map(r => r.warning)).join(" ") };
}

/**
 * Option fournisseur « Top prix » : même devis que le mode fournisseur (marque
 * demandée éventuelle + 6 cases). Orchestration commune dans
 * tire-top-price-core.ts ; ici, sources = fonctions serveur authentifiées.
 */
export async function quoteTopPriceTires(args: {
  size: string;
  load: string | null;
  speed: string | null;
  requestedBrand: string | null;
  quantity: number;
  engine: TireEngineData;
  siteId?: string | null;
  /** Castels : Faurie candidat supplémentaire (contrôle serveur du site). */
  withFaurie?: boolean;
  /** Monte connue du tour automatique ; absente sur une saisie manuelle. */
  mountedSeason?: TireSeason | null;
}): Promise<ManualQuoteResult> {
  const m = /^(\d{3})\/(\d{2})R(\d{2})$/.exec(normalizeTireSize(args.size));
  const siteId = args.siteId ?? null;
  return runTopPrice(args, {
    centraleAllBrands: async ({ season, configured }) => {
      const r = await fetchPublicTireOffersAllBrands({ data: { size: args.size, season, load: args.load, speed: args.speed, configured } });
      return { ok: r.ok, items: r.items as PublicTireItem[], error: r.error, truncated: r.truncated, pagesRead: r.pagesRead };
    },
    centraleLegacy: async (brands) => {
      const r = await fetchPublicTireOffers({ data: { size: args.size, brands } });
      return { ok: r.ok, items: r.items as PublicTireItem[], error: r.error };
    },
    // Indices = minima : non transmis au portail, conformité appliquée par le moteur.
    districash:
      siteId && m
        ? async () => {
            const r = await fetchDistricashQuoteRows({
              data: { siteId, width: m[1]!, height: m[2]!, diameter: m[3]!, load: null, speed: null, quantity: args.quantity },
            });
            return { ok: r.ok, rows: r.rows as DistricashRow[], error: r.error, consultedAt: r.consultedAt };
          }
        : null,
    faurie: siteId && args.withFaurie ? () => faurieOffersFor(siteId, args.size, args.quantity, args.engine) : null,
  });
}

/**
 * Chiffrage d'une dimension saisie manuellement.
 * `buildSevenOffers` renvoie l'offre « à l'identique » (ici : la marque
 * demandée) puis les 6 gammes ; les 6 gammes restent toujours affichées.
 */
export async function quoteManualTires(args: {
  size: string;
  load: string | null;
  speed: string | null;
  requestedBrand: string | null;
  quantity: number;
  engine: TireEngineData;
  /** Fournisseur choisi (défaut : comportement historique CentralePneus + catalogue). */
  supplier?: DirectQuoteSupplierMode;
  /** Site du devis : identifiants Districash/Faurie propres au site. */
  siteId?: string | null;
  /** Monte connue du tour automatique ; absente sur une saisie manuelle. */
  mountedSeason?: TireSeason | null;
}): Promise<ManualQuoteResult> {
  const { engine } = args;
  const supplier = args.supplier ?? "centralepneus";
  const { offers: consulted, warning } = await collectSupplierOffers({ ...args, supplier });

  const offers = buildSevenOffers({
    offers: consulted,
    brands: engine.brands,
    packages: engine.packages,
    settings: engine.settings,
    quantity: args.quantity,
    mounted: {
      brand: args.requestedBrand,
      model: null,
      size: args.size,
      season: args.mountedSeason ?? null,
    },
    required: { size: args.size, load: args.load, speed: args.speed },
  });

  const [identical, ...grid] = offers;
  const requested =
    args.requestedBrand && identical
      ? { ...identical, title: `Marque demandée : ${args.requestedBrand}` }
      : null;

  return {
    size: args.size,
    quantity: args.quantity,
    requestedBrand: args.requestedBrand,
    requested,
    grid,
    warning,
    // Offres déjà consultées chez CE fournisseur : flèches d'alternatives sans nouvel appel.
    pool: consulted,
    required: { size: args.size, load: args.load, speed: args.speed },
  };
}

/** Point d'entrée commun du devis manuel et du chiffrage automatique interne. */
export async function quoteTiresWithSupplier(args: {
  size: string;
  load: string | null;
  speed: string | null;
  requestedBrand: string | null;
  quantity: number;
  engine: TireEngineData;
  supplier: QuoteSupplierMode;
  siteId?: string | null;
  siteCode?: string | null;
  mountedSeason?: TireSeason | null;
}): Promise<ManualQuoteResult> {
  if (args.supplier === "faurie" && args.siteCode !== FAURIE_SITE_CODE) {
    throw new Error("Faurie est réservé à Castels.");
  }
  if (args.supplier === "top_price") {
    return quoteTopPriceTires({ ...args, withFaurie: args.siteCode === FAURIE_SITE_CODE });
  }
  const { supplier, ...directArgs } = args;
  return quoteManualTires({ ...directArgs, supplier });
}

/** Offres à afficher / imprimer : 6 gammes, plus la marque demandée si présente. */
export function quoteOffers(result: Pick<ManualQuoteResult, "requested" | "grid">): SevenOffer[] {
  return result.requested ? [result.requested, ...result.grid] : result.grid;
}

/* -------------------------------- Historique ------------------------------ */

export async function saveTireQuote(args: {
  form: TireQuoteForm;
  size: string;
  offers: SevenOffer[];
  siteId: string | null;
  siteLabel: string;
  userId: string | null;
  userName: string;
  marginAdjustmentPct?: number;
}): Promise<string | null> {
  const { form } = args;
  const { data, error } = await supabase
    .from("tire_quotes")
    .insert({
      site_id: args.siteId,
      site_label: args.siteLabel,
      user_id: args.userId,
      user_name: args.userName || null,
      size: args.size,
      width: form.width || null,
      height: form.height || null,
      diameter: form.diameter || null,
      load_index: form.load || null,
      speed_index: form.speed || null,
      requested_brand: form.brand.trim() || null,
      ...tireQuoteCustomerFields(form),
      quantity: form.quantity,
      margin_adjustment_pct: args.marginAdjustmentPct ?? 0,
      offers: args.offers as never,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data?.id ?? null;
}

/**
 * Mise à jour du devis déjà auto-enregistré (mouvement du levier de marge) :
 * on modifie CETTE ligne, jamais de doublon dans l'historique.
 */
/** Repère client/véhicule normalisé : même règle à la création et aux mises à jour. */
export function tireQuoteCustomerFields(form: Pick<TireQuoteForm, "customerName" | "plate" | "vehicleLabel">) {
  return {
    customer_name: form.customerName.trim() || null,
    plate: form.plate.trim().toUpperCase() || null,
    vehicle_label: form.vehicleLabel.trim() || null,
  };
}

export async function updateTireQuoteOffers(args: {
  id: string;
  offers: SevenOffer[];
  marginAdjustmentPct: number;
  /** Valeur courante du repère (modifiable après chiffrage). */
  customer?: Pick<TireQuoteForm, "customerName" | "plate" | "vehicleLabel">;
}): Promise<void> {
  const { error } = await supabase
    .from("tire_quotes")
    .update({
      offers: args.offers as never,
      margin_adjustment_pct: args.marginAdjustmentPct,
      ...(args.customer ? tireQuoteCustomerFields(args.customer) : {}),
    })
    .eq("id", args.id);
  if (error) throw error;
}

export async function fetchTireQuotes(search: string): Promise<TireQuoteRow[]> {
  let q = supabase.from("tire_quotes").select("*").order("created_at", { ascending: false }).limit(60);
  const s = search.trim();
  if (s) {
    const like = `%${s.replace(/[%,]/g, "")}%`;
    q = q.or(`customer_name.ilike.${like},plate.ilike.${like},size.ilike.${like}`);
  }
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as unknown as TireQuoteRow[];
}

export async function fetchTireQuote(id: string): Promise<TireQuoteRow | null> {
  const { data, error } = await supabase.from("tire_quotes").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data ?? null) as unknown as TireQuoteRow | null;
}
