import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { faurieTyreOffers, type FaurieTyreRes } from "@/lib/faurie-tyres";
import { runTopPrice } from "@/lib/tire-top-price-core";
import { tireQuoteCustomerFields } from "@/lib/tire-quotes";
import { buildSevenOffers, nextTopPriceAlternative, prevTopPriceAlternative, topPriceBrandAlternatives, type BrandTierRow, type TireOffer } from "@/lib/tires";
import type { FaurieArticle } from "@/lib/faurie-recipe";

const brands = [
  { brand: "KLEBER", tier: "milieu", active: true, is_default: true, sort_order: 1 },
  { brand: "FIRESTONE", tier: "milieu", active: true, is_default: false, sort_order: 2 },
  { brand: "MICHELIN", tier: "haut", active: true, is_default: true, sort_order: 1 },
] as unknown as BrandTierRow[];
const settings = { margin_pct: 20, min_margin_ht: 10, tire_mount_price_ht: 0 } as never;
const art = (reference: string, brand: string, designation: string, achat: number | null, qty: number | null): FaurieArticle => ({
  reference, designation,
  purchase: achat === null ? null : { amount: achat, currency: "EUR", taxBasis: "HT", source: "Faurie AutoConnect", promotion: null },
  catalogue: null, ddaSale: null,
  availability: { quantity: qty, status: null, leadTime: null, scope: null },
  tyre: { brand, model: null, dimension: "195/65 R15", indices: designation.split(" ")[2] ?? null, season: null },
});
const res = (over: Partial<FaurieTyreRes> = {}): FaurieTyreRes => ({
  ok: true, error: "", consultedAt: "2026-11-28T17:00:00Z",
  results: [
    { articles: [
      art("7711647762", "MICHELIN", "195/65 R15 95V CROSSCLIMATE 2 XL", 76.38, 194),
      art("7711700174", "KLEBER", "195/65 R15 95H QUADRAXER 3 XL", 62.98, 85),
      art("7711700210", "KLEBER", "195/65 R15 95V QUADRAXER 3 XL", 66, 0),
      art("7711708753", "FIRESTONE", "195/65 R15 95H VECTOR 4SEASONS", 69.26, 20),
    ] },
    { articles: [art("7711643818", "KLEBER", "195/65 R15 91H DYNAXER HP4", 59.3, 3)] },
  ],
  ...over,
});
const tierOf = (b: string) => (brands.find((x) => x.brand === b)?.tier as string) ?? null;

describe("Faurie — conversion des pneus au format commun", () => {
  it("garde le prix d'achat HT, la saison lue dans la désignation (règle existante) et la référence ; écarte le stock insuffisant", () => {
    const { offers, warning } = faurieTyreOffers(res(), 4, tierOf);
    const m = offers.find((o) => o.supplier_ref === "7711647762")!;
    expect(m).toEqual(expect.objectContaining({ brand: "MICHELIN", purchase_price_ht: 76.38, price_kind: "purchase_ht", season: "quatre_saisons", load_index: "95", speed_index: "V", size: "195/65R15" }));
    expect(offers.find((o) => o.supplier_ref === "7711700174")?.purchase_price_ht).toBe(62.98);
    expect(offers.map((o) => o.supplier_ref)).not.toContain("7711700210"); // stock 0
    expect(offers.map((o) => o.supplier_ref)).not.toContain("7711643818"); // 3 < 4
    expect(warning).toContain("2 en stock insuffisant");
    const winter = faurieTyreOffers(res({ results: [{ articles: [art("7711704662", "MICHELIN", "195/65 R15 95T ALPIN 7 XL", 83.42, 10), art("x1", "KLEBER", "195/65 R15 91H INCONNU", 50, 10)] }] }), 4, tierOf);
    expect(winter.offers).toEqual([]);
    expect(winter.warning).toContain("1 de saison non identifiée");
    expect(winter.warning).toContain("1 hiver");
  });
  it("ne crée aucune offre en cas d'échec et signale Faurie", () => {
    expect(faurieTyreOffers(res({ ok: false, error: "délai dépassé (40 s).", results: [] }), 4, tierOf))
      .toEqual({ offers: [], warning: "Faurie : délai dépassé (40 s)." });
  });
});

