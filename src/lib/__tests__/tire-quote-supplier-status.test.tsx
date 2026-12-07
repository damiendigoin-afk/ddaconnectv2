import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QuotePreloadSession, type QuoteSnapshot, type SourceReply } from "../tire-quote-preload";
import { TireQuoteSupplierStatus } from "@/components/TireQuoteSupplierStatus";
import type { BrandTierRow, TireOffer } from "../tires";

const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const tire = (id: string, price: number, extra: Partial<TireOffer> = {}): TireOffer => ({
  id, brand: "Michelin", model: "PRIMACY 4", size: "205/55R16", season: "ete", tier: "haut",
  active: true, load_index: "91", speed_index: "V", price_kind: "purchase_ht", purchase_price_ht: price,
  availability: null, supplier_key: "catalogue_local", source: "test", ...extra,
} as TireOffer);
const args: QuoteSnapshot = { size: "205/55R16", load: "91", speed: "V", requestedBrand: null,
  quantity: 2, siteId: "s1", siteCode: "lalinde", engine: { catalog: [], settings: null, packages: [],
    brands: [{ brand: "Michelin", tier: "haut", active: true, is_default: true, sort_order: 1 }] as BrandTierRow[] } };
const CP = "Tarif actuellement indisponible pour cette dimension.";
const label = (m: string) => m === "top_price" ? "Top Prix" : m === "centralepneus" ? "CentralePneus" : m === "districash" ? "Districash" : m;
const html = (s: QuotePreloadSession) => renderToStaticMarkup(<TireQuoteSupplierStatus session={s} label={label} />);
const count = (text: string, needle: string) => text.split(needle).length - 1;

describe("TireQuoteSupplierStatus", () => {
  it("Top Prix ready + CentralePneus down: the failure is rendered once, unrelated warnings are kept once", async () => {
    const fetch = vi.fn(async (mode: string): Promise<SourceReply> => mode === "centralepneus" ? { ok: false, offers: [], warning: CP }
      : mode === "districash" ? { ok: true, offers: [tire("d1", 70), tire("x1", 40, { brand: "Inconnue", tier: null as never })],
        warning: "Districash : 3 pneu(s) lus, écartés des gammes : 1 sans prix." }
      : { ok: true, offers: [], warning: "" });
    const session = new QuotePreloadSession(args, "top_price", fetch, vi.fn());
    session.start(); await tick();
    expect(session.topPriceView.kind).toBe("ready");
    const out = html(session);
    expect(out).toContain('data-state="ready"');
    expect(count(out, CP)).toBe(1);
    expect(out).toContain("CentralePneus : indisponible, aucune offre retenue");
    expect(count(out, "1 sans prix")).toBe(1);
    expect(count(out, "marques non classées (exclues) : INCONNUE")).toBe(1);
    session.cancel();
  });
  it("a truncated-consultation warning of a working source stays visible, without any failure block", async () => {
    const fetch = vi.fn(async (mode: string): Promise<SourceReply> => mode === "centralepneus"
      ? { ok: true, offers: [tire("c1", 80)], warning: "Consultation ete limitée aux 600 pneus les moins chers." } : { ok: true, offers: [], warning: "" });
    const session = new QuotePreloadSession(args, "top_price", fetch, vi.fn());
    session.start(); await tick();
    const out = html(session);
    expect(count(out, "limitée aux 600 pneus")).toBe(1);
    expect(out).not.toContain("other-consultations");
    session.cancel();
  });
  it("menu state of Top Prix is 'Aucune offre' before it is selected, and selecting it changes nothing", async () => {
    const fetch = vi.fn(async (mode: string): Promise<SourceReply> => mode === "centralepneus" ? { ok: false, offers: [], warning: CP } : { ok: true, offers: [], warning: "" });
    const session = new QuotePreloadSession(args, "districash", fetch, vi.fn());
    session.start(); await tick();
    expect(session.selected).toBe("districash");
    expect(session.topPriceView).toMatchObject({ kind: "empty", short: "Aucune offre" });
    expect(html(session)).toContain("Autres consultations — sans effet sur Districash");
    session.select("top_price");
    expect(session.selectedView).toEqual(session.topPriceView);
    const out = html(session);
    expect(out).toContain('data-state="empty"');
    expect(count(out, CP)).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    session.cancel();
  });
});
