/**
 * Non-régression sur la réponse réelle (assainie) du portail Districash,
 * compte Castillon, 255/45 R17, relevée le 07/12/2026 dans une même session :
 * 8 lignes pour 1 pneu, 6 pour 2 (Michelin et West Lake absents : stock
 * insuffisant, le portail ne renvoie pas la ligne). Attributs tels que reçus.
 */
import { describe, expect, it } from "vitest";
import { districashExclusions, districashRowsToOffers, parseDistricashSearch, quotableDistricashRows } from "../districash";
import { buildSevenOffers, tierOfBrand, type BrandTierRow } from "../tires";

type R = [brand: string, code: string, ean: string, dispo: string, pa: string, ref: string, client: string, fam: string, label: string, gamme: string];
const tr = ([brand, code, ean, dispo, pa, ref, client, fam, label, gamme]: R) =>
  `<tr class="ARTICLE ARTICLE_CONTENT" data-prix="${pa}" data-origin="catalog" data-ean="${ean}" data-dispo-type="${dispo}" data-complet="1" data-Filtrecodearticle="${code}" data-Filtresous-familles-lib="${fam}" data-Filtremarques="${brand}" data-Filtrelibelle="${label}" data-groupemarque="${gamme}" data-Filtreprixachat="${pa}" data-Filtreprixvente="${ref}" data-Filtreprixclient="${client}"><td>a</td><td>b</td></tr>`;

const BRID: R = ["BRIDGESTONE", "2554517WS001*2RF", "3286340593311", "grp", "247.20", "340.50", "408.60", "TOURISME ETE", "PN BRID 255/45R17 98W PTZ S001*RFT", "PREMIUM"];
const WEST: R = ["WEST LAKE", "2554517WSA07", "6927116152390", "grp", "141.22", "276.90", "332.28", "TOURISME ETE", "PN 255/45 R 17 98W WEST LAKE SA07", "BUDGET"];
const MICH: R = ["MICHELIN", "2554517YPS498", "3528709234719", "grp", "179.52", "280.50", "336.60", "TOURISME ETE", "PN MICH 255/45ZR17 98Y PIL SPORT 4", "PREMIUM"];
const OTHERS: R[] = [
  ["CONTINENTAL", "2554517VTS830PMO98FR", "4019238308839", "fourn", "268.15", "454.50", "545.40", "TOURISME HIVER", "PN CON 255/45R17 98V TS830 P MO FR", "PREMIUM"],
  ["BRIDGESTONE", "2554517YS00798", "3286341109719", "fourn", "221.79", "305.50", "366.60", "TOURISME ETE", "PN BRID 255/45ZR17 98Y PTZ S007", "PREMIUM"],
  ["CONTINENTAL", "2554517YSC5SMO98FR", "4019238313413", "fourn", "207.40", "340.00", "408.00", "TOURISME ETE", "PN CON 255/45R17 98Y SC5S MO FR", "PREMIUM"],
  ["EVERGREEN", "2554517WEU728XL", "6922250446916", "none", "72.24", "168.00", "201.60", "TOURISME ETE", "PN 255/45 R 17 102W EVERGREEN EU728 XL", "BUDGET"],
  ["YOKOHAMA", "2554517WADVNEOVAAD09102", "4548515036078", "none", "195.51", "399.00", "478.80", "TOURISME ETE", "PN YOK 255/45R17 XL 102W ADVNEOVA AD09", "PREMIUM"],
];
const QTY1 = [BRID, WEST, MICH, ...OTHERS].map(tr).join("");
const QTY2 = [BRID, ...OTHERS].map(tr).join("");

// Paramétrage réel des marques (lecture seule, 07/12/2026).
const cfg: [string, string[]][] = [
  ["entree", ["Sailun", "Linglong", "Goodride", "Tracmax", "Triangle", "Imperial"]],
  ["haut", ["Michelin", "Goodyear", "Continental", "Bridgestone", "Pirelli", "Dunlop"]],
  ["milieu", ["Kleber", "Hankook", "Falken", "Kumho", "Nexen", "Uniroyal", "Firestone"]],
];
const brands = cfg.flatMap(([tier, list]) =>
  list.map((b, i) => ({ id: b, brand: b, tier, active: true, is_default: i === 0, sort_order: i + 1 }) as unknown as BrandTierRow),
);

