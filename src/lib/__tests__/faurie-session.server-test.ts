import { describe, expect, it } from "vitest";
import { assertFauriePath, faurieAction, faurieAntiRobot, faurieLoggedIn } from "../faurie-session.server";
import { faurieAmount, faurieDdaSale, parseFaurieResults } from "../faurie-results";

describe("Faurie — périmètre du parcours portail", () => {
  it("accepte seulement les chemins de consultation connus sur l'hôte épinglé", () => {
    expect(assertFauriePath("/autoconnect/jsp/PR/catalogue/resultats.jsp")).toBe("https://autoconnect.reyrey-neo.fr/autoconnect/jsp/PR/catalogue/resultats.jsp");
    for (const p of ["/autoconnect/jsp/PR/catalogue/ajouterAuPanier.jsp", "/autoconnect/jsp/PR/catalogue/devis/ajouterAuDevis.jsp",
      "/autoconnect/jsp/PR/commande.jsp", "https://evil.example/autoconnect/jsp/menu.jsp", "http://autoconnect.reyrey-neo.fr/autoconnect/jsp/menu.jsp"])
      expect(() => assertFauriePath(p)).toThrow();
  });
  it("assemble une action à partir de son formaction et de ses classes data-form, jamais d'une action panier", () => {
    const html = `<input class="ctx" name="idSession" value="S"/><input class="ctx groupe" name="groupe" value="G"/>
      <button formaction="/autoconnect/jsp/PR/catalogue/ajouterAuPanier.jsp?x=1" data-form="ctx"></button>
      <button formaction="/autoconnect/jsp/menu.jsp?static=1" data-form="ctx"></button>`;
    expect(faurieAction(html, "/autoconnect/jsp/menu.jsp")).toEqual({ static: "1", idSession: "S", groupe: "G" });
    expect(faurieAction(html, "/autoconnect/jsp/PR/catalogue/catalogue.jsp")).toBeNull();
  });
  it("détecte un contrôle anti-robot et la preuve de session", () => {
    expect(faurieAntiRobot('<div class="g-recaptcha"></div>')).toBe(true);
    expect(faurieAntiRobot("<p>Catalogue</p>")).toBe(false);
    expect(faurieLoggedIn("<button>Déconnexion</button>")).toBe(true);
    expect(faurieLoggedIn("<button>CONNEXION</button>")).toBe(false);
  });
});

describe("Faurie — lecture du tableau de résultats", () => {
  const row = (ref: string, achat: string, dispo: string) => `<tr><td data-colName="Réf."><span> ${ref} </span></td><td data-colName="Désignation"><span>CONVERGENT G</span></td>
    <td data-colName="Prix catalogue"><span>119,25 €</span></td><td data-colName="Prix d'achat"><label><input value="${achat}"/></label></td>
    <td data-colName="Dispo. "><div>${dispo}</div></td><td data-colName=" "><button formaction="/autoconnect/jsp/PR/catalogue/ajouterAuPanier.jsp?prix=1"></button></td></tr>`;
  it("lit référence, désignation, prix catalogue, prix d'achat du champ et quantité", () => {
    const r = parseFaurieResults(`<span>1</span> résultat(s)<tbody>${row("214992066R", "87,05 €", "10 ")}</tbody>`);
    expect(r.count).toBe(1);
    expect(r.articles[0]).toEqual(expect.objectContaining({ reference: "214992066R", designation: "CONVERGENT G" }));
    expect(r.articles[0]?.catalogue).toEqual(expect.objectContaining({ amount: 119.25, currency: "EUR", taxBasis: "HT" }));
    expect(r.articles[0]?.purchase?.amount).toBe(87.05);
    expect(r.articles[0]?.availability).toEqual(expect.objectContaining({ quantity: 10, status: "Disponible" }));
  });
  it("stock 0 = En rupture sans effacer le prix ; aucun résultat = liste vide explicite", () => {
    const r = parseFaurieResults(`<tbody>${row("7711700210", "66,00 €", "0")}</tbody>`);
    expect(r.articles[0]?.availability.status).toBe("En rupture");
    expect(r.articles[0]?.purchase?.amount).toBe(66);
    expect(parseFaurieResults("0 résultat(s)<tbody></tbody>")).toEqual({ count: 0, articles: [] });
  });
  it("lit les montants décimaux au point ou à la virgule", () => {
    expect(faurieAmount("76.38")?.amount).toBe(76.38);
    expect(faurieAmount("1 234,50 €")?.amount).toBe(1234.5);
    expect(faurieAmount("")).toBeNull();
  });
});