describe("Top prix avec Faurie candidat supplémentaire", () => {
  const sources = (faurie: (() => Promise<{ ok: boolean; offers: TireOffer[]; warning: string }>) | null) => ({
    centraleAllBrands: async () => ({ ok: true, items: [], error: "", truncated: false, pagesRead: 1 }),
    centraleLegacy: async () => ({ ok: true, items: [], error: "" }),
    districash: null,
    faurie,
  });
  const catalogOffer = { id: "cat-1", tier: "milieu", season: "quatre_saisons", brand: "FIRESTONE", model: "CAT", size: "195/65R15", purchase_price_ht: 90, price_kind: "purchase_ht", load_index: "95", speed_index: "V", availability: "Disponible", active: true, supplier_ref: "c1" } as unknown as TireOffer;
  const args = { size: "195/65R15", load: "91", speed: "H", requestedBrand: null, quantity: 4, engine: { settings, catalog: [catalogOffer], packages: [], brands } };
  it("inclut les offres Faurie et choisit la moins chère conforme dans la case", async () => {
    const f = faurieTyreOffers(res(), 4, tierOf);
    const r = await runTopPrice(args, sources(async () => ({ ok: true, ...f })));
    expect(r.pool.some((o) => o.supplier_ref === "7711700174")).toBe(true);
    expect(r.grid.find((g) => g.slot === "milieu_quatre_saisons")?.supplierRef).toBe("7711700174");
    expect(r.sources).toContainEqual({ source: "faurie", ok: true });
  });
  it("une coupure Faurie ne prive pas Top prix des autres résultats", async () => {
    const r = await runTopPrice(args, sources(async () => { throw new Error("réseau"); }));
    expect(r.grid.find((g) => g.slot === "milieu_quatre_saisons")?.supplierRef).toBe("c1");
    expect(r.warning).toContain("Faurie");
    expect(r.sources).toContainEqual({ source: "faurie", ok: false });
  });
  it("hors Castels (source absente) : aucun statut Faurie", async () => {
    const r = await runTopPrice(args, sources(null));
    expect(r.sources.map((s) => s.source)).not.toContain("faurie");
  });
});

describe("Alternatives d'un fournisseur unique (même gamme et saison, offres déjà consultées)", () => {
  it("parcourt les marques Faurie conformes de la case et reste sur place sans alternative", () => {
    const { offers } = faurieTyreOffers(res(), 4, tierOf);
    const required = { size: "195/65R15", load: "91", speed: "H" };
    const alts = topPriceBrandAlternatives({ offers, brands, tier: "milieu", season: "quatre_saisons", required });
    expect(alts.map((o) => o.brand)).toEqual(["KLEBER", "FIRESTONE"]);
    expect(nextTopPriceAlternative(alts, "KLEBER")?.brand).toBe("FIRESTONE");
    expect(prevTopPriceAlternative(alts, "KLEBER")?.brand).toBe("FIRESTONE");
    const haut = topPriceBrandAlternatives({ offers, brands, tier: "haut", season: "quatre_saisons", required });
    expect(nextTopPriceAlternative(haut, "MICHELIN")).toBeNull();
  });
  it("respecte les minima d'indices", () => {
    const { offers } = faurieTyreOffers(res(), 4, tierOf);
    const alts = topPriceBrandAlternatives({ offers, brands, tier: "milieu", season: "quatre_saisons", required: { size: "195/65R15", load: "96", speed: "H" } });
    expect(alts).toEqual([]);
  });
});

