import { describe, expect, it } from "vitest";
import { aggregate, asTradeFilter, filterByTrade, groupByOperator, tradeIndex, tradeOf, userTradeState, userTradeWrite, type ProdEntry } from "../stats";

const entry = (name: string, p: number, s: number, b: number, month = "2026-11-01"): ProdEntry => ({
  id: `${name}-${month}`,
  import_id: "i",
  site_id: "s",
  user_id: null,
  winmotor_name: name,
  period_start: month,
  period_end: month,
  hours_purchased: p,
  hours_spent: s,
  hours_billed: b,
  productivity_ratio: null,
  profitability_ratio: null,
});

const entries = [
  entry("DUPONT JEAN", 100, 90, 80),
  entry("DUPONT JEAN", 100, 100, 100, "2026-10-01"),
  entry("MARTIN PAUL", 150, 120, 90),
  entry("CARROSSIER LUC", 50, 40, 20),
];
const operators = [
  { alias: "DUPONT JEAN", normalized: "DUPONT JEAN", trade: "mecanique" },
  { alias: "MARTIN PAUL", normalized: "MARTIN PAUL", trade: "carrosserie" },
  { alias: "CARROSSIER LUC", normalized: "CARROSSIER LUC", trade: null },
];
const index = tradeIndex(operators);

describe("productivité par métier", () => {
  it("« Tous » laisse les lignes et les totaux strictement inchangés", () => {
    const all = filterByTrade(entries, index, "tous");
    expect(all).toBe(entries);
    expect(aggregate(all)).toEqual(aggregate(entries));
    expect(groupByOperator(all).map((r) => r.name)).toEqual(["DUPONT JEAN", "MARTIN PAUL", "CARROSSIER LUC"]);
  });

  it("recalcule totaux et ratios sur le périmètre filtré", () => {
    const meca = aggregate(filterByTrade(entries, index, "mecanique"));
    expect(meca.purchased).toBe(200);
    expect(meca.billed).toBe(180);
    expect(meca.productivity).toBeCloseTo(0.9);
    const carro = aggregate(filterByTrade(entries, index, "carrosserie"));
    expect(carro.purchased).toBe(150);
    expect(carro.productivity).toBeCloseTo(0.6);
  });

  it("ne devine jamais un métier d'après le nom", () => {
    expect(tradeOf("CARROSSIER LUC", index)).toBeNull();
    expect(tradeOf("INCONNU MECANO", index)).toBeNull();
    expect(filterByTrade(entries, index, "non_affecte").map((e) => e.winmotor_name)).toEqual(["CARROSSIER LUC"]);
  });

  it("retrouve le productif quel que soit l'ordre nom/prénom", () => {
    expect(tradeOf("Jean Dupont", index)).toBe("mecanique");
  });

  it("deux fiches contradictoires ou une valeur inconnue => non affecté", () => {
    const idx = tradeIndex([
      { alias: "A B", normalized: "A B", trade: "mecanique" },
      { alias: "B A", normalized: "A B", trade: "carrosserie" },
      { alias: "C D", normalized: "C D", trade: "peinture" },
    ]);
    expect(tradeOf("A B", idx)).toBeNull();
    expect(tradeOf("C D", idx)).toBeNull();
  });

  it("filtre d'URL inconnu => Tous", () => {
    expect(asTradeFilter("xyz")).toBe("tous");
    expect(asTradeFilter(undefined)).toBe("tous");
    expect(asTradeFilter("carrosserie")).toBe("carrosserie");
  });
});

describe("métier depuis la fiche utilisateur", () => {
  const ops = [
    { alias: "DUPONT JEAN", normalized: "DUPONT JEAN", trade: "mecanique", user_id: "u1" },
    { alias: "MARTIN PAUL", normalized: "MARTIN PAUL", trade: "carrosserie", user_id: "u2" },
    { alias: "LIBRE LEA", normalized: "LEA LIBRE", trade: "carrosserie", user_id: null },
    { alias: "VIDE LUC", normalized: "LUC VIDE", trade: null, user_id: "u3" },
  ];
  const untouched = { touched: false, trade: null };

  it("préremplit depuis le rattachement et n'écrit rien sur une simple modification de fiche", () => {
    const st = userTradeState(ops, "u1", "Dupont Jean");
    expect(st.proposed).toBe("mecanique");
    expect(userTradeWrite(st, untouched)).toBeNull();
    // chargement tardif des rattachements : rien à écrire non plus
    expect(userTradeWrite(userTradeState([], "u1", "DUPONT JEAN"), untouched)).toBeNull();
  });

  it("écrit seulement un choix explicite différent, y compris le retour à non affecté", () => {
    const st = userTradeState(ops, "u1", "DUPONT JEAN");
    expect(userTradeWrite(st, { touched: true, trade: "mecanique" })).toBeNull();
    expect(userTradeWrite(st, { touched: true, trade: "carrosserie" })).toEqual({ trade: "carrosserie" });
    expect(userTradeWrite(st, { touched: true, trade: null })).toEqual({ trade: null });
  });

  it("sans nom productif : aucune écriture, aucun alias inventé", () => {
    const st = userTradeState(ops, "u9", "  ");
    expect(st.blocked).toBe("no_alias");
    expect(userTradeWrite(st, { touched: true, trade: "mecanique" })).toBeNull();
  });

  it("homonyme rattaché à un autre utilisateur : jamais modifié", () => {
    const st = userTradeState(ops, "u1", "Paul Martin");
    expect(st.blocked).toBe("other_user");
    expect(userTradeWrite(st, { touched: true, trade: "mecanique" })).toBeNull();
  });

  it("nom renommé ou nouveau : reprend le métier de l'utilisateur sans écraser un métier existant", () => {
    const renamed = userTradeState(ops, "u1", "DUPONT J");
    expect(renamed).toMatchObject({ current: null, proposed: "mecanique", carried: true });
    expect(userTradeWrite(renamed, untouched)).toEqual({ trade: "mecanique" });
    // fiche Winmotor existante déjà affectée : son métier est conservé
    const existing = userTradeState(ops, "u1", "LIBRE LEA");
    expect(existing).toMatchObject({ current: "carrosserie", proposed: "carrosserie", carried: false });
    expect(userTradeWrite(existing, untouched)).toBeNull();
    // utilisateur sans métier : rien n'est inventé
    expect(userTradeWrite(userTradeState(ops, "u3", "NOUVEAU NOM"), untouched)).toBeNull();
  });
});
