import { FAURIE_SITE_CODE } from "./faurie";
import { buildSevenOffers, configuredTierMap, divergentSourceBrands, type TireOffer, type SevenOffer } from "./tires";
import { unclassifiedBrands } from "./tire-top-price-source";
import { buildTopPriceFromOffers } from "./tire-top-price-core";
import { attachReference, buildReferenceIndex, centralePneusProduct, isCentralePneusOffer, resolveReference, validEan13,
  type EanReference, type ReferenceContext, type ReferenceIndex } from "./tire-reference";
import type { DirectQuoteSupplierMode, ManualQuoteResult, QuoteSupplierMode, TireEngineData } from "./tire-quotes";

export type QuoteSnapshot = {
  size: string; load: string | null; speed: string | null; requestedBrand: string | null;
  quantity: number; engine: TireEngineData; siteId: string | null; siteCode: string | null;
};
export type SourceReply = { offers: TireOffer[]; warning: string; ok: boolean;
  /** Tarifs publics par EAN lus dans cette même réponse (Districash) : références, jamais des offres. */
  references?: EanReference[] };
/** Lecture bornée de l'EAN des fiches produit retenues (url normalisée -> EAN ou null). */
export type EanReader = (urls: string[]) => Promise<Record<string, string | null>>;
const EAN_WAIT_MS = 30_000;
const EMPTY_INDEX: ReferenceIndex = new Map();
const shown = (r: ManualQuoteResult): SevenOffer[] => (r.requested ? [r.requested, ...r.grid] : r.grid);
export type SourceState = { mode: DirectQuoteSupplierMode; status: "pending" | "ready" | "unavailable"; reply: SourceReply | null;
  /** Set only when the bounded wait expired: distinguishes "no answer" from an answered failure. */
  timedOut?: boolean };