describe("Repère client / véhicule du devis", () => {
  it("vide => null ; complété après chiffrage => normalisé ; modifié => nouvelle valeur", () => {
    expect(tireQuoteCustomerFields({ customerName: "", plate: " ", vehicleLabel: "" })).toEqual({ customer_name: null, plate: null, vehicle_label: null });
    expect(tireQuoteCustomerFields({ customerName: " Dupont ", plate: "ab-123-cd", vehicleLabel: "Clio V" })).toEqual({ customer_name: "Dupont", plate: "AB-123-CD", vehicle_label: "Clio V" });
    expect(tireQuoteCustomerFields({ customerName: "Martin", plate: "AB-123-CD", vehicleLabel: "" }).customer_name).toBe("Martin");
  });
});

describe("Régression Faurie Castels 225/45 R19 : marque « GOOD YEAR » avec espace", () => {
  const cfg = [
    { brand: "Michelin", tier: "haut", active: true, is_default: true, sort_order: 1 },
    { brand: "Goodyear", tier: "haut", active: true, is_default: false, sort_order: 2 },
    { brand: "Kleber", tier: "milieu", active: true, is_default: true, sort_order: 1 },
  ] as unknown as BrandTierRow[];
  const a = (ref: string, brand: string, des: string, pa: number, q: number): FaurieArticle => ({
    ...art(ref, brand, des, pa, q), tyre: { brand, model: null, dimension: null, indices: "96W", season: null },
  });
  const r225: FaurieTyreRes = { ok: true, error: "", consultedAt: "2026-11-28T18:20:00Z", results: [{ articles: [
    a("7711706051", "KLEBER", "225/45 R19 96W B A B 70 DYNAXER HP5", 124.29, 14),
    a("7711700302", "GOOD YEAR", "225/45 R19 96W C A A 69 EAGLE F1 ASYMMETRIC 6 XL", 161.88, 14),
    a("7711644402", "GOOD YEAR", "225/45 R19 96W C B B 71 VECTOR 4SEASONS GEN-2 XL", 161.6, 16),
    a("7711710077", "MICHELIN", "225/45 R19 96W B B B 72 CROSSCLIMATE 3", 172.53, 63),
    a("7711701743", "KLEBER", "225/45 R19 96V C B A 69 QUADRAXER SUV XL", 132.33, 0),
  ] }] };
  const offers = faurieTyreOffers(r225, 2, () => null).offers;
  const slot = (g: { slot: string; supplierRef?: string | null }[], s: string) => g.find((x) => x.slot === s)?.supplierRef ?? null;

  it("mode Faurie : Eagle F1 en haut été (Michelin sans été en stock), Kleber milieu été, milieu 4 saisons vide", () => {
    const g = buildSevenOffers({ offers, brands: cfg, settings, quantity: 2, mounted: { brand: null, model: null, size: "225/45R19", season: null }, required: { size: "225/45R19", load: null, speed: null } });
    expect(slot(g, "haut_ete")).toBe("7711700302");
    expect(slot(g, "milieu_ete")).toBe("7711706051");
    expect(slot(g, "milieu_quatre_saisons")).toBeNull();
    // Haut 4 saisons : marque par défaut du paramétrage (Michelin) prioritaire ; Vector reste accessible en alternative.
    expect(slot(g, "haut_quatre_saisons")).toBe("7711710077");
    const alts = topPriceBrandAlternatives({ offers, brands: cfg, tier: "haut", season: "quatre_saisons", required: { size: "225/45R19", load: null, speed: null } });
    expect(alts.map((o) => o.supplier_ref)).toContain("7711644402");
  });
  it("marque montée « Goodyear » = « GOOD YEAR » pour le remplacement à l'identique", () => {
    const g = buildSevenOffers({ offers, brands: cfg, settings, quantity: 2, mounted: { brand: "Goodyear", model: null, size: "225/45R19", season: "ete" }, required: { size: "225/45R19", load: null, speed: null } });
    expect(g.find((x) => x.kind === "identique")?.brand).toBe("GOOD YEAR");
  });
});
