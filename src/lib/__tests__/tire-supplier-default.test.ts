import { beforeEach, describe, expect, it, vi } from "vitest";

const allBrands = vi.fn();
const legacy = vi.fn();
const districash = vi.fn();
const faurie = vi.fn();
const supabaseFrom = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: (table: string) => supabaseFrom(table) } }));
vi.mock("@/lib/tire-provider.functions", () => ({
  fetchPublicTireOffersAllBrands: (a: unknown) => allBrands(a),
  fetchPublicTireOffers: (a: unknown) => legacy(a),
}));
vi.mock("@/lib/districash-quote.functions", () => ({ fetchDistricashQuoteRows: (a: unknown) => districash(a) }));
vi.mock("@/lib/faurie.functions", () => ({ fetchFaurieTyreRows: (a: unknown) => faurie(a) }));

import {
  fetchInspectionQuoteSupplier,
  fetchSiteQuoteSupplier,
  parseQuoteSupplierMode,
  quoteTiresWithSupplier,
  saveSiteQuoteSupplier,
  siteQuoteSupplierMode,
} from "@/lib/tire-quotes";

const engine = { settings: null, catalog: [], packages: [], brands: [] } as never;
const args = {
  size: "205/55R16",
  load: "91",
  speed: "V",
  requestedBrand: null,
  quantity: 2,
  engine,
  siteId: "site-castels",
  siteCode: "castillon",
};

beforeEach(() => {
  vi.clearAllMocks();
  allBrands.mockResolvedValue({ ok: true, items: [], error: "", truncated: false, pagesRead: 1 });
  legacy.mockResolvedValue({ ok: true, items: [], error: "", sourceUrl: "u", consultedAt: "2026-11-28T00:00:00Z" });
  districash.mockResolvedValue({ ok: false, rows: [], error: "non configuré", consultedAt: "2026-11-28T00:00:00Z" });
  faurie.mockResolvedValue({ ok: false, results: [], error: "test sans catalogue", consultedAt: "2026-11-28T00:00:00Z" });
});

describe("Fournisseur pneus par défaut par site", () => {
  it("conserve les trois choix précédents et leur repli historique", () => {
    expect(parseQuoteSupplierMode("centralepneus")).toBe("centralepneus");
    expect(parseQuoteSupplierMode("catalogue_local")).toBe("catalogue_local");
    expect(parseQuoteSupplierMode("districash")).toBe("districash");
    expect(parseQuoteSupplierMode(null)).toBe("centralepneus");
    expect(parseQuoteSupplierMode("ancienne_valeur")).toBe("centralepneus");
  });

  it("accepte les deux nouvelles valeurs enregistrées", () => {
    expect(parseQuoteSupplierMode("faurie")).toBe("faurie");
    expect(parseQuoteSupplierMode("top_price")).toBe("top_price");
  });

  it("réserve le défaut Faurie à Castels, sans reprendre un compte Lalinde", () => {
    expect(siteQuoteSupplierMode("faurie", "castillon")).toBe("faurie");
    expect(siteQuoteSupplierMode("faurie", "dda")).toBe("centralepneus");
  });

  it("le défaut Top prix appelle réellement le moteur Top prix existant", async () => {
    const result = await quoteTiresWithSupplier({ ...args, supplier: "top_price", siteCode: "dda" });
    expect(allBrands).toHaveBeenCalledTimes(2);
    expect(legacy).toHaveBeenCalledTimes(1);
    expect(result.grid).toHaveLength(6);
    expect(faurie).not.toHaveBeenCalled();
  });

  it("le défaut Faurie appelle la recherche dimension avec le site Castels", async () => {
    await quoteTiresWithSupplier({ ...args, supplier: "faurie" });
    expect(faurie).toHaveBeenCalledWith({ data: { siteId: "site-castels", width: "205", height: "55", diameter: "16" } });
    expect(allBrands).not.toHaveBeenCalled();
  });

  it("refuse Faurie hors Castels avant tout appel fournisseur", async () => {
    await expect(quoteTiresWithSupplier({ ...args, supplier: "faurie", siteId: "site-lalinde", siteCode: "dda" }))
      .rejects.toThrow("Faurie est réservé à Castels.");
    expect(faurie).not.toHaveBeenCalled();
  });

  it("Top prix à Castels conserve Faurie comme source supplémentaire", async () => {
    await quoteTiresWithSupplier({ ...args, supplier: "top_price" });
    expect(faurie).toHaveBeenCalledTimes(1);
    expect(allBrands).toHaveBeenCalledTimes(2);
  });

  it("enregistre Top prix puis relit exactement ce défaut", async () => {
    const upsert = vi.fn().mockResolvedValue({ error: null });
    supabaseFrom.mockReturnValue({ upsert });
    await saveSiteQuoteSupplier({ siteId: "site-castels", siteCode: "castillon", supplier: "top_price" });
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({ site_id: "site-castels", default_supplier: "top_price" }),
      { onConflict: "site_id" },
    );

    const maybeSingle = vi.fn().mockResolvedValue({ data: { default_supplier: "top_price" }, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    supabaseFrom.mockReturnValue({ select });
    await expect(fetchSiteQuoteSupplier("site-castels", "castillon")).resolves.toBe("top_price");
  });

  it("refuse l'enregistrement du défaut Faurie à Lalinde avant toute écriture", async () => {
    await expect(saveSiteQuoteSupplier({ siteId: "site-lalinde", siteCode: "dda", supplier: "faurie" }))
      .rejects.toThrow("Faurie est réservé à Castels.");
    expect(supabaseFrom).not.toHaveBeenCalled();
  });

  it("résout le chiffrage automatique depuis le site du tour et son défaut asynchrone", async () => {
    supabaseFrom.mockImplementation((table: string) => {
      const row = table === "vehicle_inspections"
        ? { site_id: "site-castels" }
        : table === "sites"
          ? { code: "castillon" }
          : { default_supplier: "top_price" };
      const maybeSingle = vi.fn().mockResolvedValue({ data: row, error: null });
      const eq = vi.fn().mockReturnValue({ maybeSingle });
      return { select: vi.fn().mockReturnValue({ eq }) };
    });
    await expect(fetchInspectionQuoteSupplier("tour-1")).resolves.toEqual({
      siteId: "site-castels",
      siteCode: "castillon",
      supplier: "top_price",
    });
  });
});