/** Identical messages are shown once; distinct errors are all kept, in first-seen order. */
export function dedupeMessages(messages: readonly (string | null | undefined)[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of messages) {
    const text = raw?.trim();
    if (!text) continue;
    const key = text.toLowerCase().replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}
export type SourceViewKind = "pending" | "ready" | "empty" | "failed" | "timeout";
export type SourceView = { mode: QuoteSupplierMode; kind: SourceViewKind; short: string; message: string;
  /** True when offers of this source were received and feed the comparison despite the issue. */
  contributes?: boolean };
const SHORT: Record<SourceViewKind, string> = { pending: "En cours", ready: "Prêt", empty: "Aucune offre", failed: "Indisponible", timeout: "Délai dépassé" };
const view = (mode: QuoteSupplierMode, kind: SourceViewKind, message = ""): SourceView => ({ mode, kind, short: SHORT[kind], message });
/** State of ONE consultation, derived only from its own reply: never from another supplier's. */
export function sourceView(state: SourceState, result: ManualQuoteResult | null): SourceView {
  if (state.status === "pending") return view(state.mode, "pending");
  if (state.timedOut) return view(state.mode, "timeout", "aucune réponse dans le délai imparti.");
  if (state.status === "unavailable") return view(state.mode, "failed", state.reply?.warning || "consultation impossible.");
  const offered = result ? [result.requested, ...result.grid].some(o => o?.available) : (state.reply?.offers.length ?? 0) > 0;
  return offered ? view(state.mode, "ready", state.reply?.warning ?? "")
    : view(state.mode, "empty", state.reply?.warning || "aucune offre conforme pour cette dimension et ces indices.");
}

/** Optional JSON metadata: old quotes remain readable; no schema migration or client-document change. */
export function quoteModeSnapshot(offers: SevenOffer[], mode: QuoteSupplierMode): SevenOffer[] {
  return offers.map(offer => ({ ...offer, quoteSupplierMode: mode }));
}
export function archivedQuoteMode(offers: SevenOffer[]): QuoteSupplierMode | null {
  const value: unknown = offers[0] && "quoteSupplierMode" in offers[0] ? offers[0].quoteSupplierMode : null;
  return value === "centralepneus" || value === "catalogue_local" || value === "districash" || value === "faurie" || value === "top_price" ? value : null;
}
export function eligibleQuoteSources(siteId: string | null, siteCode: string | null): DirectQuoteSupplierMode[] {
  return ["centralepneus", "catalogue_local", ...(siteId ? ["districash" as const] : []),
    ...(siteId && siteCode === FAURIE_SITE_CODE ? ["faurie" as const] : [])];
}

/** No I/O: both supplier views and Top Prix consume the very same normalized snapshot. */
export function directQuoteFromOffers(args: QuoteSnapshot, pool: TireOffer[], warning: string): ManualQuoteResult {
  const required = { size: args.size, load: args.load, speed: args.speed };
  const [identical, ...grid] = buildSevenOffers({ offers: pool, brands: args.engine.brands,
    packages: args.engine.packages, settings: args.engine.settings, quantity: args.quantity,
    mounted: { brand: args.requestedBrand, model: null, size: args.size, season: null }, required });
  return { size: args.size, quantity: args.quantity, requestedBrand: args.requestedBrand,
    requested: args.requestedBrand && identical ? { ...identical, title: `Marque demandée : ${args.requestedBrand}` } : null,
    grid, warning, pool, required };
}

class PreloadTimeout extends Error { constructor() { super("Délai de consultation dépassé"); } }
/** One in-memory session per user submission; never used by the public quote or vehicle tour. */
export class QuotePreloadSession {
  readonly sources: SourceState[];
  selected: QuoteSupplierMode;
  private alive = true;
  private started = false;
  private cache = new Map<QuoteSupplierMode, ManualQuoteResult>();
  private eans = new Map<string, string | null | "pending">();
  private referenceIndex: ReferenceIndex | null = null;
  constructor(readonly snapshot: QuoteSnapshot, selected: QuoteSupplierMode,
    private readonly fetchSource: (mode: DirectQuoteSupplierMode, snapshot: QuoteSnapshot) => Promise<SourceReply>,
    private readonly changed: () => void, private readonly timeoutMs = 60_000,
    private readonly readEans: EanReader | null = null) {
    this.sources = eligibleQuoteSources(snapshot.siteId, snapshot.siteCode).map(mode => ({ mode, status: "pending", reply: null }));
    if (selected !== "top_price" && !this.sources.some(s => s.mode === selected)) throw new Error("Fournisseur indisponible pour ce site.");
    this.selected = selected;
  }
  get settled() { return this.sources.every(s => s.status !== "pending"); }
  get completed() { return this.sources.filter(s => s.status !== "pending").length; }
  get canSave() {
    return (this.selected === "top_price" ? this.settled : this.sources.some(s => s.mode === this.selected && s.status === "ready")) && !this.referencePending;
  }
  /** Tarifs de référence par EAN : uniquement la réponse Districash de CETTE session (même site, même recherche). */
  private get referenceContext(): ReferenceContext {
    const dc = this.sources.find(s => s.mode === "districash");
    const base = { eans: this.eans, canReadEans: this.readEans !== null };
    if (!dc) return { ...base, settled: true, index: EMPTY_INDEX };
    if (dc.status === "pending") return { ...base, settled: false, index: EMPTY_INDEX };
    this.referenceIndex ??= buildReferenceIndex(dc.reply?.references ?? []);
    return { ...base, settled: true, index: this.referenceIndex };
  }
  /** True tant que la référence d'une offre affichée attend encore une lecture : ni enregistrement ni PDF. */
  get referencePending(): boolean {
    const current = this.cache.get(this.selected);
    if (!current) return false;
    const ctx = this.referenceContext;
    return shown(current).some(o => resolveReference(o, ctx).state === "pending");
  }
  /**
   * Fige les références connues dans les résultats en cache et lit l'EAN des seules fiches des offres affichées,
   * une fois par fiche et par session (jamais le pool, jamais de nouvelle recherche fournisseur).
   */
  private syncReferences() {
    const ctx = this.referenceContext;
    const current = this.cache.get(this.selected);
    if (current && ctx.settled && ctx.index.size && this.readEans && (this.selected !== "top_price" || this.settled)) {
      const urls = [...new Set(shown(current).filter(isCentralePneusOffer).map(o => centralePneusProduct(o.productUrl)?.url)
        .filter((u): u is string => !!u && !this.eans.has(u)))].slice(0, 8);
      if (urls.length) {
        for (const u of urls) this.eans.set(u, "pending");
        void this.loadEans(urls, this.readEans);
      }
    }
    for (const [mode, value] of this.cache) {
      const requested = value.requested ? attachReference(value.requested, ctx) : null;
      const grid = value.grid.map(o => attachReference(o, ctx));
      if (requested !== value.requested || grid.some((o, i) => o !== value.grid[i])) this.cache.set(mode, { ...value, requested, grid });
    }
  }
  private async loadEans(urls: string[], read: EanReader) {
    let found: Record<string, string | null> = {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      found = await Promise.race([read(urls), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new PreloadTimeout()), EAN_WAIT_MS); })]);
    } catch { found = {}; } finally { if (timer) clearTimeout(timer); }
    if (!this.alive) return;
    // Une seule tentative par fiche : un échec reste « EAN non lu », sans relecture aux bascules.
    for (const u of urls) { const ean = found[u]; this.eans.set(u, validEan13(ean) ? ean : null); }
    this.syncReferences();
    this.changed();
  }
  get result(): ManualQuoteResult | null { return this.cache.get(this.selected) ?? null; }
  viewOf(mode: DirectQuoteSupplierMode): SourceView | null {
    const state = this.sources.find(s => s.mode === mode);
    return state ? sourceView(state, this.cache.get(mode) ?? null) : null;
  }
  /** Top Prix state, computed from the sources only: identical whether or not Top Prix is selected. */
  get topPriceView(): SourceView {
    if (!this.settled) return view("top_price", "pending");
    if (this.sources.every(s => s.status === "unavailable")) return view("top_price", "failed", "aucune source n’a répondu.");
    const top = this.cache.get("top_price");
    return top && [top.requested, ...top.grid].some(o => o?.available) ? view("top_price", "ready")
      : view("top_price", "empty", "aucune offre conforme pour cette dimension et ces indices.");
  }
  /** Explicit state of the selected consultation. */
  get selectedView(): SourceView {
    if (this.selected === "top_price") return this.topPriceView;
    return this.viewOf(this.selected) ?? view(this.selected, "failed", "fournisseur indisponible pour ce site.");
  }
  /** Finished consultations other than the selected one that did not answer normally. */
  get otherIssues(): SourceView[] {
    return this.sources.filter(s => s.mode !== this.selected && s.status === "unavailable")
      .map(s => ({ ...sourceView(s, null), contributes: (s.reply?.offers.length ?? 0) > 0 }));
  }
  cancel() { this.alive = false; }
  select(mode: QuoteSupplierMode) {
    if (mode !== "top_price" && !this.sources.some(s => s.mode === mode)) return;
    this.selected = mode;
    this.syncReferences();
    this.changed();
  }
  replace(result: ManualQuoteResult) { this.cache.set(this.selected, result); this.syncReferences(); this.changed(); }
  start() {
    if (this.started || !this.alive) return;
    this.started = true;
    // Invoke the selected supplier first, but don't let it block the others.
    const ordered = [...this.sources].sort((a, b) => Number(b.mode === this.selected) - Number(a.mode === this.selected));
    for (const state of ordered) void this.consult(state);
  }
  private async consult(state: SourceState) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const reply = await Promise.race([this.fetchSource(state.mode, this.snapshot), new Promise<SourceReply>((_, reject) => {
        timer = setTimeout(() => reject(new PreloadTimeout()), this.timeoutMs);
      })]);
      if (!this.alive) return;
      state.reply = reply;
      state.status = reply.ok ? "ready" : "unavailable";
    } catch (e) {
      if (!this.alive) return;
      state.status = "unavailable";
      state.timedOut = e instanceof PreloadTimeout;
      state.reply = { ok: false, offers: [], warning: e instanceof Error ? e.message : "Consultation impossible" };
    } finally { if (timer) clearTimeout(timer); }
    if (!this.alive) return;
    // Preserve the historical CentralePneus + local catalogue behaviour without fetching local twice.
    const pool = state.mode === "centralepneus" ? [...(state.reply?.offers ?? []), ...this.snapshot.engine.catalog] : state.reply?.offers ?? [];
    this.cache.set(state.mode, directQuoteFromOffers(this.snapshot, pool, state.reply?.warning ?? ""));
    const replies = this.sources.flatMap(s => s.reply?.offers ?? []);
    const warnings = dedupeMessages(this.sources.filter(s => s.status === "ready" && s.reply?.warning).map(s => `${s.mode} : ${s.reply?.warning}`));
    // Failed sources are reported once through otherIssues, never repeated in the Top Prix warning.
    const top = buildTopPriceFromOffers(this.snapshot, replies);
    const unclassified = unclassifiedBrands(top.pool.map(o => ({ brand: o.brand, tier: o.tier })), configuredTierMap(this.snapshot.engine.brands));
    const divergent = divergentSourceBrands(this.snapshot.engine.brands, top.pool);
    if (divergent.length) warnings.push(`Top prix — classements fournisseurs divergents (exclues, à vérifier) : ${divergent.join(", ")}.`);
    if (unclassified.length) warnings.push(`Top prix — marques non classées (exclues) : ${unclassified.join(", ")}.`);
    this.cache.set("top_price", { ...top, warning: warnings.join(" ") });
    this.syncReferences();
    this.changed();
  }
}

