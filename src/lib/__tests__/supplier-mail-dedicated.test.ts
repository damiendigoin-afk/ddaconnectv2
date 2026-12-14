import { describe, expect, it } from "vitest";
import { dedicatedBlSiteCodes, effectiveMailSite, isDeliveryNoteMail, isDocumentMail, mailSiteConflict, operationalMails, supplierMailPrefilter } from "@/lib/supplier-mail-filter";

const sites = [{ id: "CAS", code: "castillon" }, { id: "LAL", code: "dda" }];
const now = new Date("2026-12-14T12:00:00Z");
const mail = (over: Record<string, unknown> = {}) => ({
  sent_at: "2026-12-14T08:00:00Z", from_address: "noreply@fournisseur.fr", to_addresses: ["bl@dda-lalinde.fr"], cc_addresses: [] as string[],
  subject: "Vos documents du jour", triage_status: "a_qualifier", site_id: null as string | null, files: ["APV_20261214_930001.pdf"], ...over,
});
const castillon = (over: Record<string, unknown> = {}) => mail({ to_addresses: ["bl@garagecastillon.fr"], ...over });

describe("adresse BL dédiée par garage", () => {
  it("Lalinde : reconnu dans le préfiltre, comme document et comme BL, même sans mot BL dans l'objet", () => {
    const pre = supplierMailPrefilter();
    expect(pre).toContain('to_addresses.cs.{"bl@dda-lalinde.fr"}');
    expect(pre).toContain('cc_addresses.cs.{"bl@dda-lalinde.fr"}');
    expect(isDocumentMail(mail())).toBe(true);
    expect(isDeliveryNoteMail(mail())).toBe(true);
    expect(isDeliveryNoteMail(mail({ to_addresses: ["sandra@dda-lalinde.fr"], cc_addresses: [" BL@DDA-Lalinde.fr "] }))).toBe(true);
  });
  it("Castillon : non-régression", () => {
    const pre = supplierMailPrefilter();
    expect(pre).toContain('to_addresses.cs.{"bl@garagecastillon.fr"}');
    expect(isDeliveryNoteMail(castillon())).toBe(true);
    expect(effectiveMailSite(castillon(), sites)).toBe("CAS");
  });
  it("sans adresse dédiée ni indice BL : pas un BL", () => {
    expect(isDeliveryNoteMail(mail({ to_addresses: ["sandra@dda-lalinde.fr"] }))).toBe(false);
  });
  it("facture, avoir, relevé explicites : hors flux BL, sauf indice BL explicite", () => {
    expect(isDeliveryNoteMail(mail({ subject: "Votre original de Facture" }))).toBe(false);
    expect(isDeliveryNoteMail(mail({ subject: "Avoir n° 4411" }))).toBe(false);
    expect(isDeliveryNoteMail(mail({ subject: "Relevé de compte" }))).toBe(false);
    expect(isDocumentMail(mail({ subject: "Votre original de Facture" }))).toBe(true);
    expect(isDeliveryNoteMail(mail({ subject: "Facture 12", files: ["BL_778.pdf"] }))).toBe(true);
  });
  it("affectation stricte : l'adresse dédiée décide, quel que soit le domaine des autres adresses", () => {
    expect(effectiveMailSite(mail(), sites)).toBe("LAL");
    expect(effectiveMailSite(mail({ from_address: "magasin@garagecastillon.fr", cc_addresses: ["contact@garagecastillon.fr"] }), sites)).toBe("LAL");
    expect(effectiveMailSite(castillon({ cc_addresses: ["sandra@dda-lalinde.fr"] }), sites)).toBe("CAS");
  });
  it("les deux adresses dédiées : ambigu, aucun site, conflit signalé", () => {
    const both = mail({ to_addresses: ["bl@dda-lalinde.fr", "bl@garagecastillon.fr"] });
    expect(dedicatedBlSiteCodes(both).sort()).toEqual(["castillon", "dda"]);
    expect(effectiveMailSite(both, sites)).toBeNull();
    expect(mailSiteConflict(both, sites)).toBe(true);
  });
  it("site déjà enregistré : jamais contredit, conflit signalé", () => {
    const m = mail({ site_id: "CAS" });
    expect(effectiveMailSite(m, sites)).toBe("CAS");
    expect(mailSiteConflict(m, sites)).toBe(true);
    expect(mailSiteConflict(mail({ site_id: "LAL" }), sites)).toBe(false);
    expect(mailSiteConflict(mail(), sites)).toBe(false);
    expect(mailSiteConflict(mail({ to_addresses: ["x@y.fr"], site_id: "CAS" }), sites)).toBe(false);
  });
  it("destinataire dédié absent (copie cachée) : le site n'est pas deviné", () => {
    expect(effectiveMailSite(mail({ to_addresses: [] }), sites)).toBeNull();
    expect(effectiveMailSite(mail({ to_addresses: ["undisclosed-recipients:;"] }), sites)).toBeNull();
  });
  it("file par garage : Castillon et Lalinde ne se mélangent pas", () => {
    const all = [mail(), castillon()];
    const strict = (site: string) => operationalMails(all, sites, site, now).filter((m) => m.effective_site_id === site);
    expect(strict("LAL").map((m) => m.to_addresses)).toEqual([["bl@dda-lalinde.fr"]]);
    expect(strict("CAS").map((m) => m.to_addresses)).toEqual([["bl@garagecastillon.fr"]]);
    expect(operationalMails([mail({ site_id: "CAS" })], sites, "CAS", now)[0]!.site_conflict).toBe(true);
  });
});
