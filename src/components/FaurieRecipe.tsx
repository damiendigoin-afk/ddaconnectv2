import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { Plug, Search, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { searchFaurieReference, testFaurieCatalogue } from "@/lib/faurie.functions";
import {
  FAURIE_OUTCOME_LABEL, FAURIE_WITNESSES, faurieMoney, faurieQuantity, faurieStock,
  normalizeFaurieReference, validFaurieReference,
  type FaurieArticleKind, type FaurieDiagnostic, type FauriePrice,
} from "@/lib/faurie-recipe";

export function FaurieRecipe({ siteId }: { siteId: string }) {
  const test = useServerFn(testFaurieCatalogue);
  const search = useServerFn(searchFaurieReference);
  const [kind, setKind] = useState<FaurieArticleKind>("pneu");
  const [reference, setReference] = useState("7711647762");
  const [result, setResult] = useState<FaurieDiagnostic | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const generation = useRef(0);
  const catalogueVerified = result?.origin === "server" &&
    ["catalogue_verified", "found", "replacement", "not_found"].includes(result.outcome);

  function selectReference(value: string, nextKind = kind) {
    generation.current += 1;
    setReference(value);
    setKind(nextKind);
    setResult(null);
  }

  async function run(action: "connection" | "search") {
    if (lock.current) return;
    const ref = action === "search" ? normalizeFaurieReference(reference) : null;
    if (ref !== null) setReference(ref);
    const started = Date.now();
    const base = { siteId, action, reference: ref, kind: action === "search" ? kind : null,
      at: new Date().toISOString(), httpStatus: null, article: null };
    if (ref !== null && !validFaurieReference(ref)) {
      setResult({ ...base, origin: "local", stage: "validation_locale", outcome: "local_invalid", durationMs: 0,
        message: "Référence attendue : 1 à 60 lettres, chiffres ou tirets. Aucun appel serveur ou Faurie effectué." });
      return;
    }
    lock.current = true;
    setBusy(true);
    setResult(null);
    const current = ++generation.current;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const response = await Promise.race([
        action === "connection" ? test({ data: { siteId } })
          : search({ data: { siteId, kind, reference: ref ?? "" } }),
        new Promise<FaurieDiagnostic>((resolve) => { timer = setTimeout(() => resolve({ ...base,
          origin: "local", stage: "configuration", outcome: "timeout", durationMs: Date.now() - started,
          at: new Date().toISOString(), message: "Délai d’attente DDA dépassé ; aucune réponse fournisseur confirmée." }), 50_000); }),
      ]);
      if (current === generation.current) setResult(response);
    } catch {
      if (current === generation.current) setResult({ ...base, origin: "local", stage: "configuration",
        outcome: "unusable", durationMs: Date.now() - started, at: new Date().toISOString(),
        message: "Vérification DDA impossible : vérifiez vos droits administrateur, l’accès à Castels et votre connexion. Aucune réponse Faurie confirmée." });
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div aria-label="Recette catalogue Faurie Castels" className="space-y-4 border-t border-border pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">Catalogue vérifié : {catalogueVerified ? "Oui" : "À tester"}</p>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void run("connection")}>
          {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Plug />} Tester la connexion
        </Button>
      </div>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run("search"); }}>
        <div role="group" aria-label="Type d’article" className="flex flex-wrap gap-2">
          {(["piece", "pneu"] as const).map((value) => <Button key={value} type="button" size="sm"
            variant={kind === value ? "default" : "outline"} aria-pressed={kind === value} disabled={busy}
            onClick={() => selectReference(reference, value)}>{value === "piece" ? "Pièce Renault" : "Pneu"}</Button>)}
        </div>
        <label className="block space-y-1 text-xs">Référence exacte
          <Input value={reference} onChange={(e) => selectReference(e.target.value)} disabled={busy}
            maxLength={120} autoComplete="off" spellCheck={false} />
        </label>
        <Button size="sm" type="submit" disabled={busy || !reference.trim()}>
          {busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Search />}
          {busy ? "Vérification…" : "Rechercher une référence"}
        </Button>
      </form>
      <div className="space-y-2">
        <h3 className="text-xs font-semibold">Références témoins — repères portail du 28/11/2026, non relus</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {FAURIE_WITNESSES.map((w) => <Button key={w.reference} size="sm" variant="outline" disabled={busy}
            className="h-auto min-h-12 justify-start whitespace-normal text-left" onClick={() => selectReference(w.reference, w.kind)}>
            <span className="min-w-0"><span className="block font-semibold">{w.reference}</span>
              <span className="block text-xs text-muted-foreground">{w.label}{w.observed ? " · observé" : " · candidat à confirmer"}</span></span>
          </Button>)}
        </div>
      </div>
      {busy ? <p role="status" className="text-xs text-muted-foreground">Vérification depuis DDA Connect — Castels…</p> : null}
      {result ? <FaurieRecipeResult result={result} /> : null}
    </div>
  );
}

