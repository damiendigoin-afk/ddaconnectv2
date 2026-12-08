import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { FileText, Upload } from "lucide-react";

import { AppShell } from "@/components/AppShell";
import { PeriodPicker } from "@/components/PeriodPicker";
import { useAuth } from "@/lib/auth";
import { fetchModuleAccess } from "@/lib/access";
import { useSite } from "@/lib/site-context";
import {
  aggregate,
  asTrade,
  asTradeFilter,
  defaultRange,
  fetchEntriesInRange,
  fetchImports,
  fetchOperators,
  filterByTrade,
  groupByOperator,
  hours,
  openReportFile,
  pct,
  periodLabel,
  rangeLabel,
  setOperatorTrade,
  TRADE_LABEL,
  tradeIndex,
  tradeOf,
  type PeriodRange,
  type Trade,
  type TradeFilter,
} from "@/lib/stats";

/** Repère fixe par métier : lisible en clair comme en sombre, toujours doublé d'un libellé. */
const TRADE_BAR: Record<Trade | "non_affecte", string> = {
  mecanique: "bg-gray-500",
  carrosserie: "bg-red-600",
  non_affecte: "border border-dashed border-muted-foreground bg-transparent",
};
const TRADE_KEYS = ["mecanique", "carrosserie", "non_affecte"] as const;
const FILTERS: { id: TradeFilter; label: string }[] = [
  { id: "tous", label: "Tous" },
  { id: "mecanique", label: "Mécanique" },
  { id: "carrosserie", label: "Carrosserie" },
  { id: "non_affecte", label: "Non affectés" },
];

