import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/tire-provider.functions", () => ({ fetchPublicTireOffers: vi.fn(), fetchPublicTireOffersAllBrands: vi.fn() }));
vi.mock("@/lib/districash-quote.functions", () => ({ fetchDistricashQuoteRows: vi.fn() }));
vi.mock("@/lib/faurie.functions", () => ({ fetchFaurieTyreRows: vi.fn() }));
import { QuotePreloadSession, QuoteSelectionWriter, dedupeMessages, quoteModeSnapshot, archivedQuoteMode, eligibleQuoteSources, type QuoteSnapshot, type SourceReply } from "../tire-quote-preload";
import { buildTopPriceFromOffers } from "../tire-top-price-core";
import { collectPreloadedQuoteSource } from "../tire-quotes";
import { fetchPublicTireOffers, fetchPublicTireOffersAllBrands } from "../tire-provider.functions";
import { fetchDistricashQuoteRows } from "../districash-quote.functions";
import { fetchFaurieTyreRows } from "../faurie.functions";
import type { BrandTierRow, TireOffer } from "../tires";

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>(r => { resolve = r; });
  return { promise, resolve };
}
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const tire = (id: string, price: number, extra: Partial<TireOffer> = {}): TireOffer => ({
  id, brand: "Michelin", model: "PRIMACY 4 XL", size: "205/55R16", season: "ete", tier: "haut",
  active: true, load_index: "91", speed_index: "V", price_kind: "purchase_ht", purchase_price_ht: price,
  availability: null, supplier_key: "catalogue_local", source: "test", ...extra,
} as TireOffer);
const args: QuoteSnapshot = { size: "205/55R16", load: "91", speed: "V", requestedBrand: null,
  quantity: 2, siteId: "castels", siteCode: "castillon", engine: { catalog: [], settings: null, packages: [],
    brands: [{ brand: "Michelin", tier: "haut", active: true, is_default: true, sort_order: 1 }] as BrandTierRow[] } };
const reply = (...offers: TireOffer[]): SourceReply => ({ ok: true, offers, warning: "" });
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

