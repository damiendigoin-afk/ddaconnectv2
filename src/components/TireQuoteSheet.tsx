/**
 * Fiche devis pneus imprimable. Aucun calcul ici : les offres affichées sont
 * exactement celles produites par le moteur de chiffrage existant.
 */
import type { SevenOffer } from "@/lib/tires";
import { MOUNT_LABEL, districashPortalLink, supplierProductLink } from "@/lib/tires";
import { siteHeader, type Site } from "@/lib/sites";
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { TireOrderDialog } from "@/components/TireOrderDialog";
import { canOrderOffer } from "@/lib/tire-supplier-order";
import { offerDiscountStatus, offerPriceLines, UNIT_HT_LABEL } from "@/lib/tire-quote-display";
import { hiddenEntrySlots } from "@/lib/tire-quote-entry-visibility";
import { faurieOfferRef, isFaurieOffer, openFaurieAndCopy, type FaurieCopyResult } from "@/lib/faurie-portal-link";


export type TireQuoteHeader = {
  site: Site | null;
  siteLabel: string;
  createdAt: string;
  userName: string | null;
  size: string;
  quantity: number;
  requestedBrand: string | null;
  customerName: string | null;
  plate: string | null;
  vehicleLabel: string | null;
  loadIndex: string | null;
  speedIndex: string | null;
};

