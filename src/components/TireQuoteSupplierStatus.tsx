import { AlertTriangle, CheckCircle2, Clock, Loader2 } from "lucide-react";

import type { QuotePreloadSession, SourceView } from "@/lib/tire-quote-preload";
import type { QuoteSupplierMode } from "@/lib/tire-quotes";

type Props = { session: QuotePreloadSession; label: (mode: QuoteSupplierMode) => string };

function selectedText(view: SourceView, name: string, session: QuotePreloadSession): string {
  const progress = `${session.completed}/${session.sources.length} sources consultées`;
  if (view.mode === "top_price") {
    if (view.kind === "pending") return `Comparaison provisoire · ${progress}`;
    if (view.kind === "ready") return `Comparaison terminée · ${progress}`;
    return `Top Prix : ${view.message}`;
  }
  if (view.kind === "pending") return `Consultation ${name} en cours…`;
  if (view.kind === "ready") return `${name} : consultation terminée.`;
  if (view.kind === "empty") return `${name} a répondu : ${view.message}`;
  if (view.kind === "timeout") return `${name} : délai dépassé, ${view.message} Relancez le chiffrage ou changez de fournisseur.`;
  return `${name} indisponible : ${view.message}`;
}

/** Explicit state of the selected consultation; other consultations' issues stay separate and discreet. */
export function TireQuoteSupplierStatus({ session, label }: Props) {
  const view = session.selectedView;
  const name = label(session.selected);
  const others = session.otherIssues;
  const warning = session.result?.warning ?? "";
  const bad = view.kind === "failed" || view.kind === "timeout";
  const Icon = view.kind === "pending" ? Loader2 : view.kind === "ready" ? CheckCircle2 : view.kind === "timeout" ? Clock : AlertTriangle;
  const top = session.selected === "top_price";
  return (
    <div className="space-y-1">
      <p role="status" data-state={view.kind}
        className={`flex items-start gap-1.5 text-xs ${bad ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
        <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${view.kind === "pending" ? "animate-spin" : ""}`} aria-hidden />
        <span className="min-w-0">{selectedText(view, name, session)}</span>
      </p>
      {others.length ? (
        <div className="text-xs text-muted-foreground" data-testid="other-consultations">
          <p>{top ? "Sources de la comparaison en difficulté :" : `Autres consultations — sans effet sur ${name} :`}</p>
          <ul className="list-disc pl-5">
            {others.map(o => <li key={o.mode}>{label(o.mode)} : {o.kind === "timeout" ? "délai dépassé" : "indisponible"}{top ? o.contributes ? ", offres déjà reçues conservées" : ", aucune offre retenue" : ""} — {o.message}</li>)}
          </ul>
        </div>
      ) : null}
      {view.kind === "ready" && warning ? <p className="text-xs text-muted-foreground" data-testid="quote-warning">{warning}</p> : null}
    </div>
  );
}
