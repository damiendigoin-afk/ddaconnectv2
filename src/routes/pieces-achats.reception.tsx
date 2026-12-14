import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { DocDropZone } from "@/components/parts/DocDropZone";
import { orderMarker } from "@/lib/receipt-lines";
import { partLinesOnly, readConfirmMessage } from "@/lib/purchase-validate";
import { ActiveSiteNote, Badge, btnGhost, btnPrimary, inputCls, numOrNull, OrPicker, SiteMismatchAlert, SupplierSelect, usePartsCtx, useSuppliers } from "@/components/parts/PartsUi";
import { completeSimplifiedOrder, receiveAllShipped, recordShipment } from "@/lib/parts";
import { filterBySupplier, hasPendingShipment, SHIPMENT_BANNER, shipmentQtyFromDoc, supplierFilterOptions, type ShipLine } from "@/lib/shipment-rules";
import { cancelReceipt, cancelReceiptIncident, findOrByNumber, getOrder, listOrders, listReceipts, listSupplierDocs, openRegularization, validateReceipt, type OrLite, type ReceiptLineInput } from "@/lib/parts";
import { CancelAction } from "@/components/parts/CancelAction";
import { ReceiptDocActions } from "@/components/parts/ReceiptDocActions";
import { listReceiptDocs } from "@/lib/receipt-docs";
import { receiptDocState } from "@/lib/receipt-docs-rules";
import { compareDocToOrder, guessDocumentSite, isBareSimplified, matchSupplier, pendingReceptionOrders, receptionSuggestions, searchPendingOrders, splitByExactRef } from "@/lib/parts-site";
import { docSiteText, READ_STAGE_LABEL, readPurchaseDoc, type ReadStage } from "@/lib/purchase-doc";
import { getSupplierDoc, prepareSupplierDocFile, updateSupplierDoc, uploadSupplierDoc, type SupplierDoc } from "@/lib/supplier-docs";
import { ensureSupplierByName } from "@/lib/suppliers";
import { docSupplierId } from "@/lib/supplier-identify";
import { DocSupplierLink } from "@/components/parts/DocSupplierLink";
import { DocOriginalButton } from "@/components/parts/DocOriginalButton";
import { isOverReceipt } from "@/lib/parts-rules";
import { blankReceiptLine, lineAnomalies, receiptLinesFromDoc } from "@/lib/receipt-lines";
import { requestedDossier } from "@/lib/parts-site";
import { Check } from "lucide-react";
import { findFrenchPlate, formatPlate, normalizePlate, plateAfterOrderPick, winmotorOrHistory } from "@/lib/plate";
import { supabase } from "@/integrations/supabase/client";
import { OrderLinesCompact } from "@/components/parts/OrderLinesCompact";
import { useBlMailAutoRead } from "@/components/parts/useBlMailAutoRead";
import { useMailAttachmentActions } from "@/components/parts/useMailAttachmentActions";
import { buildReceptionFeed, canReceiveMail, docMarker, docOrderLines, filterFeed } from "@/lib/reception-feed";
import { fetchReceptionDocs } from "@/lib/supplier-docs";
import { formatWorkshopDateTime } from "@/lib/datetime";
import { MultiOrderReception } from "@/components/parts/MultiOrderReception";
import { dispatchDocLines, type MoOrder } from "@/lib/multi-order-reception";
import { defaultFreeReference, linesAfterOrderPick } from "@/lib/receipt-lines";

