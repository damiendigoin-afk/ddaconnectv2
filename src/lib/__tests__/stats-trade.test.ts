import { describe, expect, it } from "vitest";
import { aggregate, asTradeFilter, filterByTrade, groupByOperator, tradeIndex, tradeOf, type ProdEntry } from "../stats";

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