const grid = (html: string, quantity: number) => {
  const rows = parseDistricashSearch(html);
  const offers = districashRowsToOffers(rows, (b) => tierOfBrand(brands, b), "2026-12-07T17:11:00Z");
  const out = buildSevenOffers({
    offers: offers as never, brands, settings: null, quantity,
    mounted: { brand: null, model: null, size: null, season: null },
    required: { size: "255/45R17", load: null, speed: null },
  });
  return { rows, offers, slots: Object.fromEntries(out.map((o) => [o.slot, o])) };
};

describe("Districash 255/45 R17 — réponse réelle pour 1 pneu", () => {
  const g = grid(QTY1, 1);
  it("lit les 8 lignes ; seules les 3 pastilles vertes J+ sont proposables", () => {
    expect(g.rows).toHaveLength(8);
    expect(quotableDistricashRows(g.rows).map((r) => r.code)).toEqual(["2554517WS001*2RF", "2554517WSA07", "2554517YPS498"]);
  });
  it("Michelin Pilot Sport 4 : été par la sous-famille, 98Y, prix et référence intacts, retenu en haut été", () => {
    const o = g.offers.find((x) => x.supplier_ref === "2554517YPS498")!;
    expect(o).toMatchObject({ season: "ete", tier: "haut", size: "255/45R17", load_index: "98", speed_index: "Y", purchase_price_ht: 179.52, reference_price_ht: 280.5, availability: "Disponible J+", supplier_key: "districash" });
    expect(g.slots["haut_ete"]).toMatchObject({ available: true, brand: "MICHELIN", supplierRef: "2554517YPS498", unitSourceHt: 179.52 });
  });
  it("West Lake : entrée (référentiel mondial) proposée quand aucune marque préférée n'est disponible", () => {
    const o = g.offers.find((x) => x.supplier_ref === "2554517WSA07")!;
    expect(o).toMatchObject({ season: "ete", tier: "entree", load_index: "98", speed_index: "W", purchase_price_ht: 141.22, reference_price_ht: 276.9 });
    expect(g.slots["entree_ete"]).toMatchObject({ available: true, brand: "WEST LAKE", supplierRef: "2554517WSA07", unitSourceHt: 141.22, supplier: "districash" });
  });
  it("camion (fourn) et rouge (none) jamais proposés", () => {
    expect(g.rows.filter((r) => r.availability === "inconnu").map((r) => r.brand)).toEqual(["CONTINENTAL", "BRIDGESTONE", "CONTINENTAL"]);
    expect(g.rows.filter((r) => r.availability === "indisponible").map((r) => r.brand)).toEqual(["EVERGREEN", "YOKOHAMA"]);
    expect(districashExclusions(g.rows)).toMatchObject({ total: 8, unavailable: 2, unknown: 3, noPrice: 0 });
    const used = Object.values(g.slots).filter((s) => s.available).map((s) => s.supplierRef);
    expect(used.sort()).toEqual(["2554517WSA07", "2554517YPS498"]);
  });
  it("une marque préférée disponible garde la priorité sur West Lake, même plus chère", () => {
    const sailun: R = ["SAILUN", "2554517WZSR", "0000000000001", "grp", "150.00", "290.00", "348.00", "TOURISME ETE", "PN 255/45 R 17 98W SAILUN ATREZZO ZSR", "BUDGET"];
    expect(grid(QTY1 + tr(sailun), 1).slots["entree_ete"]).toMatchObject({ brand: "SAILUN", unitSourceHt: 150 });
  });
});

describe("Districash 255/45 R17 — réponse réelle pour 2 pneus", () => {
  const g = grid(QTY2, 2);
  it("le portail ne renvoie ni Michelin ni West Lake : aucune disponibilité simulée", () => {
    expect(g.rows).toHaveLength(6);
    expect(g.rows.some((r) => r.brand === "MICHELIN" || r.brand === "WEST LAKE")).toBe(false);
    expect(g.slots["haut_ete"]).toMatchObject({ available: true, brand: "BRIDGESTONE", unitSourceHt: 247.2 });
    expect(g.slots["entree_ete"]!.available).toBe(false);
    expect(g.slots["milieu_ete"]!.available).toBe(false);
  });
});
