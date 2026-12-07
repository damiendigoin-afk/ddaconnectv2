/** Tarif de référence par EAN exact (devis pneus interne) : rattachement strict, couverture honnête, mêmes valeurs partout. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { TireQuoteDocument } from "@/components/TireQuoteDocument";
import { districashRowsToOffers, parseDistricashSearch, quotableDistricashRows } from "@/lib/districash";
import { discountNote, offerDiscount, offerDiscountStatus, REFERENCE_UNAVAILABLE_LABEL } from "@/lib/tire-quote-display";
import { buildTireQuotePdf, type TireQuotePdfHeader } from "@/lib/tire-quote-pdf";
import { QuotePreloadSession, type QuoteSnapshot, type SourceReply } from "@/lib/tire-quote-preload";
import { fetchProductEans } from "@/lib/tire-provider.server";
import { buildReferenceIndex, centralePneusProduct, districashEanReferences, eanFromProductPage, validEan13 } from "@/lib/tire-reference";
import { adjustOfferMargin, topPriceSlotWith, type BrandTierRow, type SevenOffer, type TireOffer } from "@/lib/tires";

const MICHELIN = "3528708717329"; // EAN réels relevés sur les fiches publiques le 07/12/2026
const KLEBER = "3528704916504";
const OTHER = "3528700000016";
const P = "https://www.centralepneus.fr/pneu-auto";
const URL_M = `${P}/michelin/primacy-4/205-55-r16-91v-111`;
const URL_K = `${P}/kleber/dynaxer-hp5/205-55-r16-91h-1899957`;
const URL_X = `${P}/michelin/e-primacy/205-55-r16-91v-333`;
// Même structure que les fiches réelles : canonique, bloc Product (sku + gtin13), événement view_item à un article.
const page = (id: string, ...eans: string[]) => `<link rel="canonical" href="${P}/kleber/dynaxer-hp5/205-55-r16-91h-${id}"/>`
  + `<div class="product-layout" itemtype="https://schema.org/Product" itemscope><meta itemprop="sku" content="tyre${id}"/>`
  + eans.map((e) => `<div>EAN</div><div itemprop="gtin13">${e}</div>`).join("") + "</div>"
  + `<script>dataLayer.push({"event":"view_item","ecommerce":{"currency":"EUR","value":52.99,"items":[{"item_category2":"V","item_id":"tyre${id}","price":52.99,"index":0}]}})</script>`;
const listed = (...ids: string[]) => `<script>dataLayer.push({"event":"view_item_list","ecommerce":{"items":[${ids.map((i) => `{"item_id":"tyre${i}"}`).join(",")}]}})</script>`;
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const deferred = <T,>() => { let resolve: (v: T) => void = () => {}; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; };

const sold = (unitSellHt: number, referenceUnitHt: number | null, referenceSource: string | null, extra: Partial<SevenOffer> = {}): SevenOffer => ({
  slot: "haut_ete", kind: "gamme", title: "Haut de gamme été", tier: "haut", season: "ete", available: true, unavailableReason: "",
  brand: "MICHELIN", model: "PRIMACY 5", size: "205/55R16", loadIndex: "91", speedIndex: "V", quantity: 2, unitSourceHt: 80, marginHt: unitSellHt - 80,
  unitSellHt, tiresHt: unitSellHt * 2, tiresTtc: unitSellHt * 2.4, mountLabel: null, mountTtc: null, totalHt: unitSellHt * 2, totalVat: unitSellHt * 0.4,
  totalTtc: unitSellHt * 2.4, availability: "Disponible", compatibility: "compatible", compatibilityMessage: "Compatible", supplier: "faurie",
  supplierRef: "R", consultedAt: "2026-12-07", offerId: "o", referenceUnitHt, referenceSource, ...extra,
});

describe("formule de remise : (1 − vente HT / référence HT) × 100, un pneu, hors montage", () => {
  it("Faurie réel (devis 6f77d52d) : quatre références distinctes, 19,6 % légitime sur chacune", () => {
    const rows: [number, number][] = [[123, 98.89], [124.5, 100.1], [97, 77.99], [100.5, 80.81]];
    expect(rows.map(([ref, sell]) => offerDiscount(sold(sell, ref, "tarif catalogue Faurie AutoConnect"))?.pct)).toEqual([19.6, 19.6, 19.6, 19.6]);
  });
  it("Districash réel 12,9 % ; taux propres à chaque référence ; recalcul après levier sans changer la référence", () => {
    const bridgestone = sold(296.64, 340.5, "tarif de vente public Districash", { unitSourceHt: 247.2, marginHt: 49.44 });
    expect(offerDiscount(bridgestone)).toMatchObject({ pct: 12.9, label: "Remise de 12,9 %", referenceTtc: 408.6 });
    expect(offerDiscount(sold(69.3, 100, "tarif de vente public Districash"))?.pct).toBe(30.7);
    const raised = adjustOfferMargin(bridgestone, 50);
    expect(raised.referenceUnitHt).toBe(340.5);
    expect(raised.unitSellHt).toBe(321.36);
    expect(offerDiscount(raised)?.pct).toBe(5.6);
  });
  it("référence absente => non calculable ; vente ≥ référence => aucune remise annoncée, référence claire", () => {
    expect(offerDiscountStatus(sold(90, null, null))).toEqual({ kind: "unavailable", label: REFERENCE_UNAVAILABLE_LABEL });
    expect(offerDiscountStatus(sold(100, 100, "tarif public Districash"))).toEqual({ kind: "none", label: "Sans remise sur le tarif de référence", referenceTtc: 120, source: "tarif public Districash" });
    expect(offerDiscountStatus(sold(110, 100, "tarif public Districash"))?.kind).toBe("none");
    expect(offerDiscount(sold(110, 100, "tarif public Districash"))).toBeNull();
    expect(offerDiscountStatus(sold(90, null, null, { available: false }))).toBeNull();
  });
  it("ancien devis CentralePneus (référence = prix d'achat public) : jamais présenté comme tarif de référence", () => {
    const legacy = sold(64.91, 54.09, "prix public CentralePneus", { supplier: "centralepneus" });
    expect(offerDiscountStatus(legacy)).toEqual({ kind: "unavailable", label: REFERENCE_UNAVAILABLE_LABEL });
    expect(discountNote([legacy])).toBeNull();
    expect(legacy.referenceUnitHt).toBe(54.09); // archive lue telle quelle, non modifiée
  });
});

describe("identité EAN exacte", () => {
  it("EAN à 13 chiffres et clé valide uniquement ; les deux EAN réels de l'audit sont valides", () => {
    expect([MICHELIN, KLEBER, OTHER].every(validEan13)).toBe(true);
    expect(["3528708717320", "352870871732", "35287087173291", "", null, 3528708717329].some(validEan13)).toBe(false);
  });
  it("fiche CentralePneus : https, hôte et chemin produit exacts ; tout le reste est refusé", () => {
    expect(centralePneusProduct(URL_K)).toEqual({ url: URL_K, id: "1899957" });
    expect(centralePneusProduct(`${P}/michelin/primacy-3/205-55-r16-91w-753132`)?.id).toBe("753132");
    for (const bad of [URL_K.replace("https", "http"), URL_K.replace("www.", "evil."), `${URL_K}?x=1`, `${URL_K}#a`, "https://www.centralepneus.fr/panier",
      "https://www.centralepneus.fr/pneu-auto-205-55-16/", "https://www.centralepneus.fr@evil.fr/pneu-auto/a/b/c-1", null, ""]) expect(centralePneusProduct(bad)).toBeNull();
  });
  it("EAN lu seulement sur la fiche de l'identifiant demandé, avec un seul gtin13 valide", () => {
    expect(eanFromProductPage(page("1899957", KLEBER), "1899957")).toBe(KLEBER);
    expect(eanFromProductPage(page("1899957", KLEBER), "189995")).toBeNull();
    expect(eanFromProductPage(page("1899957", KLEBER, MICHELIN), "1899957")).toBeNull();
    expect(eanFromProductPage(page("1899957", "3528704916505"), "1899957")).toBeNull();
    expect(eanFromProductPage(page("1899957"), "1899957")).toBeNull();
  });
  it("produit demandé seulement dans les recommandations d'une AUTRE fiche : le GTIN du produit principal est refusé", () => {
    const wrong = page("753132", MICHELIN) + listed("1899957", "1397390"); // fiche d'un autre modèle, seul GTIN = le sien
    expect(eanFromProductPage(wrong, "753132")).toBe(MICHELIN);
    expect(eanFromProductPage(wrong, "1899957")).toBeNull();
    const good = page("1899957", KLEBER);
    expect(eanFromProductPage(good + listed("753132"), "1899957")).toBe(KLEBER); // des recommandations ne gênent pas la bonne fiche
    // Chaque preuve est nécessaire : canonique, bloc Product unique, sku, view_item principal, GTIN dans le bloc.
    expect(eanFromProductPage(good.replace("-1899957\"/>", "-753132\"/>"), "1899957")).toBeNull();
    expect(eanFromProductPage(good.replace(/<link[^>]*>/, ""), "1899957")).toBeNull();
    expect(eanFromProductPage(good.replace('content="tyre1899957"', 'content="tyre753132"'), "1899957")).toBeNull();
    expect(eanFromProductPage(good + '<div itemtype="https://schema.org/Product"></div>', "1899957")).toBeNull();
    expect(eanFromProductPage(good.replace('"event":"view_item"', '"event":"view_item_list"'), "1899957")).toBeNull();
    expect(eanFromProductPage(good.replace('"item_id":"tyre1899957"', '"item_id":"tyre753132"'), "1899957")).toBeNull();
    expect(eanFromProductPage(good.replace("}]}})", '},{"item_id":"tyre753132"}]}})'), "1899957")).toBeNull();
    expect(eanFromProductPage(`<div itemprop="gtin13">${KLEBER}</div>` + good.replace(/<div>EAN<\/div><div itemprop="gtin13">\d+<\/div>/, ""), "1899957")).toBeNull();
  });
  const row = (attrs: string, dispo = "ag") => `<tr class="ARTICLE ARTICLE_CONTENT" ${attrs} data-dispo-type="${dispo}"><td>a</td><td>b</td></tr>`;
  const line = (ean: string, label: string, vente: string, dispo?: string) =>
    row(`data-filtremarques="MICHELIN" data-filtrelibelle="${label}" data-filtrecodearticle="C${ean.slice(-3)}" data-ean="${ean}" data-filtreprixvente="${vente}" data-filtreprixachat="60.00"`, dispo);
  it("tarif Districash conservé par EAN même pour une ligne indisponible, sans rendre cette ligne proposable", () => {
    const rows = parseDistricashSearch(line(MICHELIN, "MICHELIN PRIMACY 4 205/55 R16 91V", "112.50", "none") + line(KLEBER, "KLEBER DYNAXER HP5 205/55 R16 91H", "88.00")
      + line("123", "SANS EAN 205/55 R16 91V", "70.00"));
    expect(quotableDistricashRows(rows).map((r) => r.ean)).toEqual([KLEBER, "123"]);
    expect(districashEanReferences(rows)).toEqual([
      { ean: MICHELIN, referenceHt: 112.5, size: "205/55R16", load: "91", speed: "V" },
      { ean: KLEBER, referenceHt: 88, size: "205/55R16", load: "91", speed: "H" }]);
    const offers = districashRowsToOffers(rows, () => "haut", "2026-12-07T10:00:00Z") as unknown as { ean: string; reference_price_ht: number }[];
    expect(offers.map((o) => [o.ean, o.reference_price_ht])).toEqual([[KLEBER, 88], ["123", 70]]); // référence propre de la ligne, inchangée
  });
  it("même EAN décrit différemment (tarif, dimension, charge ou vitesse) : conflit dans les deux ordres ; répétition identique acceptée", () => {
    const ref = (ean: string, referenceHt: number, extra: Partial<{ size: string | null; load: string | null; speed: string | null }> = {}) =>
      ({ ean, referenceHt, size: "205/55R16", load: "91", speed: "V", ...extra });
    const index = buildReferenceIndex([ref(MICHELIN, 112.5), ref(KLEBER, 88), ref(MICHELIN, 115), ref(KLEBER, 88)]);
    expect(index.get(MICHELIN)).toBe("conflict");
    expect(index.get(KLEBER)).toMatchObject({ referenceHt: 88 });
    const base = ref(OTHER, 100);
    for (const other of [ref(OTHER, 100, { load: "94" }), ref(OTHER, 100, { speed: "W" }), ref(OTHER, 100, { size: "205/60R16" }), ref(OTHER, 101),
      ref(OTHER, 100, { load: null }), ref(OTHER, 100, { speed: null })]) {
      expect(buildReferenceIndex([base, other]).get(OTHER)).toBe("conflict");
      expect(buildReferenceIndex([other, base]).get(OTHER)).toBe("conflict");
      expect(buildReferenceIndex([base, base, other, base]).get(OTHER)).toBe("conflict");
    }
    expect(buildReferenceIndex([base, ref(OTHER, 100, { size: "205/55 ZR16", speed: "v" })]).get(OTHER)).toMatchObject({ referenceHt: 100 }); // même article, écriture différente
  });
});

const cp = (id: string, url: string, ttc: number, extra: Partial<TireOffer> = {}): TireOffer => ({
  id: `centralepneus:${id}`, brand: "Michelin", model: `MODELE ${id}`, size: "205/55R16", season: "ete", tier: "haut", active: true, load_index: "91",
  speed_index: "V", price_kind: "public_ttc", purchase_price_ht: ttc, availability: "En stock", supplier_key: "centralepneus", supplier_ref: `tyre${id}`,
  source: "CentralePneus", product_url: url, ...extra } as unknown as TireOffer);
const snapshot: QuoteSnapshot = { size: "205/55R16", load: "91", speed: "V", requestedBrand: null, quantity: 2, siteId: "site-a", siteCode: "dda",
  engine: { catalog: [], packages: [], settings: { margin_pct: 20, min_margin_ht: 0, tire_mount_price_ht: 0 } as never,
    brands: [{ brand: "Michelin", tier: "haut", active: true, is_default: true, sort_order: 1 }] as BrandTierRow[] } };
const ref = (ean: string, referenceHt: number, extra: object = {}) => ({ ean, referenceHt, size: "205/55R16", load: "91", speed: "V", ...extra });
type Replies = Partial<Record<string, SourceReply | Promise<SourceReply>>>;
const source = (replies: Replies) => vi.fn(async (mode: string) => replies[mode] ?? { ok: true, offers: [], warning: "" });
const haut = (s: QuotePreloadSession) => s.result?.grid.find((o) => o.slot === "haut_ete");

describe("devis interne : rattachement CentralePneus ↔ tarif public Districash", () => {
  afterEach(() => vi.useRealTimers());
  it("EAN exact, sources reçues dans un ordre différent ; enregistrement suspendu tant que la vérification est en cours", async () => {
    const dc = deferred<SourceReply>(), eans = deferred<Record<string, string | null>>();
    const read = vi.fn(() => eans.promise);
    const changed = vi.fn();
    const session = new QuotePreloadSession(snapshot, "centralepneus",
      source({ centralepneus: { ok: true, offers: [cp("111", URL_M, 96)], warning: "" }, districash: dc.promise }), changed, 60_000, read);
    session.start(); await tick();
    expect(haut(session)).toMatchObject({ unitSourceHt: 80, unitSellHt: 96, referenceUnitHt: null }); // prix affiché sans attendre
    expect([session.referencePending, session.canSave, read.mock.calls.length]).toEqual([true, false, 0]);
    dc.resolve({ ok: true, offers: [], warning: "", references: [ref(KLEBER, 88), ref(MICHELIN, 112.5)] }); await tick();
    expect(read).toHaveBeenCalledWith([URL_M]);
    expect(session.canSave).toBe(false);
    eans.resolve({ [URL_M]: MICHELIN }); await tick();
    const offer = haut(session)!;
    expect(offer).toMatchObject({ ean: MICHELIN, referenceUnitHt: 112.5, referenceSource: "tarif public Districash", unitSourceHt: 80, unitSellHt: 96 });
    expect(offerDiscount(offer)).toMatchObject({ pct: 14.7, referenceTtc: 135 });
    expect([session.referencePending, session.canSave]).toEqual([false, true]);
    // Bascules : aucune relecture de fiche ni de fournisseur.
    const stable = session.result;
    session.select("top_price"); session.select("districash"); session.select("centralepneus");
    expect(session.result).toBe(stable);
    expect(read).toHaveBeenCalledTimes(1);
    session.select("top_price");
    expect(haut(session)).toMatchObject({ ean: MICHELIN, referenceUnitHt: 112.5 }); // Top Prix : même référence pour la même fiche
    expect(read).toHaveBeenCalledTimes(1);
    session.cancel();
  });
  it("rotation : seule la nouvelle fiche est lue, jamais une nouvelle recherche fournisseur", async () => {
    const read = vi.fn(async (urls: string[]) => Object.fromEntries(urls.map((u) => [u, u === URL_M ? MICHELIN : OTHER])));
    const fetch = source({ centralepneus: { ok: true, offers: [cp("111", URL_M, 96), cp("333", URL_X, 108)], warning: "" },
      districash: { ok: true, offers: [], warning: "", references: [ref(MICHELIN, 112.5), ref(OTHER, 99)] } });
    const session = new QuotePreloadSession(snapshot, "centralepneus", fetch, vi.fn(), 60_000, read);
    session.start(); await tick();
    const result = session.result!;
    const slot = haut(session)!;
    session.replace({ ...result, grid: result.grid.map((g) => g.slot === "haut_ete" ? topPriceSlotWith(slot, cp("333", URL_X, 108), 2, snapshot.engine.settings, result.required!) : g) });
    expect(session.canSave).toBe(false);
    await tick();
    expect(read.mock.calls).toEqual([[[URL_M]], [[URL_X]]]);
    // Vente 108 € HT ≥ tarif 99 € : aucune remise annoncée, référence imprimée.
    expect(haut(session)).toMatchObject({ ean: OTHER, referenceUnitHt: 99, unitSellHt: 108 });
    expect(offerDiscountStatus(haut(session)!)?.kind).toBe("none");
    expect(fetch).toHaveBeenCalledTimes(3);
    session.cancel();
  });
  it("refus : EAN absent, indices différents, tarifs contradictoires, fiche illisible — jamais de rapprochement voisin", async () => {
    const cases: [ReturnType<typeof ref>[], string | null, string, string | null][] = [
      [[ref(KLEBER, 88)], MICHELIN, "EAN absent des tarifs Districash lus", MICHELIN],
      [[ref(MICHELIN, 112.5, { load: "94" })], MICHELIN, "article Districash différent pour cet EAN", MICHELIN],
      [[ref(MICHELIN, 112.5, { size: "205/55R17" })], MICHELIN, "article Districash différent pour cet EAN", MICHELIN],
      [[ref(MICHELIN, 112.5), ref(MICHELIN, 118)], MICHELIN, "tarifs Districash contradictoires pour cet EAN", MICHELIN],
      [[ref(MICHELIN, 112.5)], null, "EAN non lu sur la fiche", null],
    ];
    for (const [references, ean, note, saved] of cases) {
      const session = new QuotePreloadSession(snapshot, "centralepneus", source({ centralepneus: { ok: true, offers: [cp("111", URL_M, 96)], warning: "" },
        districash: { ok: true, offers: [], warning: "", references } }), vi.fn(), 60_000, async () => ({ [URL_M]: ean }));
      session.start(); await tick();
      expect(haut(session)).toMatchObject({ referenceUnitHt: null, referenceSource: null, referenceNote: note, ean: saved, unitSellHt: 96 });
      expect(offerDiscountStatus(haut(session)!)).toEqual({ kind: "unavailable", label: REFERENCE_UNAVAILABLE_LABEL });
      expect(session.canSave).toBe(true);
      session.cancel();
    }
  });
  it("Districash en panne, hors délai ou sans tarif : aucune fiche lue, remise non calculable, devis enregistrable", async () => {
    for (const dc of [{ ok: false, offers: [], warning: "Districash injoignable" }, { ok: true, offers: [], warning: "", references: [] }] as SourceReply[]) {
      const read = vi.fn();
      const session = new QuotePreloadSession(snapshot, "centralepneus", source({ centralepneus: { ok: true, offers: [cp("111", URL_M, 96)], warning: "" }, districash: dc }), vi.fn(), 60_000, read);
      session.start(); await tick();
      expect(read).not.toHaveBeenCalled();
      expect(haut(session)).toMatchObject({ referenceUnitHt: null, referenceNote: "aucun tarif Districash lu pour cette recherche" });
      expect(session.canSave).toBe(true);
      session.cancel();
    }
    vi.useFakeTimers();
    const read = vi.fn();
    const session = new QuotePreloadSession(snapshot, "centralepneus", source({ centralepneus: { ok: true, offers: [cp("111", URL_M, 96)], warning: "" },
      districash: new Promise<SourceReply>(() => {}) }), vi.fn(), 1_000, read);
    session.start(); await tick();
    expect(session.canSave).toBe(false);
    await vi.advanceTimersByTimeAsync(1_001);
    expect([session.canSave, read.mock.calls.length, haut(session)?.referenceUnitHt]).toEqual([true, 0, null]);
    session.cancel();
  });
  it("lecture d'EAN en échec ou sans réponse : une seule tentative, puis non calculable", async () => {
    vi.useFakeTimers();
    const replies = { centralepneus: { ok: true, offers: [cp("111", URL_M, 96)], warning: "" }, districash: { ok: true, offers: [], warning: "", references: [ref(MICHELIN, 112.5)] } };
    const failing = vi.fn(async () => { throw new Error("réseau"); });
    const a = new QuotePreloadSession(snapshot, "centralepneus", source(replies), vi.fn(), 60_000, failing);
    a.start(); await tick();
    a.select("top_price"); a.select("centralepneus"); await tick();
    expect([failing.mock.calls.length, a.canSave, haut(a)?.referenceNote]).toEqual([1, true, "EAN non lu sur la fiche"]);
    a.cancel();
    const silent = vi.fn(() => new Promise<Record<string, string | null>>(() => {}));
    const b = new QuotePreloadSession(snapshot, "centralepneus", source(replies), vi.fn(), 60_000, silent);
    b.start(); await tick();
    expect(b.canSave).toBe(false);
    await vi.advanceTimersByTimeAsync(30_001);
    expect([silent.mock.calls.length, b.canSave, haut(b)?.referenceNote]).toEqual([1, true, "EAN non lu sur la fiche"]);
    b.cancel();
  });
  it("site ou critères changés : la réponse tardive de l'ancienne recherche n'est jamais appliquée", async () => {
    const eans = deferred<Record<string, string | null>>();
    const changed = vi.fn();
    const old = new QuotePreloadSession(snapshot, "centralepneus", source({ centralepneus: { ok: true, offers: [cp("111", URL_M, 96)], warning: "" },
      districash: { ok: true, offers: [], warning: "", references: [ref(MICHELIN, 112.5)] } }), changed, 60_000, () => eans.promise);
    old.start(); await tick();
    old.cancel();
    const calls = changed.mock.calls.length;
    // Autre site : ses propres tarifs Districash, jamais ceux de l'ancienne session.
    const next = new QuotePreloadSession({ ...snapshot, siteId: "site-b" }, "centralepneus", source({ centralepneus: { ok: true, offers: [cp("111", URL_M, 96)], warning: "" },
      districash: { ok: true, offers: [], warning: "", references: [ref(MICHELIN, 130)] } }), vi.fn(), 60_000, async () => ({ [URL_M]: MICHELIN }));
    next.start(); await tick();
    eans.resolve({ [URL_M]: MICHELIN }); await tick();
    expect(haut(old)?.referenceUnitHt ?? null).toBeNull();
    expect(changed.mock.calls.length).toBe(calls);
    expect(haut(next)?.referenceUnitHt).toBe(130);
    next.cancel();
  });
});

describe("lecture publique bornée des fiches", () => {
  it("fiches validées seulement, 8 au plus, 2 à la fois, une tentative ; fiche ambiguë ou en échec => null", async () => {
    let active = 0, peak = 0;
    const get = vi.fn(async (url: string) => {
      active += 1; peak = Math.max(peak, active); await Promise.resolve(); active -= 1;
      if (url === URL_M) return page("111", MICHELIN);
      if (url === URL_K) return page("1899957", KLEBER, MICHELIN);
      return null;
    });
    const extra = Array.from({ length: 9 }, (_, i) => `${P}/marque/modele/205-55-r16-91v-9${i}00`);
    const out = await fetchProductEans([URL_M, URL_M, URL_K, "https://evil.fr/pneu-auto/a/b/c-1", `${URL_M}?q=1`, ...extra], get);
    expect(out[URL_M]).toBe(MICHELIN);
    expect(out[URL_K]).toBeNull();
    expect(get).toHaveBeenCalledTimes(8);
    expect(peak).toBeLessThanOrEqual(2);
    expect(get.mock.calls.every(([u]) => centralePneusProduct(u) !== null)).toBe(true);
    expect(Object.keys(out).some((u) => u.includes("evil") || u.includes("?"))).toBe(false);
  });
});

describe("documents : mêmes valeurs à l'écran d'impression, dans l'historique et le PDF, sans réseau", () => {
  const offers = [
    sold(96, 112.5, "tarif public Districash", { slot: "haut_ete", supplier: "centralepneus", ean: MICHELIN }),
    sold(108, 99, "tarif public Districash", { slot: "haut_quatre_saisons", season: "quatre_saisons", title: "Haut de gamme 4 saisons", supplier: "centralepneus" }),
    sold(70, null, null, { slot: "milieu_ete", tier: "milieu", title: "Milieu de gamme été", brand: "KLEBER", supplier: "centralepneus", referenceNote: "EAN non lu sur la fiche" }),
    sold(98.89, 123, "tarif catalogue Faurie AutoConnect", { slot: "milieu_quatre_saisons", tier: "milieu", season: "quatre_saisons", title: "Milieu de gamme 4 saisons" }),
  ];
  const expected = ["Remise de 14,7 %", "Tarif de référence 135,00 € TTC / pneu", "Sans remise sur le tarif de référence", "Tarif de référence 118,80 € TTC / pneu",
    REFERENCE_UNAVAILABLE_LABEL, "Remise de 19,6 %", "Tarif de référence 147,60 € TTC / pneu"];
  const note = "Remise calculée sur le pneu seul, hors montage. Tarif de référence : tarif public Districash ; tarif catalogue Faurie AutoConnect.";
  it("devis archivé relu tel quel (impression / historique)", () => {
    const archived = JSON.parse(JSON.stringify(offers)) as SevenOffer[];
    const text = renderToStaticMarkup(<TireQuoteDocument offers={archived}
      header={{ site: null, siteLabel: "D.D.A.", createdAt: "2026-12-07T10:00:00.000Z", userName: "Damien", size: "205/55R16", quantity: 2, requestedBrand: null, customerName: null, plate: null, vehicleLabel: null, loadIndex: "91", speedIndex: "V" } as never} />)
      .replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
    for (const e of [...expected, note]) expect(text).toContain(e);
    expect(text).not.toContain("EAN non lu"); // la raison interne n'est jamais imprimée
    expect(text.match(/Remise non calculable/g)).toHaveLength(1);
  });
  it("PDF client", async () => {
    const header: TireQuotePdfHeader = { site: null, siteLabel: "D.D.A.", createdAt: "2026-12-07T10:00:00.000Z", userName: "Damien", size: "205/55R16", quantity: 2,
      requestedBrand: null, customerName: null, plate: null, vehicleLabel: null, loadIndex: "91", speedIndex: "V" };
    const fetchSpy = vi.fn(async (_url: unknown) => new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchSpy);
    const bytes = await (await buildTireQuotePdf(header, JSON.parse(JSON.stringify(offers)) as SevenOffer[])).arrayBuffer();
    vi.unstubAllGlobals();
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
    const out: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" "));
    await doc.destroy();
    const text = out.join(" ").replace(/\s+/g, " ");
    for (const e of [...expected, note]) expect(text).toContain(e);
    expect(fetchSpy.mock.calls.every(([u]) => !/centralepneus|districash|faurie/i.test(String(u)))).toBe(true);
  });
});
