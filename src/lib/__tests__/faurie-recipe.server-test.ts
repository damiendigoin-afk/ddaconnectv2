import { describe, expect, it } from "vitest";
import { classifyFaurieEvidence, faurieMatch, faurieQuantity, faurieStock, normalizeFaurieReference, validFaurieReference, FAURIE_WITNESSES } from "../faurie-recipe";
import { FAURIE_FIXTURE_ORIGIN, FAURIE_RECIPE_FIXTURES, simulatedArticle } from "./fixtures/faurie-recipe";

const article = simulatedArticle("214992066R", "Convergent G", 119.25, 87.05, 10);
const evidence = { action: "search" as const, reference: "214992066R", article, authenticatedCatalogue: true, httpStatus: 200 };
describe("Faurie — SIMULATIONS LOCALES, aucune preuve catalogue réel", () => {
  it("normalise les espaces extérieurs et la casse sans perdre les zéros", () => {
    expect(normalizeFaurieReference("  00123r  ")).toBe("00123R");
    expect(faurieMatch(" 214992066r ", "214992066R")).toBe("exact");
    expect(faurieMatch("00123R", "123R")).toBe("different");
  });
  it.each(["", "  ", "<script>", "A B", "x".repeat(61)])("refuse une référence invalide %s", (reference) => {
    expect(validFaurieReference(reference)).toBe(false);
  });
  it("retient exactement les six références et leurs catégories", () => {
    expect(FAURIE_WITNESSES.map((w) => [w.reference, w.kind])).toEqual([
      ["7711647762", "pneu"], ["7711700174", "pneu"], ["7711700210", "pneu"],
      ["214992066R", "piece"], ["149566215R", "piece"], ["8200650777", "piece"],
    ]);
    expect(FAURIE_WITNESSES.filter((w) => !w.observed).map((w) => w.reference)).toEqual(["149566215R", "8200650777"]);
  });
  it.each(FAURIE_RECIPE_FIXTURES)("contrôle la référence simulée $article.reference, sans l'annoncer réelle", (fixture) => {
    expect(FAURIE_FIXTURE_ORIGIN).toBe("fixture");
    expect(classifyFaurieEvidence({ ...evidence, reference: fixture.article.reference, article: fixture.article })).toBe("found");
    expect(fixture.article.ddaSale).toBeNull();
  });
  it("préserve les tarifs/indices observés distincts et n'invente pas HT/TTC ni saison", () => {
    expect(FAURIE_RECIPE_FIXTURES.slice(0, 4).map((f) => [f.article.reference, f.article.catalogue?.amount, f.article.purchase?.amount, f.article.availability.quantity])).toEqual([
      ["7711647762", 114, 76.38, 194], ["7711700174", 94, 62.98, 85], ["7711700210", 98.5, 66, 0], ["214992066R", 119.25, 87.05, 10],
    ]);
    expect(FAURIE_RECIPE_FIXTURES.slice(0, 3).map((f) => f.article.tyre?.indices)).toEqual(["95V", "95H", "95V"]);
    for (const f of FAURIE_RECIPE_FIXTURES) {
      expect(f.article.purchase?.taxBasis ?? null).toBeNull();
      expect(f.article.tyre?.season ?? null).toBeNull();
    }
  });
  it("conserve les deux candidats avec prix et stock inconnus", () => {
    expect(FAURIE_RECIPE_FIXTURES.filter((f) => f.candidate).map((f) => [f.article.purchase, f.article.catalogue, f.article.availability.quantity])).toEqual([[null, null, null], [null, null, null]]);
  });
  it("stock 0 confirme rupture mais n'efface pas un prix communiqué", () => {
    const a = simulatedArticle("7711700210", null, 98.5, 66, 0);
    expect(faurieStock(a.availability)).toBe("out_of_stock");
    expect(a.purchase?.amount).toBe(66);
  });
  it("un statut seul n'invente jamais une quantité", () => {
    expect(faurieStock({ quantity: null, status: "Disponible", leadTime: null, scope: null })).toBe("unknown");
    expect(faurieQuantity(null)).toBeNull();
  });
  it.each([NaN, Infinity, -1, 1.5])("quantité invalide %s reste inconnue", (q) => expect(faurieQuantity(q)).toBeNull());
  it("une référence de remplacement n'est jamais une correspondance exacte", () => {
    expect(classifyFaurieEvidence({ ...evidence, article: { ...article, reference: "214992067R" } })).toBe("replacement");
  });
  it("un vide explicite authentifié est introuvable, une réponse incomplète est inexploitable", () => {
    expect(classifyFaurieEvidence({ ...evidence, article: null, explicitEmpty: true })).toBe("not_found");
    expect(classifyFaurieEvidence({ ...evidence, article: null })).toBe("unusable");
  });
  it("une lecture catalogue authentifiée valide confirme le test de connexion", () => {
    expect(classifyFaurieEvidence({ ...evidence, action: "connection", reference: null })).toBe("catalogue_verified");
  });
  it("un article sans référence exploitable ne confirme pas le catalogue", () => {
    expect(classifyFaurieEvidence({ ...evidence, action: "connection", article: { ...article, reference: "" } })).toBe("unusable");
  });
  it("HTTP 200 public ou page login ne confirme jamais le catalogue", () => {
    expect(classifyFaurieEvidence({ ...evidence, publicPage: true })).toBe("portal_reachable");
    expect(classifyFaurieEvidence({ ...evidence, loginPage: true })).toBe("login_page");
    expect(classifyFaurieEvidence({ ...evidence, authenticatedCatalogue: false })).toBe("unusable");
  });
  it.each([[400, "bad_request"], [401, "auth_required"], [403, "forbidden"], [429, "rate_limited"], [500, "provider_error"], [503, "provider_error"]] as const)("HTTP %s donne %s sans déduire captcha ou introuvable", (httpStatus, outcome) => {
    expect(classifyFaurieEvidence({ ...evidence, httpStatus })).toBe(outcome);
  });
  it("arrête l'essai seulement sur contrôle anti-robot explicite", () => {
    expect(classifyFaurieEvidence({ ...evidence, antiRobotExplicit: true })).toBe("anti_robot");
    expect(classifyFaurieEvidence({ ...evidence, timeout: true })).toBe("timeout");
  });
  it("une désignation/prix manquant reste absent, jamais complété depuis le nom témoin", () => {
    const incomplete = simulatedArticle("214992066R", null, null, null, null);
    expect(incomplete.designation).toBeNull();
    expect(incomplete.purchase).toBeNull();
    expect(incomplete.ddaSale).toBeNull();
    expect(classifyFaurieEvidence({ ...evidence, article: incomplete })).toBe("found");
  });
});