describe("Internal quote preload", () => {
  it("starts the selected supplier first and displays it without waiting for a slower source", async () => {
    const slow = deferred<SourceReply>();
    const fetch = vi.fn((mode: string) => mode === "centralepneus" ? slow.promise : Promise.resolve(reply(tire(mode, 80))));
    const session = new QuotePreloadSession(args, "faurie", fetch, vi.fn());
    session.start(); session.start(); await tick();
    expect(fetch.mock.calls[0]?.[0]).toBe("faurie");
    expect(session.settled).toBe(false);
    expect(session.result?.grid.find(o => o.slot === "haut_ete")?.unitSourceHt).toBe(80);
    expect(session.canSave).toBe(true);
    slow.resolve(reply()); await tick(); session.cancel();
  });
  it("switches from memory, retains each mode's alternatives, and never repeats a source", async () => {
    const fetch = vi.fn(async (mode: string) => reply(tire(mode, 90)));
    const session = new QuotePreloadSession(args, "faurie", fetch, vi.fn());
    session.start(); await tick();
    const result = session.result;
    if (!result) throw new Error("missing fixture result");
    const changed = { ...result, grid: result.grid.map(o => ({ ...o, model: "ALTERNATIVE XL" })) };
    session.replace(changed); session.select("centralepneus"); session.select("top_price"); session.select("faurie");
    expect(session.result).toBe(changed);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(new Set(fetch.mock.calls.map(c => c[0])).size).toBe(4);
    expect(session.snapshot).toBe(args);
    session.cancel();
  });
  it("Top Prix ranks the same responses progressively; low indices and unknown seasons remain excluded", async () => {
    const late = deferred<SourceReply>();
    const expensive = tire("local", 90), cheap = tire("faurie", 70);
    const bad = tire("bad", 10, { load_index: "88" }), noSeason = tire("unknown", 5, { season: "" });
    const session = new QuotePreloadSession(args, "top_price", async mode => mode === "faurie" ? late.promise : reply(expensive), vi.fn());
    session.start(); await tick();
    expect(session.canSave).toBe(false);
    expect(session.result?.grid.find(o => o.slot === "haut_ete")?.unitSourceHt).toBe(90);
    late.resolve(reply(cheap, bad, noSeason)); await tick();
    expect(session.canSave).toBe(true);
    expect(session.result?.grid.find(o => o.slot === "haut_ete")?.unitSourceHt).toBe(70);
    expect(session.result?.grid).toEqual(buildTopPriceFromOffers(args, [expensive, cheap, bad, noSeason]).grid);
    expect(session.result?.pool).toHaveLength(4); // de-duplicated by the existing core
    session.cancel();
  });
  it("a failed supplier does not remove other results or retry", async () => {
    const fetch = vi.fn(async (mode: string) => { if (mode === "faurie") throw new Error("Accès refusé"); return reply(tire(mode, 90)); });
    const session = new QuotePreloadSession(args, "top_price", fetch, vi.fn());
    session.start(); await tick();
    expect(session.sources.find(s => s.mode === "faurie")?.status).toBe("unavailable");
    expect(session.result?.grid.some(o => o.available)).toBe(true);
    expect(session.result?.warning).not.toContain("Accès refusé");
    expect(session.otherIssues).toMatchObject([{ mode: "faurie", kind: "failed", message: "Accès refusé", contributes: false }]);
    expect(fetch).toHaveBeenCalledTimes(4);
    session.cancel();
  });
  it("bounds a stalled source and ignores its late answer without retry", async () => {
    vi.useFakeTimers(); const slow = deferred<SourceReply>(); const changed = vi.fn();
    const session = new QuotePreloadSession(args, "faurie", mode => mode === "faurie" ? slow.promise : Promise.resolve(reply()), changed, 100);
    session.start(); await tick(); await vi.advanceTimersByTimeAsync(100);
    expect(session.sources.find(s => s.mode === "faurie")?.status).toBe("unavailable");
    const count = changed.mock.calls.length;
    slow.resolve(reply(tire("late", 10))); await tick();
    expect(changed).toHaveBeenCalledTimes(count); session.cancel();
  });
  it("capture case: selected Districash stays pending while CentralePneus fails; the failure is shown once and apart", async () => {
    const slow = deferred<SourceReply>();
    vi.mocked(fetchPublicTireOffersAllBrands).mockResolvedValue({ ok: false, error: "Tarif actuellement indisponible pour cette dimension.", items: [] } as never);
    vi.mocked(fetchPublicTireOffers).mockResolvedValue({ ok: false, error: "Tarif actuellement indisponible pour cette dimension.", items: [] } as never);
    const fetch = vi.fn((mode: string, snap: QuoteSnapshot) => mode === "districash" ? slow.promise
      : mode === "centralepneus" ? collectPreloadedQuoteSource("centralepneus", snap) : Promise.resolve(reply()));
    const session = new QuotePreloadSession({ ...args, size: "255/45R17", siteCode: "lalinde" }, "districash", fetch, vi.fn());
    session.start(); await tick(); await tick();
    expect(session.selectedView.kind).toBe("pending");
    expect(session.result).toBeNull();
    const others = session.otherIssues;
    expect(others.map(o => o.mode)).toEqual(["centralepneus"]);
    expect(others[0]?.message).toBe("Tarif actuellement indisponible pour cette dimension.");
    // Districash then answers with its own offer: only that offer is attributed to it.
    slow.resolve(reply(tire("d1", 70, { size: "255/45R17", supplier_key: "districash" }))); await tick();
    expect(session.selectedView.kind).toBe("ready");
    expect(session.result?.pool?.map(o => o.id)).toEqual(["d1"]);
    session.select("top_price");
    expect(session.result?.warning).not.toContain("indisponible pour cette dimension");
    expect(session.otherIssues.filter(o => o.mode === "centralepneus")).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(3);
    session.cancel();
  });
  it("keeps distinct errors and merges only identical ones", async () => {
    vi.mocked(fetchPublicTireOffersAllBrands).mockResolvedValueOnce({ ok: false, error: "Tarif actuellement indisponible.", items: [] } as never)
      .mockResolvedValueOnce({ ok: false, error: "Tarif actuellement indisponible pour cette dimension.", items: [] } as never);
    vi.mocked(fetchPublicTireOffers).mockResolvedValue({ ok: false, error: "tarif actuellement  indisponible pour cette dimension.", items: [] } as never);
    const r = await collectPreloadedQuoteSource("centralepneus", args);
    expect(r.ok).toBe(false);
    expect(r.warning).toBe("Tarif actuellement indisponible. Tarif actuellement indisponible pour cette dimension.");
    expect(dedupeMessages(["a", " A ", "", null, "b"])).toEqual(["a", "b"]);
  });
  it("selected supplier: explicit empty, failed and timeout states, never another supplier's offers", async () => {
    vi.useFakeTimers(); const never = deferred<SourceReply>();
    const fetch = vi.fn((mode: string) => mode === "districash" ? never.promise
      : mode === "faurie" ? Promise.reject(new Error("Accès refusé"))
      : mode === "centralepneus" ? Promise.resolve({ ok: true, offers: [], warning: "" })
      : Promise.resolve(reply(tire("local", 60))));
    const session = new QuotePreloadSession(args, "districash", fetch, vi.fn(), 100);
    session.start(); await tick();
    expect(session.selectedView.kind).toBe("pending");
    await vi.advanceTimersByTimeAsync(100);
    expect(session.selectedView).toMatchObject({ kind: "timeout", short: "Délai dépassé" });
    expect(session.result?.grid.some(o => o.available)).toBe(false);
    expect(session.result?.pool).toEqual([]);
    expect(session.canSave).toBe(false);
    never.resolve(reply(tire("late", 10))); await tick();
    expect(session.selectedView.kind).toBe("timeout");
    expect(session.result?.pool).toEqual([]);
    session.select("faurie");
    expect(session.selectedView).toMatchObject({ kind: "failed", message: "Accès refusé" });
    expect(session.otherIssues.map(o => [o.mode, o.kind])).toEqual([["districash", "timeout"]]);
    session.select("centralepneus");
    expect(session.selectedView.kind).toBe("empty");
    session.select("catalogue_local");
    expect(session.selectedView.kind).toBe("ready");
    session.select("top_price");
    expect(session.selectedView.kind).toBe("ready");
    expect(fetch).toHaveBeenCalledTimes(4);
    session.cancel();
  });
  it("ignores old answers when site or criteria change", async () => {
    const slow = deferred<SourceReply>(); const changed = vi.fn();
    const old = new QuotePreloadSession(args, "faurie", () => slow.promise, changed); old.start(); old.cancel();
    const freshArgs = { ...args, size: "195/65R15", siteId: "lalinde", siteCode: "dda" };
    const fetch = vi.fn(async () => reply());
    const fresh = new QuotePreloadSession(freshArgs, "districash", fetch, vi.fn()); fresh.start(); await tick();
    slow.resolve(reply(tire("old", 10))); await tick();
    expect(changed).not.toHaveBeenCalled();
    expect(fresh.snapshot.siteId).toBe("lalinde"); expect(fresh.result?.size).toBe("195/65R15");
    expect(fetch.mock.calls).toHaveLength(3); fresh.cancel();
  });
  it("Faurie is eligible only at Castels and is refused before a foreign-site call", async () => {
    expect(eligibleQuoteSources("castels", "castillon")).toContain("faurie");
    expect(eligibleQuoteSources("lalinde", "dda")).not.toContain("faurie");
    expect(eligibleQuoteSources(null, "castillon")).not.toContain("faurie");
    await expect(collectPreloadedQuoteSource("faurie", { ...args, siteCode: "dda" })).rejects.toThrow("Castels");
    expect(fetchFaurieTyreRows).not.toHaveBeenCalled();
  });
  it("actual internal collectors consult each source once even after Top Prix switching", async () => {
    vi.mocked(fetchPublicTireOffersAllBrands).mockResolvedValue({ ok: true, items: [], error: "", truncated: false, pagesRead: 1 } as never);
    vi.mocked(fetchPublicTireOffers).mockResolvedValue({ ok: true, items: [], error: "" } as never);
    vi.mocked(fetchDistricashQuoteRows).mockResolvedValue({ ok: false, rows: [], error: "absent", consultedAt: "2026-11-28" } as never);
    vi.mocked(fetchFaurieTyreRows).mockResolvedValue({ ok: false, results: [], error: "absent" } as never);
    const session = new QuotePreloadSession(args, "faurie", collectPreloadedQuoteSource, vi.fn()); session.start(); await tick();
    session.select("top_price"); session.select("centralepneus"); session.select("faurie"); await tick();
    expect(fetchFaurieTyreRows).toHaveBeenCalledTimes(1); expect(fetchDistricashQuoteRows).toHaveBeenCalledTimes(1);
    expect(fetchPublicTireOffersAllBrands).toHaveBeenCalledTimes(2); expect(fetchPublicTireOffers).toHaveBeenCalledTimes(1);
    expect(fetchDistricashQuoteRows).toHaveBeenCalledWith({ data: expect.objectContaining({ siteId: "castels", load: null, speed: null, quantity: 2 }) });
    session.cancel();
  });
  it("Districash reply carries its per-EAN public tariffs for the same site and search, even for unavailable rows", async () => {
    const rows = [{ brand: "MICHELIN", label: "MICHELIN PRIMACY 4 205/55 R16 91V", code: "A1", ean: "3528708717329", purchaseHt: 80, referenceHt: 112.5, availability: "indisponible", productUrl: null }];
    vi.mocked(fetchDistricashQuoteRows).mockResolvedValue({ ok: true, rows, error: "", consultedAt: "2026-12-07T10:00:00Z" } as never);
    const reply = await collectPreloadedQuoteSource("districash", args);
    expect(reply.offers).toEqual([]);
    expect(reply.references).toEqual([{ ean: "3528708717329", referenceHt: 112.5, size: "205/55R16", load: "91", speed: "V" }]);
    expect(fetchDistricashQuoteRows).toHaveBeenCalledTimes(1);
    expect(fetchDistricashQuoteRows).toHaveBeenCalledWith({ data: expect.objectContaining({ siteId: "castels", quantity: 2 }) });
  });
});