/** Serialize/coalesce the currently displayed revision; preload replies never enqueue writes. */
export class QuoteSelectionWriter<T> {
  private id: string | null = null;
  private pending: T | null = null;
  private running: Promise<void> | null = null;
  private alive = true;
  private creationAttempted = false;
  private latest: T | null = null;
  hasError = false;
  constructor(private readonly create: (value: T) => Promise<string | null>,
    private readonly update: (id: string, value: T) => Promise<void>,
    private readonly saved: (id: string) => void, private readonly failed: (error: unknown) => void,
    private readonly equal: (a: T, b: T) => boolean = Object.is) {}
  cancel() { this.alive = false; this.pending = null; }
  enqueue(value: T) {
    if (!this.alive) return;
    if (!this.hasError && this.latest !== null && this.equal(this.latest, value)) return;
    this.latest = value;
    this.pending = value;
    this.kick();
  }
  private kick() {
    if (this.running) return;
    this.running = this.drain().finally(() => {
      this.running = null;
      if (this.alive && this.pending !== null) this.kick();
    });
  }
  async flush() { while (this.running) await this.running; }
  private async drain() {
    while (this.alive && this.pending !== null) {
      const value = this.pending;
      this.pending = null;
      try {
        if (this.id) await this.update(this.id, value);
        else {
          if (this.creationAttempted) throw new Error("Création incertaine : vérifier l’historique avant de rechiffrer.");
          this.creationAttempted = true;
          this.id = await this.create(value);
          if (!this.id) throw new Error("Devis non enregistré.");
        }
        this.hasError = false;
        if (this.alive && this.id) this.saved(this.id);
      } catch (error) { this.hasError = true; this.failed(error); this.pending = null; return; }
    }
  }
}