export const Route = createFileRoute("/pieces-achats/reception")({
  validateSearch: (s: Record<string, unknown>): { order?: string; doc?: string } => ({
    ...(typeof s["order"] === "string" ? { order: s["order"] } : {}),
    ...(typeof s["doc"] === "string" ? { doc: s["doc"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Réception pièces — DDA Connect" },
      { name: "description", content: "Réception physique des pièces : depuis une commande, sans document ou avec BL/facture." },
      { property: "og:title", content: "Réception pièces — DDA Connect" },
      { property: "og:description", content: "Réception physique des pièces fournisseurs." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ReceptionPage,
});

const blank = blankReceiptLine;

type Mode = null | "order" | "physical" | "document";

function ReceptionPage() {
  const search = Route.useSearch();
  const [mode, setMode] = useState<Mode>(search.order ? "order" : null);
  const [orderId, setOrderId] = useState<string | null>(search.order ?? null);
  const [doc, setDoc] = useState<SupplierDoc | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<ReadStage | null>(null);
  const { actor, writeSite } = usePartsCtx();

  useEffect(() => {
    if (!search.doc) return;
    void getSupplierDoc(search.doc).then((d) => d && setDoc(d));
  }, [search.doc]);

  async function onFile(file: File) {
    if (!writeSite) return void toast.error("Choisissez le site actif dans la barre du haut.");
    setBusy(true);
    setStage("prepare");
    try {
      // Original envoyé en parallèle de la lecture (stockage seul, aucune fiche ni liaison métier).
      const prepared = prepareSupplierDocFile({ file, siteId: writeSite });
      prepared.catch(() => undefined);
      const r = await readPurchaseDoc(file, setStage);
      if (r.warning) toast.warning(r.warning);
      setStage("matching");
      // Le BL rejoint la file documents existante : fiche créée seulement après la lecture.
      const created = await uploadSupplierDoc({ file: r.file, extracted: { ...r.extracted, doc_kind: r.extracted.doc_kind ?? "bl" }, siteId: writeSite, userId: actor.userId, userName: actor.name, prepared });
      void prepared.then((p) => console.info("[purchase-read] storage_upload_ms", p.uploadMs)).catch(() => undefined);
      setDoc(created);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Dépôt impossible");
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  const reset = () => { setMode(null); setOrderId(null); setDoc(null); };

  return (
    <AppShell title="Réceptionner des pièces" subtitle="Pièces & achats" back={{ to: "/pieces-achats" }}>
      <div className="space-y-3">
        <ActiveSiteNote />
        {mode ? (
          <ReceiptForm mode={mode} initialOrder={orderId} doc={doc} onDone={reset} />
        ) : doc ? (
          <DocMatch doc={doc} onOrder={(id) => { setOrderId(id); setMode("order"); }} onNoOrder={() => setMode("document")} onCancel={reset} />
        ) : (
          <>
            <DocDropZone title="Scanner / déposer un BL" hint="Glissez-déposez le bon de livraison (PDF, photo, capture) : rapprochement automatique" busy={busy} busyLabel={stage ? READ_STAGE_LABEL[stage] : undefined} onFile={onFile} />
            <PendingOrderList onPick={(id) => { setOrderId(id); setMode("order"); }} onDoc={setDoc} />
            <button className={`${btnGhost} w-full`} onClick={() => setMode("physical")}>Réception physique sans document</button>
            <p className="text-xs text-muted-foreground">Seule la validation d'une réception physique fait bouger le stock. Un BL reçu par e-mail sans livraison ne change rien au stock.</p>
            <RecentReceipts />
          </>
        )}
      </div>
    </AppShell>
  );
}

function PendingOrderList({ onPick, onDoc }: { onPick: (id: string) => void; onDoc: (doc: SupplierDoc) => void }) {
  const { readSite, siteName, actor } = usePartsCtx();
  const suppliers = useSuppliers();
  const mailAct = useMailAttachmentActions();
  const auto = useBlMailAutoRead();
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  async function allArrived(id: string) {
    if (busyId || !window.confirm("Tout le reliquat expédié est physiquement arrivé au garage ? Le stock sera mis à jour et les pièces affectées à l'OR si prévu.")) return;
    setBusyId(id);
    try {
      const r = await receiveAllShipped(id, actor);
      toast.success(r ? "Réception physique validée — stock mis à jour" : "Rien à réceptionner");
      await qc.invalidateQueries();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Réception impossible");
    } finally {
      setBusyId(null);
    }
  }
  const q = useQuery({ queryKey: ["open-orders", readSite], queryFn: async () => pendingReceptionOrders(await listOrders({ siteId: readSite })) });
  // BL reçus (documents non traités du site), lus une fois : mêmes cartes, même filtre, même recherche que les commandes.
  const docs = useQuery({ queryKey: ["reception-docs", readSite], queryFn: () => fetchReceptionDocs(readSite), refetchInterval: 60_000 });
  const [supplierId, setSupplierId] = useState("");
  const [query, setQuery] = useState("");
  const supList = suppliers.data ?? [];
  const feed = buildReceptionFeed(
    q.data ?? [],
    docs.data ?? [],
    auto.pending.map((p) => ({ attachmentId: p.attachment.id, filename: p.attachment.filename, sent_at: p.mail.sent_at, from: p.mail.from_name ?? p.mail.from_address, subject: p.mail.subject, site_id: p.mail.effective_site_id, state: p.state, message: p.message, source: p })),
    (d) => { const id = docSupplierId(d.extracted, supList); const sup = id ? supList.find((x) => x.id === id) : null; return sup ? { id: sup.id, name: sup.name } : null; },
  );
  const options = supplierFilterOptions(feed);
  const bySupplier = filterBySupplier(feed, options.some((o) => o.id === supplierId) ? supplierId : "");
  // Recherche libre combinée au filtre fournisseur (intersection), sans nouvelle requête ni relecture.
  const shown = filterFeed(bySupplier, query);
  const searching = query.trim().length > 0;
  const loaded = !!q.data && !!docs.data;
  const readError = [q, docs].map((x) => (x.isError ? (x.error instanceof Error ? x.error.message : "Lecture impossible.") : null)).find(Boolean) ?? auto.error;
  async function openMailDoc(p: (typeof auto.pending)[number]) {
    // Import explicite habituel, réservé via la mémoire de session : jamais en concurrence avec la lecture automatique de la même PJ.
    const r = await auto.manual(p.attachment.id, () => mailAct.importAttachment(p.mail, p.attachment));
    const doc = r ? r.doc ?? (await getSupplierDoc(r.docId)) : null;
    if (doc) onDoc(doc);
  }
  return (
    <section className="space-y-2">
      <h2 className="text-xs font-bold uppercase text-muted-foreground">Commandes et BL en attente de réception</h2>
      {options.length ? (
        <select className={inputCls} aria-label="Filtrer par fournisseur" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          <option value="">Tous les fournisseurs ({feed.length})</option>
          {options.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.count})</option>)}
        </select>
      ) : null}
      {feed.length ? (
        <div className="relative">
          <input type="search" className={`${inputCls} pr-24`} aria-label="Rechercher une commande" placeholder="Repère, n° commande, référence ou désignation" value={query} onChange={(e) => setQuery(e.target.value)} />
          {searching ? <button type="button" onClick={() => setQuery("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md border-2 border-border bg-card px-2 py-1 text-xs font-extrabold uppercase">Effacer</button> : null}
        </div>
      ) : null}
      {readError ? <p role="alert" className="card-surface p-3 text-sm font-bold text-destructive">{readError}</p> : null}
      {loaded && !feed.length ? <p className="card-surface p-3 text-sm text-muted-foreground">Aucune commande ni BL en attente sur ce site.</p> : null}
      {feed.length && searching ? (
        <p className="text-xs font-bold" role="status" data-testid="order-search-count">
          {shown.length ? `${shown.length} résultat${shown.length > 1 ? "s" : ""} sur ${bySupplier.length}` : `Aucune commande ni BL ne correspond à « ${query.trim()} »${supplierId ? " chez ce fournisseur" : ""}.`}
        </p>
      ) : null}
      {shown.map((it) => {
        if (it.kind === "doc") {
          const d = it.doc;
          return (
            <div key={it.key} data-testid="feed-bl" className="rounded-xl border-2 border-border bg-card p-3 text-left text-sm">
              {/* Deux boutons distincts, jamais imbriqués : la carte ouvre la réception, le lien ouvre seulement le fichier d'origine. */}
              <button type="button" data-testid="feed-bl-open" className="block w-full text-left" onClick={() => onDoc(d)}>
              <div className="flex justify-between gap-2"><b>{it.suppliers?.name ?? "Fournisseur à préciser"}</b><span className="flex gap-1"><Badge tone="brand">{d.from_mail ? "BL reçu par e-mail" : "BL reçu"}</Badge>{d.extracted.requires_review ? <Badge tone="warn">À vérifier</Badge> : null}</span></div>
              <div className="text-xs text-muted-foreground">{siteName(d.site_id)} · {docMarker(d.extracted)} · {formatWorkshopDateTime(d.received_at)}</div>
              <OrderLinesCompact docLines lines={docOrderLines(d.extracted)} />
              </button>
              <DocOriginalButton doc={d} className="mt-2" />
            </div>
          );
        }
        if (it.kind === "mail") {
          const p = it.mail.source;
          return (
            <div key={it.key} data-testid="feed-bl-mail" className="rounded-xl border-2 border-dashed border-border bg-card p-3 text-sm">
              <div className="flex justify-between gap-2"><b className="truncate">{it.mail.from ?? "E-mail"}</b><Badge tone={it.mail.state === "failed" ? "warn" : "muted"}>{it.mail.state === "failed" ? "BL à lire" : it.mail.state === "reading" ? "Lecture du BL…" : it.mail.state === "queued" ? "BL en attente de lecture" : "BL non lu"}</Badge></div>
              <div className="text-xs text-muted-foreground">{siteName(it.mail.site_id)} · {it.mail.filename} · {formatWorkshopDateTime(it.mail.sent_at)}</div>
              {p.mail.site_conflict ? <p className="mt-1 text-xs font-bold" data-testid="feed-bl-mail-site-conflict">Garage à vérifier : l'adresse BL destinataire ne correspond pas au garage enregistré sur ce mail.</p> : null}
              {it.mail.state === "failed" ? <p className="mt-1 text-xs font-bold">{mailAct.failed[p.attachment.id] ?? it.mail.message}</p> : null}
              <div className="mt-2 flex flex-wrap gap-3 text-xs font-extrabold uppercase">
                <button type="button" className="underline disabled:opacity-50" disabled={mailAct.previewing === p.attachment.id} onClick={() => void mailAct.preview(p.attachment)}>{mailAct.previewing === p.attachment.id ? "Ouverture…" : "Voir le PDF"}</button>
                <button type="button" className="underline disabled:opacity-50" disabled={!canReceiveMail(it.mail.state, mailAct.importing !== null)} onClick={() => void openMailDoc(p)}>{mailAct.importing === p.attachment.id ? "Lecture…" : "Réceptionner"}</button>
              </div>
            </div>
          );
        }
        const o = it.order;
        return (
        <div key={it.key} className="rounded-xl border-2 border-border bg-card p-3 text-left text-sm">
          <button type="button" className="block w-full text-left" onClick={() => onPick(o.id)}>
          <div className="flex justify-between gap-2"><b>{(o.suppliers as { name: string } | null)?.name ?? "Fournisseur à préciser"}</b><span className="flex gap-1">{hasPendingShipment(o as never) ? <Badge tone="warn">Expédiée</Badge> : null}{o.status === "partial" ? <Badge tone="warn">Reliquat</Badge> : null}</span></div>
          <div className="text-xs text-muted-foreground">
            {siteName(o.site_id)} · {orderMarker(o as never)} · {new Date(o.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
          </div>
          <OrderLinesCompact lines={o.part_order_lines ?? []} order={o as never} />
          </button>
          {hasPendingShipment(o as never) ? (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <button type="button" className={btnPrimary} onClick={() => onPick(o.id)}>Confirmer la réception</button>
              <button type="button" className={btnGhost} disabled={busyId === o.id} onClick={() => void allArrived(o.id)}>{busyId === o.id ? "Réception…" : "Tout est arrivé"}</button>
            </div>
          ) : null}
        </div>
        );
      })}
    </section>
  );
}

/** Rapprochement BL ↔ commandes en attente du site actif. Jamais bloquant : il y a toujours une étape suivante. */
export function DocMatch({ doc, onOrder, onNoOrder, onCancel }: { doc: SupplierDoc; onOrder: (id: string) => void; onNoOrder: () => void; onCancel: () => void }) {
  const { writeSite, sites } = usePartsCtx();
  const suppliers = useSuppliers();
  const x0 = doc.extracted;
  const x0p = x0.plate ?? findFrenchPlate([x0.handwritten_notes, ...(x0.lines ?? []).map((l) => l.label)].filter(Boolean).join(" | ")); const x = { ...x0, plate: x0p ? formatPlate(x0p) : null };
  const orders = useQuery({ queryKey: ["open-orders-match", writeSite], queryFn: () => listOrders({ siteId: writeSite }) });
  // Lecture à vérifier : seule une fiche rattachée explicitement compte, jamais une reconnaissance automatique par le nom.
  const sup = x.requires_review
    ? (suppliers.data ?? []).find((s) => s.id === x.supplier_id) ?? null
    : matchSupplier(x.supplier, suppliers.data ?? []) ?? (suppliers.data ?? []).find((s) => s.id === docSupplierId(x, suppliers.data ?? [])) ?? null;
  // Immat lue : OR ouverts du site rattachés au véhicule (signal immat pour une commande simplifiée sans plaque).
  const plateKeyDoc = x.plate ? normalizePlate(x.plate) : "";
  const plateOrs = useQuery({
    queryKey: ["plate-ors", writeSite, plateKeyDoc],
    enabled: plateKeyDoc.length >= 5,
    queryFn: async () => {
      const { data: vs } = await supabase.from("vehicles").select("id").eq("plate_normalized", plateKeyDoc).limit(5);
      const ids = (vs ?? []).map((v) => v.id);
      if (!ids.length) return [] as string[];
      let q = supabase.from("repair_orders").select("or_number, status").in("vehicle_id", ids).limit(20);
      if (writeSite) q = q.eq("site_id", writeSite);
      const { data } = await q;
      return (data ?? []).filter((r) => r.or_number && r.status !== "cancelled").map((r) => r.or_number as string);
    },
  });
  const xm = { ...x, supplier_id: x.supplier_id ?? sup?.id ?? null, plate_or_numbers: plateOrs.data ?? [] };
  // Fournisseur non identifié avec certitude : confirmation d'abord, aucun rapprochement proposé.
  const needSupplier = !xm.supplier_id;
  const sugg = receptionSuggestions(xm, needSupplier ? [] : orders.data ?? [], writeSite);
  const docLines = x.lines ?? [];
  // BL regroupant plusieurs commandes : répartition ligne par ligne (fournisseur identique d'abord).
  const multi = needSupplier ? null : dispatchDocLines({ ...xm, lines: partLinesOnly(xm.lines) }, (orders.data ?? []) as unknown as MoOrder[], writeSite);
  const showMulti = !!multi && (multi.groups.length >= 2 || (multi.groups.length >= 1 && multi.ambiguous.length > 0));
  const unread = [!x.supplier && !sup ? "fournisseur" : null, !(x.invoice_number || x.delivery_note_number || x.document_number) ? "n° document" : null, !x.document_date ? "date" : null, !docLines.length ? "lignes pièces" : null].filter(Boolean);
  const [manual, setManual] = useState(false);
  const [q, setQ] = useState("");
  // Association jamais directe : un clic « Rapprocher » ouvre la confirmation explicite avec le détail des écarts.
  const [pending, setPending] = useState<string | null>(null);
  const found = manual ? searchPendingOrders(orders.data ?? [], q, writeSite, 20, xm) : [];
  const orderBtn = (o: (typeof sugg.certain)[number]["order"], tone: "ok" | "warn" | null, reasons?: string[]) => {
    const meta = o as unknown as { comment?: string | null; created_by_name?: string | null; requested_or_number?: string | null; plate?: string | null; supplier_order_ref?: string | null; order_mode?: string | null };
    return (
      <div key={o.id} className="rounded-lg border-2 border-border p-2 text-left text-xs">
        {tone && isBareSimplified(o as never) && (meta.requested_or_number || (o.repair_orders as { or_number: string | null } | null)?.or_number) ? (
          <p className="mb-1 text-sm font-extrabold">Commande simplifiée trouvée — {(o.suppliers as { name: string } | null)?.name ?? "Fournisseur ?"} · OR {meta.requested_or_number ?? (o.repair_orders as { or_number: string | null } | null)?.or_number} · commandée le {new Date(o.created_at).toLocaleDateString("fr-FR")}</p>
        ) : null}
        {tone ? <><Badge tone={tone}>{tone === "ok" ? "Certaine" : "Correspondance probable"}</Badge>{" "}</> : null}
        {meta.order_mode === "simplified" ? <><Badge tone="muted">Front office</Badge>{" "}</> : null}
        <b>{(o.suppliers as { name: string } | null)?.name ?? "Fournisseur ?"}</b> · {orderMarker(o as never)} · {new Date(o.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
        {reasons?.length ? <span className="block font-semibold">Pourquoi : {reasons.join(" + ")}</span> : null}
        <span className="block text-muted-foreground">
          {meta.created_by_name ? `Créée par ${meta.created_by_name} · ` : ""}
          OR/dossier demandé : {meta.requested_or_number ?? (o.repair_orders as { or_number: string | null } | null)?.or_number ?? "—"} · Immat : {meta.plate ?? "—"} · N° commande fournisseur : {meta.supplier_order_ref ?? "—"}
        </span>
        {meta.comment ? <span className="block font-semibold">Commentaire : {meta.comment}</span> : null}
        <OrderLinesCompact lines={o.part_order_lines ?? []} order={(o.part_order_lines ?? []).length ? (o as never) : null} />
        {pending === o.id ? <MatchConfirm doc={xm} order={o as never} onConfirm={() => onOrder(o.id)} onCancel={() => setPending(null)} /> : null}
        <div className="mt-2 flex gap-2">
          <button type="button" className={`${btnPrimary} flex-1`} onClick={() => setPending(o.id)}>Rapprocher…</button>
          <Link to="/pieces-achats/commande/$orderId" params={{ orderId: o.id }} target="_blank" className={`${btnGhost} flex-1 text-center`}>Voir la commande</Link>
        </div>
      </div>
    );
  };
  return (
    <div className="card-surface space-y-3 p-4">
      <p className="text-xs font-extrabold uppercase text-muted-foreground">Document lu : {doc.file_name}</p>
      <DocOriginalButton doc={doc} />
      <SiteMismatchAlert docSite={guessDocumentSite(docSiteText(x), sites)} />
      <div className="text-xs space-y-1">
        {x.supplier ? <><p>Fournisseur lu : <b>{x.supplier}</b>{sup && sup.name !== x.supplier ? <> → fiche <b>{sup.name}</b></> : null}</p><DocSupplierLink extracted={x} docId={doc.id} /></> : <p>Fournisseur : <b>{sup?.name ?? "non lu"}</b></p>}
        <p>{x.doc_kind === "facture" ? "Facture" : x.doc_kind === "bl" ? "BL" : "Document"} n° <b>{x.invoice_number ?? x.delivery_note_number ?? x.document_number ?? "—"}</b> · Date : <b>{x.document_date ? new Date(x.document_date).toLocaleDateString("fr-FR") : "—"}</b> · N° commande fournisseur : <b>{x.order_reference ?? "—"}</b>{x.total_ht != null ? <> · Total HT : <b>{x.total_ht.toFixed(2)} €</b></> : null}{x.shipping_ht ? <> (dont port {x.shipping_ht.toFixed(2)} €)</> : null}</p>
        <p>Repères atelier (aides au rapprochement, facultatifs) — OR / dossier : <b>{x.or_number ?? "—"}</b> · Immat : <b>{x.plate ?? "—"}</b></p>
        {docLines.length ? (
          <ul className="rounded border border-border p-1">
            {docLines.map((l, i) => {
              const bad = (x.suspect_lines ?? []).includes(i);
              const fee = l.line_kind === "fee";
              return <li key={i} className={bad ? "text-status-warn" : undefined}>{fee ? <><Badge tone="muted">Frais</Badge>{" "}</> : null}<b>{l.quantity ?? "?"} ×</b> {fee && !l.reference ? "" : l.reference ?? "réf ?"}{l.variant_code ? ` [${l.variant_code}]` : ""} — {l.label ?? "—"}{l.amount != null ? ` · HT ${l.amount.toFixed(2)} €` : ""}{l.unit_price != null ? ` · PU ${l.unit_price.toFixed(2)} €` : ""}{bad ? " · à vérifier" : ""}</li>;
            })}
          </ul>
        ) : null}
        {x.secondary_refs?.length ? <p className="text-muted-foreground">Réf. BL source : {x.secondary_refs.join(", ")}</p> : null}
        {x.requires_review ? (
          <div className="rounded border-2 border-status-warn p-2 text-status-warn">
            <p className="font-extrabold">Lecture à vérifier — aucun rattachement ni rapprochement automatique</p>
            {x.review_reasons?.length ? <ul className="list-disc pl-4">{x.review_reasons.map((a, i) => <li key={i}>{a}</li>)}</ul> : null}
            <p>Contrôlez le fournisseur, le n° et la date du document, puis confirmez le fournisseur avant de rapprocher.</p>
          </div>
        ) : null}
        {x.control_alerts?.length ? (
          <div role="alert" className="rounded border-2 border-status-warn p-2">
            <p className="font-extrabold">Lecture à vérifier</p>
            <ul className="list-disc pl-4">{x.control_alerts.map((a, i) => <li key={i}>{a}</li>)}</ul>
            <p className="text-muted-foreground">Ces valeurs ne sont pas considérées comme fiables : contrôlez-les (et corrigez les quantités / prix) à l'étape de réception.</p>
          </div>
        ) : null}
        {unread.length ? <p className="text-status-warn">Non lu (à compléter si besoin) : {unread.join(", ")}</p> : null}
      </div>
      {orders.isLoading ? <p className="text-sm text-muted-foreground">Recherche des commandes…</p> : null}

      {needSupplier && orders.data ? (
        <div className="rounded-lg border-2 border-status-warn p-3">
          <p className="text-sm font-extrabold">Fournisseur à confirmer</p>
          <p className="text-xs text-muted-foreground">Sélectionnez ou créez la fiche fournisseur exacte (établissement) ci-dessus : aucun rapprochement n'est proposé tant que le fournisseur n'est pas certain.</p>
        </div>
      ) : showMulti && xm.supplier_id ? (
        <MultiOrderReception readWarning={readConfirmMessage(x)} doc={{ ...xm, supplier_id: xm.supplier_id }} docId={doc.id} blNumber={x.delivery_note_number ?? x.document_number ?? null} shippedOn={x.document_date ?? null} orders={(orders.data ?? []) as unknown as MoOrder[]} onDone={onCancel} />
      ) : sugg.hasExact ? (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase text-muted-foreground">Correspondance certaine</p>
          {sugg.certain.map((m) => orderBtn(m.order, "ok", m.reasons))}
        </div>
      ) : sugg.probable.length ? (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase text-muted-foreground">{sugg.ambiguous ? "Plusieurs commandes possibles — choisissez la bonne" : "Correspondance probable — confirmez"}</p>
          {sugg.probable.map((m) => orderBtn(m.order, "warn", m.reasons))}
        </div>
      ) : orders.data ? (
        <div className="rounded-lg border-2 border-status-warn p-3">
          <p className="text-sm font-extrabold">Aucun rapprochement exact trouvé</p>
          <p className="text-xs text-muted-foreground">Vous pouvez renseigner vos propres repères puis réceptionner quand même.</p>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <button className={`${btnPrimary} w-full`} onClick={onNoOrder}>{sugg.hasExact ? "Réceptionner sans commande" : "Continuer sans rapprochement"}</button>
        <button className={`${btnGhost} w-full`} onClick={() => setManual((v) => !v)}>Rechercher une commande manuellement</button>
      </div>

      {manual ? (
        <div className="space-y-2 rounded-lg border-2 border-border p-2">
          <p className="text-xs font-bold uppercase text-muted-foreground">Commandes correspondantes / récentes</p>
          <input className={inputCls} autoFocus placeholder="Fournisseur, n° commande, OR, immat, réf. pièce, désignation, commentaire / créateur" aria-label="Recherche de commande" value={q} onChange={(e) => setQ(e.target.value)} />
          <p className="text-xs text-muted-foreground">Toutes les commandes non soldées du site (détaillées, importées et front office), les plus proches du document en premier.</p>
          {orders.isLoading ? <p className="text-xs text-muted-foreground">Chargement des commandes…</p> : found.length ? <ManualOrderList found={found} doc={xm} render={(o) => orderBtn(o, null)} /> : <p className="text-xs text-muted-foreground">{(orders.data ?? []).length ? "Aucune commande en attente ne correspond." : "Aucune commande en attente sur ce site."}</p>}
        </div>
      ) : null}

      {x.plate ? <PlateInfo plate={x.plate} /> : null}
      <button className="w-full text-xs underline" onClick={onCancel}>Annuler</button>
    </div>
  );
}

/** Liste manuelle : commandes à référence exacte d'abord ; les autres repliées quand il en existe. */
function ManualOrderList<T extends Parameters<typeof splitByExactRef>[0][number]>({ found, doc, render }: { found: T[]; doc: Parameters<typeof splitByExactRef>[1]; render: (o: T) => ReactNode }) {
  const { exact, others } = splitByExactRef(found, doc);
  if (!exact.length) return <>{others.map(render)}</>;
  return (
    <>
      {exact.map(render)}
      {others.length ? (
        <details className="rounded border border-border p-1 text-xs">
          <summary className="cursor-pointer font-bold">Autres commandes du fournisseur, sans référence commune ({others.length})</summary>
          <div className="space-y-2 pt-2">{others.map(render)}</div>
        </details>
      ) : null}
    </>
  );
}

const GAP_LABEL: Record<string, string> = {
  ok: "conforme au reliquat", partial: "réception partielle", over: "au-delà du reliquat", qty_unknown: "quantité à vérifier",
  not_ordered: "absente de la commande", not_in_doc: "non livrée sur ce BL (reliquat)", already_received: "déjà totalement reçue",
};

/** Confirmation explicite avant association BL ↔ commande : références, quantités, reliquats et écarts. */
function MatchConfirm({ doc, order, onConfirm, onCancel }: { doc: Parameters<typeof compareDocToOrder>[0]; order: Parameters<typeof compareDocToOrder>[1] & { supplier_order_ref?: string | null }; onConfirm: () => void; onCancel: () => void }) {
  const { rows, gaps } = compareDocToOrder(doc, order);
  const refGap = order.supplier_order_ref && doc.order_reference && order.supplier_order_ref.replace(/\W/g, "").toUpperCase() !== doc.order_reference.replace(/\W/g, "").toUpperCase();
  return (
    <div className="mt-2 space-y-2 rounded-lg border-2 border-brand p-2" role="dialog" aria-label="Confirmer le rapprochement">
      <p className="text-sm font-extrabold">Associer ce document à cette commande ?</p>
      {rows.length ? (
        <table className="w-full text-xs">
          <thead><tr className="text-left text-muted-foreground"><th>Réf.</th><th>BL</th><th>Cdé</th><th>Déjà reçu</th><th>Reliquat</th><th>État</th></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={r.status === "ok" ? "" : "text-status-warn font-semibold"}>
                <td>{r.reference}{r.designation ? <span className="block font-normal text-muted-foreground">{r.designation}</span> : null}</td>
                <td>{r.qty_doc ?? "—"}</td><td>{r.qty_ordered ?? "—"}</td><td>{r.qty_already}</td><td>{r.remaining ?? "—"}</td><td>{GAP_LABEL[r.status]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="text-xs text-muted-foreground">Aucune référence comparable (commande simplifiée ou BL sans référence lisible) : vérifiez les pièces à l'étape suivante.</p>}
      {refGap ? <p className="text-xs font-semibold text-status-warn">N° commande fournisseur différent : BL {doc.order_reference} / commande {order.supplier_order_ref}</p> : null}
      <p className="text-xs text-muted-foreground">{gaps ? `${gaps} écart(s) signalé(s). ` : ""}Les quantités restent modifiables à l'étape suivante ; rien n'est enregistré avant la validation de la réception.</p>
      <div className="flex gap-2">
        <button type="button" className={`${btnPrimary} flex-1`} onClick={onConfirm}>Confirmer l'association</button>
        <button type="button" className={`${btnGhost} flex-1`} onClick={onCancel}>Annuler</button>
      </div>
    </div>
  );
}

/** Immatriculation lue sur le document : véhicule, OR DDA et historique WinMotor connus (lecture seule, jamais de rattachement). */
function PlateInfo({ plate }: { plate: string }) {
  const key = normalizePlate(plate);
  const q = useQuery({
    queryKey: ["plate-info", key],
    queryFn: async () => {
      const [{ data: v }, { data: wm }] = await Promise.all([
        supabase.from("vehicles").select("id, brand, model").eq("plate_normalized", key).limit(1).maybeSingle(),
        supabase.from("winmotor_invoices").select("or_number, invoice_date").eq("plate_normalized", key).order("invoice_date", { ascending: false }).limit(20),
      ]);
      const { data: ors } = v ? await supabase.from("repair_orders").select("id, or_number").eq("vehicle_id", v.id).order("created_at", { ascending: false }).limit(3) : { data: [] };
      return { v, ors: ors ?? [], wm: winmotorOrHistory(wm ?? []) };
    },
  });
  const d = q.data;
  return (
    <div className="rounded-lg border-2 border-brand p-2 text-xs space-y-0.5">
      <p>Immatriculation détectée : <b>{plate}</b></p>
      {d?.v ? <p>Véhicule DDA : {[d.v.brand, d.v.model].filter(Boolean).join(" ") || "connu"}{d.ors.length ? ` · OR ${d.ors.map((o) => o.or_number ?? "en attente").join(", ")}` : ""}</p> : null}
      {d?.wm.length ? (
        <p>Véhicule connu dans l'historique WinMotor · dernier OR connu <b>{d.wm[0]!.or_number}</b> du {new Date(d.wm[0]!.date).toLocaleDateString("fr-FR")}
          {d.wm.length > 1 ? ` (précédents : ${d.wm.slice(1, 4).map((o) => o.or_number).join(", ")})` : ""} — historique, pas forcément l'OR en cours.</p>
      ) : null}
      {d && !d.v && !d.wm.length ? <p className="text-muted-foreground">Véhicule inconnu de la base et de WinMotor : la plaque sera conservée sur la réception pour rapprochement ultérieur.</p> : null}
    </div>
  );
}

function RecentReceipts() {
  const { siteName, actor, readSite } = usePartsCtx();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["part-receipts", readSite], queryFn: () => listReceipts(readSite) });
  const rows = q.data ?? [];
  const dq = useQuery({ queryKey: ["receipt-docs", rows.map((r) => `${r.id}:${r.source_document_id ?? ""}`).join(",")], enabled: rows.length > 0, queryFn: () => listReceiptDocs(rows) });
  return (
    <section className="space-y-2 pt-2">
      <h2 className="text-xs font-bold uppercase text-muted-foreground">Réceptions récentes</h2>
      {rows.map((r) => {
        const docs = dq.data?.get(r.id) ?? [];
        const ds = receiptDocState(r, docs);
        const orNum = (r.repair_orders as { or_number: string | null } | null)?.or_number ?? null;
        const supName = (r.suppliers as { name: string } | null)?.name ?? null;
        return (
        <div key={r.id} className={`rounded-xl border-2 border-border bg-card p-3 text-sm ${r.status === "cancelled" ? "opacity-60" : ""}`}>
          <div className="flex justify-between gap-2">
            <b className={r.status === "cancelled" ? "line-through" : ""}>{supName ?? "Fournisseur ?"}</b>
            {r.status === "cancelled" ? <Badge tone="bad">Annulée</Badge> : r.status === "incident" ? <Badge tone="bad">Incident</Badge> : ds === "awaiting" ? <Badge tone="warn">En attente de document</Badge> : ds === "invoice_to_check" ? <Badge tone="brand">Facture à contrôler</Badge> : ds === "doc_received" ? <Badge tone="ok">Document reçu</Badge> : <Badge tone="ok">Validée</Badge>}
          </div>
          <div className="text-xs text-muted-foreground">
            {siteName(r.site_id)} · {new Date(r.received_at).toLocaleString("fr-FR")} · {r.received_by_name}
            {orNum ? ` · OR ${orNum}` : ""}
            {r.plate ? ` · ${r.plate}` : ""}
          </div>
          <div className="text-xs">{(r.part_receipt_lines ?? []).map((l) => `${l.qty_received}× ${l.physical_reference ?? l.designation ?? "?"}`).join(", ") || r.comment}</div>
          {r.status === "cancelled" ? (
            <p className="text-xs font-bold">Annulée le {r.cancelled_at ? new Date(r.cancelled_at).toLocaleString("fr-FR") : "?"} par {r.cancelled_by_name ?? "?"} — {r.cancel_reason}</p>
          ) : null}
          {r.order_id ? <Link to="/pieces-achats/commande/$orderId" params={{ orderId: r.order_id }} className="text-xs underline">Voir la commande</Link> : null}
          {r.status !== "cancelled" ? (
            <ReceiptDocActions actor={actor} docs={docs} receipt={{ id: r.id, site_id: r.site_id, supplier_id: r.supplier_id, order_id: r.order_id, source_document_id: r.source_document_id, plate: r.plate, supplier_name: supName, or_number: orNum, lines: r.part_receipt_lines ?? [] }} />
          ) : null}
          {r.status === "validated" ? (
            <button className="ml-3 text-xs underline" onClick={async () => { const why = window.prompt("Incident (ex. livré au mauvais site) — motif :"); if (!why) return; await cancelReceiptIncident(r.id, r.site_id, why, actor); qc.invalidateQueries({ queryKey: ["part-receipts"] }); toast.success("Incident enregistré — pensez à corriger le stock si nécessaire."); }}>Signaler incident</button>
          ) : null}
          {r.status !== "cancelled" ? (
            <CancelAction
              label="Annuler la réception"
              warning={`Annuler cette réception ? Le stock sera remis dans l'état précédent par des mouvements inverses${r.order_id ? " et le reliquat de la commande sera rouvert" : ""}. L'historique est conservé.`}
              onConfirm={async (why) => {
                const res = await cancelReceipt(r.id, why, actor);
                void qc.invalidateQueries({ queryKey: ["part-receipts"] });
                void qc.invalidateQueries({ queryKey: ["part-orders"] });
                return `Réception annulée — ${res.reversed_movements} mouvement(s) de stock inversé(s)`;
              }}
            />
          ) : null}
        </div>
        );
      })}
    </section>
  );
}

function ReceiptForm({ mode, initialOrder, doc, onDone }: { mode: "order" | "physical" | "document"; initialOrder: string | null; doc: SupplierDoc | null; onDone: () => void }) {
  const { actor, writeSite, siteName } = usePartsCtx();
  const suppliers = useSuppliers();
  const qc = useQueryClient();
  const x = doc?.extracted ?? {};
  const [site, setSite] = useState<string | null>(writeSite);
  const [orderId, setOrderId] = useState<string | null>(initialOrder);
  const [supplier, setSupplier] = useState("");
  const [orv, setOrv] = useState<{ or: OrLite | null; plate: string; vehicleId: string | null }>({ or: null, plate: x.plate ? formatPlate(x.plate) : "", vehicleId: null });
  // Immat lue (y compris par le second passage) : préremplie sans attendre « Chercher », jamais écrasée si déjà saisie.
  useEffect(() => { if (x.plate) setOrv((v) => (v.plate.trim() ? v : { ...v, plate: formatPlate(x.plate!) })); }, [x.plate]);
  const [docId, setDocId] = useState(doc?.id ?? "");
  const [packages, setPackages] = useState("");
  const [comment, setComment] = useState("");
  const [dossier, setDossier] = useState(x.or_number ?? "");
  const [supplierRef, setSupplierRef] = useState(x.order_reference && x.order_reference !== x.or_number ? x.order_reference : "");
  const [freeRef, setFreeRef] = useState(defaultFreeReference(x as { customer_reference?: string | null }));
  const [checked, setChecked] = useState<Record<number, boolean>>({});
  const [orderLinesRaw, setOrderLinesRaw] = useState<ShipLine[]>([]);
  const [lines, setLines] = useState<ReceiptLineInput[]>(() => {
    if (mode === "order") return [];
    const fromDoc = receiptLinesFromDoc(x.lines);
    return fromDoc.length ? fromDoc : [blank()];
  });

  // Pré-remplissage depuis le BL : fournisseur connu et OR existant (jamais de création d'OR).
  useEffect(() => {
    if (!doc || mode === "order") return;
    if (x.or_number) void findOrByNumber(x.or_number).then((o) => { if (o) setOrv((v) => ({ or: o, plate: plateAfterOrderPick(v.plate, x.plate, o.plate, false), vehicleId: o.vehicle_id })); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc?.id]);
  useEffect(() => {
    if (!doc || supplier || mode === "order") return;
    const id = docSupplierId(x, suppliers.data ?? []);
    if (id) setSupplier(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suppliers.data, doc?.id]);
  const [busy, setBusy] = useState(false);

  const openOrders = useQuery({ queryKey: ["open-orders", site], enabled: mode === "order", queryFn: async () => (await listOrders({ siteId: site })).filter((o) => o.status === "ordered" || o.status === "partial") });
  const docs = useQuery({ queryKey: ["supplier-docs", site], enabled: mode === "document", queryFn: () => listSupplierDocs(site) });

  useEffect(() => {
    if (!orderId) return;
    void getOrder(orderId).then((o) => {
      if (site && o.site_id !== site) toast.warning(`Commande du site ${siteName(o.site_id)} : la réception sera faite sur ce site.`);
      setSite(o.site_id);
      setSupplier(o.supplier_id ?? "");
      setDossier(o.requested_or_number ?? "");
      setOrv({ or: o.repair_order_id ? { id: o.repair_order_id, or_number: (o.repair_orders as { or_number: string | null } | null)?.or_number ?? null, site_id: o.site_id, vehicle_id: o.vehicle_id, plate: o.plate } : null, plate: plateAfterOrderPick(orv.plate, x.plate, o.plate, false), vehicleId: o.vehicle_id });
      const dest = o.destination === "or" ? (o.repair_order_id ? "or" : "unknown") : o.destination;
      setOrderLinesRaw((o.part_order_lines ?? []) as ShipLine[]);
      // Prérempli = quantité attendue dans ce colis (document rapproché sinon reliquat) ; rien n'est enregistré avant « Réceptionner ».
      setLines(linesAfterOrderPick(o.part_order_lines ?? [], x.lines, dest as ReceiptLineInput["destination"], !!doc));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const set = (i: number, p: Partial<ReceiptLineInput>) => { setChecked((c) => ({ ...c, [i]: false })); setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l))); };
  const reqOr = requestedDossier(orv.or, dossier);

  const docNumber = x.delivery_note_number ?? x.invoice_number ?? x.document_number ?? null;
  const shipPlan = doc && orderId ? shipmentQtyFromDoc(orderLinesRaw, x.lines) : [];
  const shippedLeft = (l: ReceiptLineInput) => Math.max(0, (l.qty_shipped ?? 0) - (l.qty_already_received ?? 0));
  const anyShippedLeft = lines.some((l) => shippedLeft(l) > 0);

  async function ship() {
    if (!orderId || !doc || busy) return;
    let plan = shipPlan;
    if (!plan.length && !orderLinesRaw.length) {
      // Commande simplifiée sans ligne : le BL la complète (réf/désignation/qté/PA), puis l'expédition est enregistrée.
      const added = await completeSimplifiedOrder(orderId, x.lines ?? []).catch(() => []);
      plan = shipmentQtyFromDoc(added as never, x.lines);
    }
    if (!plan.length) return void toast.error("Aucune ligne du document ne correspond aux lignes de la commande.");
    setBusy(true);
    try {
      const r = await recordShipment({ order_id: orderId, source_document_id: doc.id, lines: plan, shipped_on: x.document_date ?? null, document_number: docNumber }, actor);
      toast.success(r.recorded ? "Expédition enregistrée — aucune réception ni mouvement de stock. Confirmez à l'arrivée physique." : "Expédition déjà enregistrée pour ce document");
      qc.invalidateQueries();
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (busy) return;
    if (!site) return void toast.error("Choisissez le site actif dans la barre du haut.");
    if (!lines.some((l) => l.qty_received > 0)) return void toast.error(doc && orderId ? "Aucune quantité « Reçue maintenant ». Si les pièces ne sont pas encore arrivées, enregistrez l'expédition." : "Saisissez la quantité reçue maintenant.");
    const over = lines.filter((l) => isOverReceipt(l.qty_expected, l.qty_received));
    const readWarning = doc ? readConfirmMessage(x) : null;
    if (readWarning && !window.confirm(readWarning)) return;
    if (over.length && !window.confirm(`Sur-réception : ${over.map((l) => `${l.physical_reference} attendu ${l.qty_expected} / reçu ${l.qty_received}`).join(", ")}. Confirmer les quantités réellement reçues ?`)) return;
    setBusy(true);
    try {
      // Fournisseur détecté sur le BL mais non sélectionné : rattachement/création à la validation.
      let supplierId = supplier || null;
      if (!supplierId && x.supplier) {
        supplierId = await ensureSupplierByName(x.supplier);
        if (supplierId) { setSupplier(supplierId); void qc.invalidateQueries({ queryKey: ["suppliers-list"] }); }
      }
      const receiptId = await validateReceipt({
        site_id: site,
        supplier_id: supplierId,
        order_id: orderId,
        repair_order_id: orv.or?.id ?? null,
        vehicle_id: orv.vehicleId,
        plate: orv.plate.trim() ? formatPlate(orv.plate) : null,
        source_document_id: docId || null,
        receipt_type: docId ? "document" : "physical_without_document",
        packages: packages.trim() || null,
        comment: comment.trim() || null,
        requested_or_number: reqOr,
        supplier_order_ref: supplierRef.trim() || null,
        free_reference: freeRef.trim() || null,
        lines: lines.map((l) => ({ ...l, destination: l.destination === "or" && !orv.or ? "unknown" : l.destination })),
      }, actor);
      // Rien ne bloque : ce qui manque part dans « À régulariser », avec les repères saisis.
      const markers = [reqOr && `Dossier/OR ${reqOr}`, orv.plate.trim() && `Immat ${orv.plate.trim()}`, supplierRef.trim() && `Cde fournisseur ${supplierRef.trim()}`, freeRef.trim() && `Repère ${freeRef.trim()}`].filter(Boolean).join(" · ");
      if (!orderId && docId) await openRegularization({ site_id: site, kind: "reception_sans_commande", source_table: "part_receipts", source_id: receiptId, repair_order_id: orv.or?.id ?? null, supplier_id: supplierId, plate: orv.plate.trim() || null, comment: `Réception faite depuis un BL sans commande DDA${markers ? ` — ${markers}` : " — aucun repère saisi"}` }, actor);
      if (!supplier && !orderId) await openRegularization({ site_id: site, kind: "commande_sans_fournisseur", source_table: "part_receipts", source_id: receiptId, plate: orv.plate.trim() || null, comment: "Réception sans fournisseur identifié" }, actor);
      if (docId) await updateSupplierDoc(docId, { status: "a_verifier" }).catch(() => undefined);
      toast.success("Réception validée — stock mis à jour");
      qc.invalidateQueries();
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-surface space-y-3 p-4">
      <p className="text-xs font-extrabold uppercase text-muted-foreground">Réception sur {site ? siteName(site) : "?"}{doc ? ` · BL ${doc.file_name}` : ""}</p>
      {doc ? <DocOriginalButton doc={doc} /> : null}
      {mode === "order" && !orderId ? (
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase text-muted-foreground">Commandes en attente</p>
          {(openOrders.data ?? []).map((o) => (
            <button key={o.id} className="block w-full rounded-lg border-2 border-border p-2 text-left text-sm" onClick={() => setOrderId(o.id)}>
              <b>{(o.suppliers as { name: string } | null)?.name}</b> · {orderMarker(o as never)} · {new Date(o.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
               <OrderLinesCompact lines={o.part_order_lines ?? []} order={o as never} />
            </button>
          ))}
          {openOrders.data && !openOrders.data.length ? <p className="text-sm text-muted-foreground">Aucune commande en attente sur ce site.</p> : null}
        </div>
      ) : null}
      {mode !== "order" || orderId ? (
        <>
          {doc && mode !== "order" && !supplier && x.supplier ? <DocSupplierLink extracted={x} docId={doc.id} onLinked={setSupplier} /> : null}
          {mode !== "order" ? <SupplierSelect value={supplier} onChange={setSupplier} /> : null}
          {mode === "document" && !doc ? (
            <select className={inputCls} value={docId} onChange={(e) => setDocId(e.target.value)}>
              <option value="">— BL / facture déposé —</option>
              {(docs.data ?? []).map((d) => <option key={d.id} value={d.id}>{d.file_name} · {new Date(d.created_at).toLocaleDateString("fr-FR")}</option>)}
            </select>
          ) : null}
          {doc && orderId ? (
            <div className="rounded-lg border-2 border-status-warn p-2 text-xs">
              <p className="font-extrabold">{SHIPMENT_BANNER}</p>
              <p>Ce document prouve l'expédition{x.document_date ? ` du ${new Date(x.document_date).toLocaleDateString("fr-FR")}` : ""}, pas l'arrivée au garage. Enregistrez l'expédition maintenant ; la réception se confirme quand les pièces sont là.</p>
            </div>
          ) : null}
          {doc ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border-2 border-border bg-muted p-2 text-xs md:grid-cols-5">
              <p>Fournisseur<br /><b>{(suppliers.data ?? []).find((s) => s.id === (supplier || docSupplierId(x, suppliers.data ?? [])))?.name ?? x.supplier ?? "—"}</b></p>
              <p>BL n°<br /><b>{x.delivery_note_number ?? x.document_number ?? "—"}</b></p>
              <p>N° commande fournisseur<br /><b>{x.order_reference && x.order_reference !== x.or_number ? x.order_reference : "—"}</b></p>
              <p>N° dossier / OR WinMotor<br /><b>{orv.or?.or_number ?? (dossier || x.or_number) ?? "—"}</b></p>
              <p>Immatriculation<br /><b>{orv.plate || x.plate || "—"}</b></p>
            </div>
          ) : null}
          <div className="space-y-2 rounded-lg border-2 border-border p-2">
            <p className="text-xs font-bold uppercase text-muted-foreground">Vos repères (facultatifs, modifiables)</p>
            <OrPicker value={orv} onChange={setOrv} initialNumber={dossier || x.or_number || null} onNumberChange={setDossier} />
            {mode !== "order" ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <input className={inputCls} placeholder="N° commande fournisseur" aria-label="N° commande fournisseur" value={supplierRef} onChange={(e) => setSupplierRef(e.target.value)} />
                <input className={inputCls} placeholder="Repère libre / référence client" aria-label="Repère libre / référence client" value={freeRef} onChange={(e) => setFreeRef(e.target.value)} />
              </div>
            ) : null}
            {mode !== "order" && normalizePlate(orv.plate).length >= 5 ? <PlateInfo plate={orv.plate} /> : null}
          </div>
          {!orv.or ? (
            <p className="rounded-lg border-2 border-border bg-muted p-2 text-xs font-bold">
              {reqOr ? `Dossier ${reqOr} — aucun OR DDA rattaché : conservé pour le rapprochement à la facture WinMotor. ` : "Aucun OR DDA rattaché. "}La validation reste possible : les pièces entrent en stock et la réception part dans « À régulariser ».
            </p>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <input className={inputCls} placeholder="Colis / cartons (facultatif)" value={packages} onChange={(e) => setPackages(e.target.value)} />
            <input className={inputCls} placeholder="Commentaire" aria-label="Commentaire" value={comment} onChange={(e) => setComment(e.target.value)} />
          </div>
           <div className="hidden grid-cols-[1.05fr_1.65fr_0.5fr_0.5fr_0.5fr_0.55fr_0.65fr_0.8fr_0.9fr_auto] gap-1 px-1 text-[10px] font-extrabold uppercase text-muted-foreground md:grid">
             <span>Référence</span><span>Désignation</span><span>Commandée</span><span>Expédiée</span><span>Déjà reçue</span><span>Reçue maintenant</span><span>PA HT</span><span>État</span><span>Destination</span><span>Ctrl</span>
          </div>
          {lines.map((l, i) => {
            const anomalies = lineAnomalies(l);
            const ok = !!checked[i];
            const cell = "h-9 w-full rounded-md border-2 border-border bg-card px-2 text-xs";
            return (
              <div key={i} className={`rounded-lg border-2 p-2 md:p-1 ${ok ? "border-status-ok" : "border-border"}`}>
                 <div className="grid grid-cols-2 gap-1 md:grid-cols-[1.05fr_1.65fr_0.5fr_0.5fr_0.5fr_0.55fr_0.65fr_0.8fr_0.9fr_auto] md:items-center">
                  <input className={cell} aria-label="Référence" placeholder="Référence" value={l.physical_reference} onChange={(e) => set(i, { physical_reference: e.target.value })} />
                  <input className={`${cell} col-span-2 md:col-span-1 order-first md:order-none`} aria-label="Désignation" placeholder="Désignation" value={l.designation} onChange={(e) => set(i, { designation: e.target.value })} />
                   <span className="flex h-9 items-center text-xs"><span className="text-muted-foreground md:hidden">Commandée :&nbsp;</span>{l.qty_ordered ?? l.qty_expected ?? "—"}</span>
                   <span className="flex h-9 items-center text-xs"><span className="text-muted-foreground md:hidden">Expédiée :&nbsp;</span>{l.order_line_id ? (l.qty_shipped ?? 0) : "—"}</span>
                   <span className="flex h-9 items-center text-xs"><span className="text-muted-foreground md:hidden">Déjà reçue :&nbsp;</span>{l.qty_already_received ?? 0}</span>
                   <input className={cell} aria-label="Qté reçue maintenant" inputMode="decimal" value={l.qty_received} onChange={(e) => { const q = numOrNull(e.target.value) ?? 0; set(i, { qty_received: q, allocate_qty: q }); }} />
                  <input className={cell} aria-label="PA HT" placeholder="PA HT" inputMode="decimal" value={l.unit_cost ?? ""} onChange={(e) => set(i, { unit_cost: numOrNull(e.target.value) })} />
                  <select className={cell} aria-label="État" value={l.condition} onChange={(e) => set(i, { condition: e.target.value as ReceiptLineInput["condition"] })}>
                    <option value="usable">Utilisable</option>
                    <option value="damaged_return">Endommagée</option>
                    <option value="to_check">À vérifier</option>
                  </select>
                  <select className={cell} aria-label="Destination" value={l.destination} onChange={(e) => set(i, { destination: e.target.value as ReceiptLineInput["destination"] })}>
                    <option value="or">Pour l'OR</option>
                    <option value="stock">Stock</option>
                    <option value="store_sale">Vente magasin</option>
                    <option value="unknown">Inconnue</option>
                  </select>
                  <button type="button" aria-label={ok ? "Ligne contrôlée" : "Marquer contrôlée"} title={ok ? "Contrôlée" : "À contrôler"} onClick={() => setChecked((c) => ({ ...c, [i]: !ok }))} className={`flex h-9 items-center justify-center gap-1 rounded-md border-2 px-2 text-xs font-extrabold uppercase ${ok ? "border-status-ok bg-status-ok text-primary-foreground" : "border-border"}`}>
                    <Check className="h-4 w-4" /><span className="md:hidden">{ok ? "Contrôlée" : "OK"}</span>
                  </button>
                </div>
                {anomalies.length ? <div className="mt-1 flex flex-wrap gap-1">{anomalies.map((a) => <Badge key={a} tone="warn">{a}</Badge>)}</div> : null}
                {l.destination === "or" && l.condition === "usable" && orv.or ? (
                  <label className="mt-1 flex items-center gap-2 text-xs">Qté à affecter à l'OR {orv.or.or_number}
                    <input className="h-8 w-20 rounded-md border-2 border-border bg-card px-2 text-xs" inputMode="decimal" value={l.allocate_qty} onChange={(e) => set(i, { allocate_qty: numOrNull(e.target.value) ?? 0 })} />
                  </label>
                ) : null}
              </div>
            );
          })}
          <button type="button" className={btnGhost} onClick={() => setLines((ls) => [...ls, blank()])}>+ Pièce reçue</button>
          {anyShippedLeft ? (
            <button type="button" className={`${btnGhost} w-full`} onClick={() => setLines((ls) => ls.map((l) => { const q = shippedLeft(l); return q > 0 ? { ...l, qty_received: q, allocate_qty: q } : l; }))}>Tout est arrivé (reliquat expédié)</button>
          ) : null}
          {doc && orderId ? (
            <button type="button" className={`${btnGhost} w-full`} onClick={() => void ship()} disabled={busy}>Pièces pas encore arrivées : enregistrer l'expédition (sans réception)</button>
          ) : null}
          <div className="grid grid-cols-2 gap-2">
            <button className={btnGhost} onClick={onDone}>Annuler</button>
            <button className={btnPrimary} onClick={submit} disabled={busy}>{busy ? "Réception…" : "Réceptionner"}</button>
          </div>
        </>
      ) : null}
    </div>
  );
}