describe("Selection persistence without business writes", () => {
  it("archives the selected mode without changing offers/prices and accepts old snapshots", () => {
    const original = buildTopPriceFromOffers(args, [tire("faurie", 70)]).grid;
    const saved = quoteModeSnapshot(original, "top_price");
    expect(archivedQuoteMode(saved)).toBe("top_price");
    expect(saved.map(o => o.totalTtc)).toEqual(original.map(o => o.totalTtc));
    expect(archivedQuoteMode(original)).toBeNull();
    expect(archivedQuoteMode([])).toBeNull();
  });
  it("never writes merely because sources preload", async () => {
    const create = vi.fn(async () => "id");
    const writer = new QuoteSelectionWriter(create, vi.fn(), vi.fn(), vi.fn());
    const session = new QuotePreloadSession(args, "faurie", async () => reply(), vi.fn());
    session.start(); await tick(); session.select("top_price"); await tick();
    expect(create).not.toHaveBeenCalled(); session.cancel(); writer.cancel();
  });
  it("creates once then serializes/coalesces switches, customer changes and margin", async () => {
    type Selection = { mode: string; customer: string; margin: number };
    const first = deferred<string | null>(); const create = vi.fn(() => first.promise); const update = vi.fn(async () => {});
    const writer = new QuoteSelectionWriter<Selection>(create, update, vi.fn(), vi.fn());
    writer.enqueue({ mode: "faurie", customer: "", margin: 0 });
    writer.enqueue({ mode: "centralepneus", customer: "Damien", margin: 2 });
    writer.enqueue({ mode: "top_price", customer: "Repère final", margin: 3 });
    expect(update).not.toHaveBeenCalled(); first.resolve("single-id"); await writer.flush();
    expect(create).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledWith("single-id", { mode: "top_price", customer: "Repère final", margin: 3 });
  });
  it("cannot attach a previous creation to the new submission/site", async () => {
    const first = deferred<string | null>(); const saved = vi.fn(); const update = vi.fn(async () => {});
    const writer = new QuoteSelectionWriter<string>(() => first.promise, update, saved, vi.fn());
    writer.enqueue("old"); writer.enqueue("pending"); writer.cancel(); first.resolve("old-id"); await writer.flush();
    expect(saved).not.toHaveBeenCalled(); expect(update).not.toHaveBeenCalled();
  });
  it("never retries an uncertain insert, preventing duplicate quotes", async () => {
    const create = vi.fn(async () => { throw new Error("réponse perdue"); }); const failed = vi.fn();
    const writer = new QuoteSelectionWriter<string>(create, vi.fn(), vi.fn(), failed);
    writer.enqueue("first"); await writer.flush(); writer.enqueue("later"); await writer.flush();
    expect(create).toHaveBeenCalledTimes(1); expect(failed).toHaveBeenCalledTimes(2);
  });
});