function PriceField({ title, price, dda = false }: { title: string; price: FauriePrice | null; dda?: boolean }) {
  return <div className="space-y-1 border-l-2 border-border pl-3">
    <dt className="text-xs font-semibold">{title}</dt>
    <dd className="break-words text-sm">{dda && !price ? "Non disponible" : faurieMoney(price)}</dd>
    <dd className="text-xs text-muted-foreground">Base fiscale : {price?.taxBasis ?? "Non communiqué"}</dd>
    <dd className="text-xs text-muted-foreground">Provenance : {price?.source ?? (dda ? "Aucun tarif ou règle applicable confirmé" : "Non communiqué")}</dd>
    {price?.promotion ? <dd className="text-xs">Promotion : {price.promotion}</dd> : null}
  </div>;
}

export function FaurieRecipeResult({ result: r }: { result: FaurieDiagnostic }) {
  const a = r.article;
  return <div role="status" className="space-y-3 border-t border-border pt-3">
    <p className="text-sm font-bold">{FAURIE_OUTCOME_LABEL[r.outcome]}</p>
    <p className="text-xs text-muted-foreground">{r.origin === "fixture" ? "SIMULATION — aucune consultation réelle" : r.origin === "server" ? "Contrôle serveur DDA" : "Validation locale DDA"} · Castels · {new Date(r.at).toLocaleString("fr-FR")}</p>
    <p className="text-xs text-muted-foreground">Étape : {r.stage} · Durée : {r.durationMs} ms · HTTP fournisseur : {r.httpStatus ?? "Non communiqué"}</p>
    <p className="text-xs">{r.message}</p>
    {r.reference ? <p className="text-xs">Référence demandée : <strong>{r.reference}</strong></p> : null}
    {a ? <>
      <div><h3 className="break-all text-base font-bold">{a.reference}</h3><p className="break-words text-sm">{a.designation?.trim() ? a.designation : "Désignation non communiquée"}</p></div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <PriceField title="Prix d’achat Faurie — unitaire" price={a.purchase} />
        <PriceField title="Prix catalogue Faurie — unitaire" price={a.catalogue} />
        <PriceField title="Prix de vente client DDA — unitaire" price={a.ddaSale} dda />
        <div className="space-y-1 border-l-2 border-border pl-3">
          <dt className="text-xs font-semibold">Disponibilité Faurie</dt>
          <dd className="text-sm">{faurieStock(a.availability) === "out_of_stock" ? "En rupture" : a.availability.status ?? "Non communiqué"}</dd>
          <dd className="text-xs">Quantité : {faurieQuantity(a.availability.quantity) ?? "Non communiqué"}</dd>
          <dd className="text-xs text-muted-foreground">Délai : {a.availability.leadTime ?? "Non communiqué"} · Périmètre : {a.availability.scope ?? "Non communiqué"}</dd>
        </div>
      </dl>
      {a.tyre ? <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">{Object.entries({ Marque: a.tyre.brand, Modèle: a.tyre.model,
        Dimension: a.tyre.dimension, Indices: a.tyre.indices, Saison: a.tyre.season }).map(([key, value]) => <div key={key}><dt className="font-semibold">{key}</dt><dd>{value ?? "Non communiqué"}</dd></div>)}</dl> : null}
    </> : null}
  </div>;
}