export const Route = createFileRoute("/statistiques/equipe")({
  validateSearch: (search: Record<string, unknown>): { metier?: TradeFilter } => {
    const metier = asTradeFilter(search["metier"]);
    return metier === "tous" ? {} : { metier };
  },
  head: () => ({
    meta: [
      { title: "Productivité — DDA Connect" },
      {
        name: "description",
        content: "Productivité et rentabilité de l'atelier par collaborateur et par mois, issues des rapports Winmotor.",
      },
      { property: "og:title", content: "Productivité — DDA Connect" },
      { property: "og:description", content: "Suivi mensuel de la productivité de l'atelier." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TeamStats,
});

function TeamStats() {
  const { user, isManager } = useAuth();
  const { sites, active: activeSite, isGroup, setActive } = useSite();
  const uid = user?.id ?? "";
  const access = useQuery({ queryKey: ["access", uid], queryFn: () => fetchModuleAccess(uid), enabled: !!uid });
  const imports = useQuery({ queryKey: ["prod-imports"], queryFn: fetchImports });
  const [range, setRange] = useState<PeriodRange>(() => defaultRange());
  const filter = Route.useSearch().metier ?? "tous";
  const navigate = Route.useNavigate();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const operators = useQuery({ queryKey: ["prod-operators"], queryFn: fetchOperators });
  const trades = useMemo(() => tradeIndex(operators.data ?? []), [operators.data]);
  const saveTrade = useMutation({
    mutationFn: (v: { name: string; siteId: string | null; trade: Trade | null }) =>
      setOperatorTrade(v.name, v.siteId, v.trade),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["prod-operators"] }),
  });

  const active = (imports.data ?? []).filter((i) => i.status === "active");
  const entries = useQuery({
    queryKey: ["prod-range", range.start, range.end],
    queryFn: () => fetchEntriesInRange(range),
  });

  // Périmètre : un seul site ou Groupe (somme des sites) — réutilise le contexte site global.
  const inSite = useMemo(
    () => (entries.data ?? []).filter((e) => isGroup || e.site_id === activeSite),
    [entries.data, isGroup, activeSite],
  );
  // Filtre métier : « Tous » laisse le périmètre strictement inchangé.
  const scoped = useMemo(() => filterByTrade(inSite, trades, filter), [inSite, trades, filter]);

  const rows = useMemo(() => groupByOperator(scoped), [scoped]);
  const totals = useMemo(() => aggregate(scoped), [scoped]);



  const allowed = isManager || access.data?.has("stats_equipe");
  if (!allowed) {
    return (
      <AppShell title="Productivité" back={{ to: "/statistiques" }}>
        <div className="card-surface p-5 text-sm">
          <p className="font-bold uppercase">Accès réservé</p>
          <p className="mt-1 text-muted-foreground">Les statistiques de l'équipe ne sont pas activées sur votre profil.</p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Productivité" subtitle="Atelier par collaborateur" back={{ to: "/statistiques" }}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[...sites.map((s) => ({ id: s.id, label: shortSite(s.code, s.name) })), { id: "groupe", label: "GROUPE" }].map(
            (o) => (
              <button
                key={o.id}
                onClick={() => setActive(o.id)}
                className={`rounded-lg border-2 px-3 py-2 text-xs font-extrabold uppercase ${
                  activeSite === o.id ? "border-brand bg-brand text-brand-foreground" : "border-border"
                }`}
              >
                {o.label}
              </button>
            ),
          )}
        </div>
        <PeriodPicker value={range} onChange={setRange} />
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par métier">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              aria-pressed={filter === f.id}
              onClick={() =>
                void navigate({ to: ".", search: f.id === "tous" ? {} : { metier: f.id }, replace: true })
              }
              className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2 text-xs font-extrabold uppercase ${
                filter === f.id ? "border-brand bg-brand text-brand-foreground" : "border-border"
              }`}
            >
              {f.id !== "tous" ? <span aria-hidden className={`h-3 w-1 rounded-full ${TRADE_BAR[f.id]}`} /> : null}
              {f.label}
            </button>
          ))}
          {isManager ? (
            <button
              aria-pressed={editing}
              onClick={() => setEditing((v) => !v)}
              className="ml-auto rounded-lg border-2 border-border px-3 py-2 text-xs font-bold uppercase"
            >
              {editing ? "Terminer" : "Affecter les métiers"}
            </button>
          ) : null}
        </div>
        {saveTrade.isError ? (
          <p role="alert" className="text-xs font-bold text-destructive">
            Le métier n'a pas pu être enregistré. Réessayez.
          </p>
        ) : null}
        {inSite.length && !rows.length ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Aucun productif {filter === "non_affecte" ? "non affecté" : `en ${TRADE_LABEL[filter as Trade].toLowerCase()}`} sur
            ce périmètre.
          </p>
        ) : null}
        {active.length ? null : (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Aucun rapport de productivité importé pour l'instant.
          </p>
        )}

        {rows.length ? (
          <div className="card-surface space-y-2 p-4">
            <div className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {rangeLabel(range)}
              {filter !== "tous" ? ` · ${FILTERS.find((f) => f.id === filter)?.label}` : ""}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <Kpi label="H achetées" value={hours(totals.purchased)} />
              <Kpi label="H passées" value={hours(totals.spent)} />
              <Kpi label="H facturées" value={hours(totals.billed)} />
            </div>
            <div className="overflow-x-auto pt-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="py-1">Productif</th>
                    <th className="py-1 text-right">H ach.</th>
                    <th className="py-1 text-right">H pass.</th>
                    <th className="py-1 text-right">Prod.</th>
                    <th className="py-1 text-right">Rent.</th>
                    <th className="py-1 text-right">H fact.</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const trade = tradeOf(r.name, trades);
                    const key = trade ?? "non_affecte";
                    return (
                    <tr key={r.name} className="border-t border-border">
                      <td className="py-2">
                        <div className="flex items-stretch gap-2">
                          <span
                            aria-hidden
                            title={TRADE_LABEL[key]}
                            className={`w-1 shrink-0 rounded-full ${TRADE_BAR[key]}`}
                          />
                          <div className="min-w-0">
                            <span className="font-bold">{r.name}</span>
                            <span className="sr-only"> ({TRADE_LABEL[key]})</span>
                            {!r.userId ? (
                              <span className="ml-2 rounded px-1 text-[10px] font-bold uppercase text-status-watch">
                                non rattaché
                              </span>
                            ) : null}
                            {editing && isManager ? (
                              <select
                                aria-label={`Métier de ${r.name}`}
                                value={trade ?? ""}
                                disabled={saveTrade.isPending}
                                onChange={(e) =>
                                  saveTrade.mutate({
                                    name: r.name,
                                    siteId: isGroup ? null : activeSite,
                                    trade: asTrade(e.target.value),
                                  })
                                }
                                className="mt-1 block rounded border border-border bg-background px-1 py-1 text-xs"
                              >
                                <option value="">Non affecté</option>
                                <option value="mecanique">Mécanique</option>
                                <option value="carrosserie">Carrosserie</option>
                              </select>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="py-2 text-right">{hours(r.agg.purchased)}</td>
                      <td className="py-2 text-right">{hours(r.agg.spent)}</td>
                      <td className="py-2 text-right font-bold">{pct(r.agg.productivity)}</td>
                      <td className="py-2 text-right">{pct(r.agg.profitability)}</td>
                      <td className="py-2 text-right">{hours(r.agg.billed)}</td>
                    </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  {/* Total : ratios recalculés sur les agrégats, jamais moyennés. */}
                  <tr className="border-t-2 border-border font-extrabold">
                    <td className="py-2 uppercase">Total</td>
                    <td className="py-2 text-right">{hours(totals.purchased)}</td>
                    <td className="py-2 text-right">{hours(totals.spent)}</td>
                    <td className="py-2 text-right">{pct(totals.productivity)}</td>
                    <td className="py-2 text-right">{pct(totals.profitability)}</td>
                    <td className="py-2 text-right">{hours(totals.billed)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
            <ul className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-foreground" aria-label="Légende des métiers">
              {TRADE_KEYS.map((k) => (
                <li key={k} className="flex items-center gap-1.5">
                  <span aria-hidden className={`h-3 w-1 rounded-full ${TRADE_BAR[k]}`} />
                  {TRADE_LABEL[k]}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="px-1 text-sm font-extrabold uppercase tracking-wide">Historique des imports</div>
          {(imports.data ?? []).map((i) => (
            <div key={i.id} className="card-surface flex items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold uppercase">
                  {periodLabel(i.period_start, i.period_end)}
                  {i.status !== "active" ? (
                    <span className="ml-2 text-[10px] font-bold uppercase text-muted-foreground">remplacé</span>
                  ) : null}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {i.site_label ?? "—"} · {i.imported_by_name ?? "—"} ·{" "}
                  {new Date(i.created_at).toLocaleDateString("fr-FR")}
                </div>
              </div>
              {i.storage_path ? (
                <button
                  onClick={() => void openReportFile(i.storage_path as string)}
                  className="rounded-lg border-2 border-border px-3 py-2 text-xs font-bold uppercase"
                >
                  <FileText className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          ))}
        </div>

        <Link
          to="/statistiques/import"
          className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-4 text-sm font-extrabold uppercase text-brand-foreground"
        >
          <Upload className="h-4 w-4" /> Importer un rapport
        </Link>
      </div>
    </AppShell>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-secondary px-3 py-3">
      <div className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="text-base font-extrabold">{value}</div>
    </div>
  );
}

/** Libellé court du périmètre : DDA, CASTI, sinon nom du site. */
function shortSite(code: string | null, name: string): string {
  if (code === "dda") return "DDA";
  if (code === "castillon") return "CASTI";
  return name.toUpperCase();
}