function euro(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${Number(v).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/**
 * `internal` : affiche, à l'écran seulement, le lien fournisseur de chaque offre.
 * Ce bloc est masqué à l'impression et n'existe jamais dans les documents client.
 */
export function TireQuoteSheet({
  header,
  offers,
  internal = false,
  quoteId = null,
  rotate,
}: {
  header: TireQuoteHeader;
  offers: SevenOffer[];
  internal?: boolean;
  /** Devis enregistré source (traçabilité de la commande interne). */
  quoteId?: string | null;
  /** Top prix, écran interne : « Autre marque, même gamme » (null = pas de bouton). */
  rotate?: ((slot: string) => { disabled: boolean; reason: string; onClick: () => void; onPrev?: () => void } | null) | undefined;
}) {
  const h = siteHeader(header.site);
  const hidden = hiddenEntrySlots(offers);
  const date = new Date(header.createdAt).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return (
    <section className="card-surface space-y-4 p-4 print:border-0 print:p-0 print:shadow-none">
      <header className="flex items-start justify-between gap-3 border-b border-border pb-3">
        <div>
          <div className="text-base font-extrabold uppercase tracking-wide">
            {header.site ? h.title : header.siteLabel}
          </div>
          {h.lines.map((l) => (
            <div key={l} className="text-xs text-muted-foreground">
              {l}
            </div>
          ))}
        </div>
        <div className="text-right text-xs text-muted-foreground">
          <div className="text-sm font-bold uppercase text-foreground">Devis pneumatiques</div>
          <div>{date}</div>
          {header.userName ? <div>{header.userName}</div> : null}
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Dimension</dt>
          <dd className="font-bold">
            {header.size}
            {header.loadIndex || header.speedIndex
              ? ` ${header.loadIndex ?? ""}${header.speedIndex ?? ""}`
              : ""}
          </dd>
        </div>
        <div>
          <dt className="text-xs uppercase text-muted-foreground">Quantité</dt>
          <dd className="font-bold">{header.quantity} pneu{header.quantity > 1 ? "s" : ""}</dd>
        </div>
        {header.customerName ? (
          <div>
            <dt className="text-xs uppercase text-muted-foreground">Client</dt>
            <dd className="font-bold">{header.customerName}</dd>
          </div>
        ) : null}
        {header.plate || header.vehicleLabel ? (
          <div>
            <dt className="text-xs uppercase text-muted-foreground">Véhicule</dt>
            <dd className="font-bold">{[header.vehicleLabel, header.plate].filter(Boolean).join(" · ")}</dd>
          </div>
        ) : null}
        {header.requestedBrand ? (
          <div>
            <dt className="text-xs uppercase text-muted-foreground">Marque demandée</dt>
            <dd className="font-bold">{header.requestedBrand}</dd>
          </div>
        ) : null}
      </dl>

      <div className="space-y-2">
        {offers.map((o) => {
          const hide = hidden.get(o.slot);
          if (hide) {
            const r = internal ? rotate?.(o.slot) ?? null : null;
            if (!r || r.disabled) return null;
            return (
              <div key={o.slot} data-testid="entry-hidden-row" className="flex items-center justify-between gap-2 rounded-lg border border-dashed border-border p-2 text-xs text-muted-foreground print:hidden">
                <span className="min-w-0">{o.title} masquée du devis client — {hide === "unavailable" ? "indisponible" : "prix non inférieur au milieu de gamme"}</span>
                <RotateButton r={r} />
              </div>
            );
          }
          return (
          <div
            key={o.slot}
            className="min-w-0 rounded-lg border border-border p-3 print:break-inside-avoid"
          >
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-sm font-extrabold uppercase">{o.title}</div>
              <div className="flex items-center gap-1.5">
                <div className="text-base font-extrabold">{o.available ? euro(o.totalTtc) : "—"}</div>
                {internal ? <RotateButton r={rotate?.(o.slot) ?? null} /> : null}
              </div>
            </div>
            {o.available ? (
              <div className="whitespace-normal wrap-anywhere text-xs text-muted-foreground">
                {[o.brand, o.model, o.size, [o.loadIndex, o.speedIndex].filter(Boolean).join("")]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            ) : (
              <div className="text-xs text-muted-foreground">{o.unavailableReason}</div>
            )}
            {isFaurieOffer(o) && faurieOfferRef(o) ? (
              <div className="whitespace-normal wrap-anywhere text-xs text-muted-foreground">Réf. Renault : {faurieOfferRef(o)}</div>
            ) : null}
            {o.available ? (
              <div className="mt-1 space-y-0.5 text-xs">
                <div className="font-bold text-foreground" data-testid="unit-ht">
                  {UNIT_HT_LABEL} : {euro(offerPriceLines(o).unitSellHt)}
                </div>
                <DiscountLine offer={o} />
                <div className="text-muted-foreground">
                  Pneus : {o.quantity} × {euro(offerPriceLines(o).unitSellHt)} HT = {euro(offerPriceLines(o).tiresHt)} HT ({euro(o.tiresTtc)} TTC)
                </div>
                <div className="text-muted-foreground">
                  {o.mountTtc != null ? `${MOUNT_LABEL} (main-d'œuvre) : ${euro(o.mountTtc)} TTC` : "Montage non paramétré"}
                  {` · Total : ${euro(o.totalTtc)} TTC`}
                </div>
              </div>
            ) : null}
            {internal && o.available ? <SupplierLink offer={o} order={{ size: header.size, plate: header.plate, quoteId }} /> : null}
          </div>
          );
        })}
      </div>

      <p className="text-[10px] leading-snug text-muted-foreground">
        Prix TTC indicatifs, sous réserve de disponibilité au moment de la commande. Montage, équilibrage et
        prestations associées selon le forfait indiqué. Devis valable 15 jours.
      </p>
    </section>
  );
}

/**
 * Lien interne vers la fiche fournisseur réellement consultée. La référence
 * fournisseur (`supplierRef`) reste une donnée interne de traçabilité : elle
 * n'est jamais affichée ni copiable dans l'interface.
 */
function SupplierLink({ offer, order }: { offer: SevenOffer; order?: { size: string; plate: string | null; quoteId: string | null } }) {
  const link = supplierProductLink(offer);
  const portal = link ? null : districashPortalLink(offer);
  const [open, setOpen] = useState(false);
  return (
    <div data-internal-only className="mt-1 flex items-center justify-end gap-3 text-[11px] print:hidden">
      {order && canOrderOffer(offer) ? (
        <button type="button" onClick={() => setOpen(true)} className="rounded-md border border-border px-2 py-0.5 font-bold hover:bg-secondary">
          Commander chez DC
        </button>
      ) : null}
      {open && order ? <TireOrderDialog offer={offer} size={order.size} quoteId={order.quoteId} defaultPlate={order.plate} onClose={() => setOpen(false)} /> : null}
      {portal ? (
        <a
          href={portal.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          {portal.label} ↗
        </a>
      ) : link ? (
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          Commander chez le fournisseur ({link.label}) ↗
        </a>
      ) : isFaurieOffer(offer) ? (
        <FaurieOpenButton offer={offer} />
      ) : (
        <span className="text-muted-foreground/70">Lien fournisseur indisponible</span>
      )}
    </div>
  );
}

function FaurieOpenButton({ offer }: { offer: SevenOffer }) {
  const ref = faurieOfferRef(offer);
  const [result, setResult] = useState<FaurieCopyResult | null>(null);
  const [prevRef, setPrevRef] = useState(ref);
  if (prevRef !== ref) {
    setPrevRef(ref);
    setResult(null);
  }
  const onClick = () => {
    const clip = typeof navigator !== "undefined" && navigator.clipboard ? navigator.clipboard.writeText.bind(navigator.clipboard) : null;
    const { copy } = openFaurieAndCopy(ref, { open: (u, t, f) => window.open(u, t, f), writeText: clip });
    void copy.then(setResult);
  };
  return (
    <span className="flex flex-col items-end gap-0.5">
      <button type="button" onClick={onClick} className="font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground">
        Ouvrir Faurie et copier la référence ↗
      </button>
      {result?.status === "copied" ? (
        <span role="status" className="text-muted-foreground">Référence copiée : {result.ref}</span>
      ) : result?.status === "copy_failed" ? (
        <span role="alert" className="text-destructive">
          Copie impossible, sélectionnez la référence : <span className="select-all font-mono text-foreground">{result.ref}</span>
        </span>
      ) : result?.status === "no_ref" ? (
        <span role="status" className="text-muted-foreground">Référence indisponible pour cette offre</span>
      ) : null}
    </span>
  );
}

function RotateButton({ r }: { r: { disabled: boolean; reason: string; onClick: () => void; onPrev?: () => void } | null }) {
  if (!r) return null;
  return (
    <button
      type="button"
      data-internal-only
      aria-label="Autre marque, même gamme"
      title={r.disabled ? r.reason : "Autre marque, même gamme — Clic gauche : suivante · clic droit : précédente"}
      disabled={r.disabled}
      onClick={r.onClick}
      onContextMenu={(e) => {
        // Uniquement sur ce bouton : marque précédente au lieu du menu natif.
        e.preventDefault();
        if (!r.disabled) r.onPrev?.();
      }}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 print:hidden"
    >
      <RefreshCw className="h-3.5 w-3.5" aria-hidden />
    </button>
  );
}

/** Même état de remise que les documents client ; la raison d'absence n'est montrée qu'ici, en interne. */
function DiscountLine({ offer }: { offer: SevenOffer }) {
  const status = offerDiscountStatus(offer);
  if (!status) return null;
  if (status.kind === "unavailable")
    return <div className="text-muted-foreground" data-testid="discount-status">{status.label}{offer.referenceNote ? ` (${offer.referenceNote})` : ""}</div>;
  return (
    <div className="text-muted-foreground" data-testid="discount-status">
      <span className={status.kind === "discount" ? "font-bold text-foreground" : undefined}>{status.label}</span>
      {` · Tarif de référence ${euro(status.referenceTtc)} TTC / pneu (${status.source})`}
    </div>
  );
}
