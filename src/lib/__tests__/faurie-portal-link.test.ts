import { describe, expect, it, vi } from "vitest";
import { FAURIE_PORTAL_URL, faurieOfferRef, isFaurieOffer, openFaurieAndCopy } from "../faurie-portal-link";

describe("Ouvrir Faurie et copier la référence", () => {
  it("offre Faurie normale : ouvre le portail avant la copie et copie la ref exacte", async () => {
    const calls: string[] = [];
    const open = vi.fn(() => calls.push("open"));
    const writeText = vi.fn(async (t: string) => { calls.push("write:" + t); });
    const offer = { supplier: "faurie", available: true, supplierRef: " 7711700302 " };
    expect(isFaurieOffer(offer)).toBe(true);
    const r = openFaurieAndCopy(faurieOfferRef(offer), { open, writeText });
    expect(open).toHaveBeenCalledWith(FAURIE_PORTAL_URL, "_blank", "noopener,noreferrer");
    expect(calls[0]).toBe("open");
    expect(await r.copy).toEqual({ status: "copied", ref: "7711700302" });
  });

  it("Top Prix : seule l'offre retenue Faurie déclenche le bouton, pas les autres fournisseurs", async () => {
    expect(isFaurieOffer({ supplier: "districash", available: true })).toBe(false);
    expect(isFaurieOffer({ supplier: "centralepneus", available: true })).toBe(false);
    const rotated = { supplier: "faurie", available: true, supplierRef: "7711644402" };
    const r = openFaurieAndCopy(faurieOfferRef(rotated), { open: vi.fn(), writeText: async () => {} });
    expect(await r.copy).toEqual({ status: "copied", ref: "7711644402" });
  });

  it("copie refusée : n'annonce pas de succès, garde la ref", async () => {
    const open = vi.fn();
    const r = openFaurieAndCopy("7711647762", { open, writeText: () => Promise.reject(new Error("denied")) });
    expect(open).toHaveBeenCalledOnce();
    expect(await r.copy).toEqual({ status: "copy_failed", ref: "7711647762" });
    const r2 = openFaurieAndCopy("7711647762", { open, writeText: null });
    expect(await r2.copy).toEqual({ status: "copy_failed", ref: "7711647762" });
  });

  it("ancienne offre sans ref : ouvre le portail, référence indisponible", async () => {
    const open = vi.fn();
    const writeText = vi.fn(async () => {});
    const r = openFaurieAndCopy(faurieOfferRef({ supplierRef: "  " }), { open, writeText });
    expect(open).toHaveBeenCalledOnce();
    expect(writeText).not.toHaveBeenCalled();
    expect(await r.copy).toEqual({ status: "no_ref" });
  });
});