describe("Faurie — montants HT et prix de vente DDA", () => {
  const settings = { margin_pct: 20, min_margin_ht: 10 };
  it("214992066R : achat 87,05 et catalogue 119,25 HT, aucune règle de vente pièce", () => {
    const purchase = faurieAmount("87,05 €"); const catalogue = faurieAmount("119,25 €");
    expect(purchase).toEqual(expect.objectContaining({ amount: 87.05, taxBasis: "HT" }));
    expect(catalogue).toEqual(expect.objectContaining({ amount: 119.25, taxBasis: "HT" }));
    expect(faurieDdaSale("piece", purchase, settings)).toBeNull();
  });
  it("7711647762 : vente DDA = règle pneus existante sur l'achat HT 76,38, jamais le catalogue 114", () => {
    const sale = faurieDdaSale("pneu", faurieAmount("76.38"), settings);
    expect(sale).toEqual(expect.objectContaining({ amount: 91.66, taxBasis: "HT", currency: "EUR" }));
    expect(faurieDdaSale("pneu", faurieAmount("76.38"), { margin_pct: 0, min_margin_ht: 25 })?.amount).toBe(101.38);
  });
  it("sans règle de marge ni prix d'achat : Non disponible", () => {
    expect(faurieDdaSale("pneu", faurieAmount("76.38"), null)).toBeNull();
    expect(faurieDdaSale("pneu", null, settings)).toBeNull();
  });
});

import { faurieTyreFields } from "../faurie-session.server";
import { authorizeFaurieQuote } from "../faurie-access.server";

describe("Faurie — recherche pneus par dimension et cloisonnement Castels", () => {
  const form = `<input class="formRechRef" name="idSession" value="S"/><select class="formRechRef largeur" name="largeur"><option value="195">195</option></select>
    <select class="formRechRef" name="hauteur"><option value="65">65</option></select><select class="formRechRef" name="diametre"><option value="15">15</option></select>
    <select class="formRechRef" name="saisonPneu"><option value="ETE">ETE</option></select>
    <input name="seulementReferencesGerees" class="switch formRechRef" type="checkbox" data-checked-if="resetBtn{1}" checked>
    <input name="seulementEnPromo" class="switch formRechRef" type="checkbox" data-checked-if="resetBtn{0}">
    <button formaction="/autoconnect/jsp/PR/catalogue/resultats.jsp?x=1" data-form="formRechRef"></button>`;
  it("envoie seulement les dimensions proposées par le formulaire et les cases cochées", () => {
    const f = faurieTyreFields(form, { width: "195", height: "65", diameter: "15", seasons: ["ETE"] })!;
    expect(f).toEqual(expect.objectContaining({ largeur: "195", hauteur: "65", diametre: "15", idSession: "S", seulementReferencesGerees: "on" }));
    expect("seulementEnPromo" in f).toBe(false);
    expect(faurieTyreFields(form, { width: "205", height: "65", diameter: "15", seasons: [] })).toBeNull();
  });
  const ctx = (o: { active?: boolean; access?: boolean } = {}) => {
    const q: Record<string, unknown> = {};
    Object.assign(q, { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "castels", code: "castillon", active: true }, error: null }) });
    return { userId: "u", supabase: { rpc: async (n: string) => ({ data: n === "is_active_user" ? o.active ?? true : o.access ?? true, error: null }), from: () => q } as never };
  };
  it("autorise un utilisateur actif ayant accès à Castels, refuse Lalinde, inactif ou sans accès", async () => {
    await expect(authorizeFaurieQuote(ctx(), "castels")).resolves.toBe("castels");
    await expect(authorizeFaurieQuote(ctx(), "lalinde")).rejects.toThrow("limité au garage Castels");
    await expect(authorizeFaurieQuote(ctx({ active: false }), "castels")).rejects.toThrow();
    await expect(authorizeFaurieQuote(ctx({ access: false }), "castels")).rejects.toThrow("non autorisé");
  });
});
