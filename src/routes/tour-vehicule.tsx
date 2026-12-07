import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Camera, ChevronLeft, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { DocIdentify, type DocIdentifyResult } from "@/components/DocIdentify";
import { EntitySearch, type EntityPick } from "@/components/EntitySearch";
import { OrCard } from "@/components/OrCard";
import { TourRow } from "@/components/RecentTours";
import { EMPTY_TOUR_SEARCH, TourSearchForm } from "@/components/TourSearchForm";
import { fetchRecentOrders, fetchRecentTours } from "@/lib/queries";
import { refPrefillByVehicle } from "@/lib/refbase";
import { localDocText } from "@/lib/doc-text.browser";
import { orScanNeedsRetry } from "@/lib/doc-rules";
import { blobToDataUrl, compressImage } from "@/lib/photo";
import { ocrRepairOrder } from "@/lib/ocr.functions";
import { afterTourEnsure, decideTourScan, parseRepairOrderScan } from "@/lib/or-scan-decision";
import { ensureWinmotorDossier } from "@/lib/or-dossier";
import { useOrScanConfirm } from "@/components/OrScanConfirm";
import { finishOrScan, prepareOrScan, scanIxellio } from "@/lib/or-scan-flow";
import { useSite } from "@/lib/site-context";
import { useAuth } from "@/lib/auth";
import { startQuickTour } from "@/lib/quick-tour";
import { prioritizeRefVehicleIdentity } from "@/lib/refbase";

export const Route = createFileRoute("/tour-vehicule")({
  validateSearch: (search: Record<string, unknown>): { vehicle_id?: string } =>
    typeof search["vehicle_id"] === "string" && search["vehicle_id"]
      ? { vehicle_id: search["vehicle_id"] as string }
      : {},
  head: () => ({
    meta: [
      { title: "Tour Véhicule — DDA Connect" },
      {
        name: "description",
        content:
          "Module Tour Véhicule : créez une intervention, scannez une plaque et suivez les tours récents.",
      },
      { property: "og:title", content: "Tour Véhicule — DDA Connect" },
      {
        property: "og:description",
        content: "Créez un OR, scannez une plaque et démarrez un tour véhicule atelier.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ModuleHome,
});

const MAX = 5;

function ModuleHome() {
  const navigate = useNavigate();
  const { vehicle_id: vehicleIdParam } = Route.useSearch();
  const [tab, setTab] = useState<"tours" | "drafts" | "ors">("tours");
  const [applied, setApplied] = useState(EMPTY_TOUR_SEARCH);
  const [globalSearch, setGlobalSearch] = useState(false);
  const { site } = useSite();
  const { displayName, user, profile } = useAuth();
  const [scanning, setScanning] = useState(false);
  const { confirm: confirmScan, dialog: confirmDialog } = useOrScanConfirm();

  /** Entrée rapide : photo d'une plaque OU d'un OR papier. Le tour ne demande jamais d'OR ; DDA ne crée aucun OR. */
  async function quickScan(file: File | undefined) {
    if (!file) return;
    setScanning(true);
    try {
      const dataUrl = await blobToDataUrl(await compressImage(file, 1800, 0.9));
      const res = await ocrRepairOrder({ data: { text: await localDocText(dataUrl, "scan.jpg", orScanNeedsRetry), dataUrl } });
      if (!res.ok) { toast.error(`${res.error} Saisissez l'immatriculation.`); navigate({ to: "/or/nouveau", search: { plate: "" } }); return; }
      const scan = parseRepairOrderScan(res.json);
      const d = decideTourScan({ or_number: scan.or_number, plate: scan.plate });
      if (d.kind === "none") { toast.error(d.note); navigate({ to: "/or/nouveau", search: { plate: "" } }); return; }
      // Plaque seule : même journal, Ixellio et écran de vérification ; aucun dossier créé sur une lecture non validée.
      const orNumber = d.kind === "ensure_or" ? d.or_number : null;
      const read = { ...scan.data, vehicle: await prioritizeRefVehicleIdentity(scan.data.vehicle) };
      // Contrôles + journal privé ; confirmation seulement en cas de doute (plaque, marque/modèle, client).
      const prep = prepareOrScan({ data: read, orNumber: orNumber, trace: res.trace, siteId: site?.id, entry: "tour", userName: displayName || null, dataUrl });
      let data = prep.data;
      // Ixellio (serveur, identifiants stockés) dès que la plaque est valide ; jamais bloquant.
      const ix = await scanIxellio(prep.data, orNumber);
      // Écran de vérification toujours affiché : les dates restent contrôlables même sans doute.
      {
        const c = await confirmScan(data, [...prep.doubts, ...ix.doubts], orNumber, ix.cross);
        if (!c) { finishOrScan(prep.log, read, null, "cancelled"); toast.message("Lecture annulée : rien n'a été créé."); return; }
        data = c;
      }
      const plate = (data.vehicle["plate"] as string | undefined) ?? null;
      if (!orNumber) {
        finishOrScan(prep.log, read, data, "plate_only");
        if (!plate) { toast.error("Immatriculation illisible — saisissez-la."); navigate({ to: "/or/nouveau", search: { plate: "" } }); return; }
        const t = await startQuickTour({ plate, userId: user?.id, userName: displayName, siteId: site?.id ?? (profile?.site_id as string | null) ?? null });
        navigate({ to: "/tour/$tourId", params: { tourId: t.id } }); return;
      }
      const r = await ensureWinmotorDossier({ siteId: site?.id ?? null, orNumber, plate, data, userName: displayName || null, site });
      const a = afterTourEnsure(orNumber, plate, r);
      finishOrScan(prep.log, read, data, a.kind, a.kind === "open" ? a.orId : null);
      if (a.kind === "open" && r.capture) {
        const orId = a.orId;
        toast.message("Client non identifié : coordonnées en attente de validation.", { action: { label: "Résoudre", onClick: () => navigate({ to: "/or/$orId", params: { orId } }) } });
      }
      if (a.kind === "open") { const t = await startQuickTour({ orderId: a.orId, userId: user?.id, userName: displayName, siteId: site?.id ?? (profile?.site_id as string | null) ?? null }); navigate({ to: "/tour/$tourId", params: { tourId: t.id } }); return; }
      if (a.kind === "continue_without_or") { toast.message(a.note); const t = await startQuickTour({ plate: a.plate, userId: user?.id, userName: displayName, siteId: site?.id ?? (profile?.site_id as string | null) ?? null }); navigate({ to: "/tour/$tourId", params: { tourId: t.id } }); return; }
      toast.error(a.note);
    } catch (e) {
      console.error(e);
      toast.error("Lecture impossible. Saisissez l'immatriculation.");
    } finally { setScanning(false); }
  }

  // Le véhicule choisi sur une fiche suit l'utilisateur : aucune ressaisie.
  useEffect(() => {
    if (!vehicleIdParam) return;
    let alive = true;
    void refPrefillByVehicle(vehicleIdParam).then((p) => {
      if (!alive || !p) return;
      navigate({ to: "/or/nouveau", search: { plate: p.fields["plate"] ?? "" } });
    });
    return () => {
      alive = false;
    };
  }, [vehicleIdParam, navigate]);
  const searching = Boolean(applied.text.trim() || applied.from || applied.to);
  const searchArgs = {
    text: applied.text,
    from: applied.from ? new Date(`${applied.from}T00:00:00`).toISOString() : null,
    to: applied.to ? new Date(`${applied.to}T23:59:59`).toISOString() : null,
  };
  // Priorité : on cherche d'abord dans les Tours existants, jamais dans toute la base.
  const tourSearch = useQuery({
    queryKey: ["tour-search", searchArgs],
    queryFn: () => fetchRecentTours(50, "all", searchArgs),
    enabled: searching,
  });
  const searchResults = [...(tourSearch.data ?? [])].sort((a, b) => {
    const rank = (t: { status: string }) => (t.status === "completed" ? 1 : 0);
    return rank(a) - rank(b);
  });

  const recent = useQuery({ queryKey: ["recent-orders"], queryFn: () => fetchRecentOrders() });
  const tours = useQuery({
    queryKey: ["recent-tours", "completed"],
    queryFn: () => fetchRecentTours(MAX, "completed"),
  });
  const drafts = useQuery({
    queryKey: ["recent-tours", "open"],
    queryFn: () => fetchRecentTours(MAX, "open"),
  });

  function onPick(pick: EntityPick) {
    if (pick.orderId) {
      navigate({ to: "/or/$orId", params: { orId: pick.orderId } });
      return;
    }
    navigate({ to: "/or/nouveau", search: { plate: pick.fields["plate"] ?? "" } });
  }

  /** Identification unique par document : plaque, carte grise, OR, avis de sinistre… */
  function onDocument(r: DocIdentifyResult) {
    const plate = r.prefill?.fields["plate"] ?? r.extracted.plate ?? "";
    if (!plate) {
      toast.error("Aucune immatriculation lue sur ce document : saisis-la dans la nouvelle intervention.");
    }
    navigate({ to: "/or/nouveau", search: { plate } });
  }

  const orders = (recent.data ?? []).slice(0, MAX);
  const tourList = (tours.data ?? []).slice(0, MAX);
  const draftList = (drafts.data ?? []).slice(0, MAX);

  const draftsCol = (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Tours en cours
        </h2>
        <Link to="/tours" className="text-xs font-bold uppercase tracking-widest text-brand">
          Tout voir
        </Link>
      </div>
      <div className="space-y-2">
        {draftList.map((t) => (
          <TourRow key={t.id} t={t} resume />
        ))}
        {draftList.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Aucun tour en cours.
          </p>
        ) : null}
      </div>
    </section>
  );

  const toursCol = (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Derniers Tours clôturés
        </h2>
        <Link to="/tours" className="text-xs font-bold uppercase tracking-widest text-brand">
          Voir tous les Tours
        </Link>
      </div>
      <div className="space-y-2">
        {tourList.map((t) => (
          <TourRow key={t.id} t={t} />
        ))}
        {tourList.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Aucun tour véhicule pour le moment.
          </p>
        ) : null}
      </div>
    </section>
  );

  const ordersCol = (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Interventions récentes
        </h2>
        <Link to="/ordres" className="text-xs font-bold uppercase tracking-widest text-brand">
          Voir toutes
        </Link>
      </div>
      <div className="space-y-2">
        {orders.map((o) => (
          <OrCard key={o.id} o={o as never} />
        ))}
        {orders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Aucune intervention pour le moment.
          </p>
        ) : null}
      </div>
    </section>
  );

  return (
    <div className="min-h-screen bg-background pb-16">
      {confirmDialog}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-4">
          <Link to="/" className="-ml-2 rounded-lg p-2" aria-label="Accueil DDA Connect">
            <ChevronLeft className="h-6 w-6" />
          </Link>
          <div>
            <h1 className="text-xl font-extrabold uppercase tracking-tight">Tour Véhicule</h1>
            <p className="text-xs font-medium tracking-widest text-muted-foreground">DDA Connect</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            to="/or/nouveau"
            search={{ plate: "" }}
            className="flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-5 text-lg font-extrabold uppercase tracking-wide text-brand-foreground shadow-sm active:scale-[0.99]"
          >
            <Plus className="h-6 w-6" /> Nouvelle intervention
          </Link>
          <DocIdentify compact={false} onResult={onDocument} onError={(m) => toast.error(m)} />
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Rechercher un Tour Véhicule
            </h2>
            <label
              htmlFor="tour-quick-camera"
              aria-label="Scanner une immatriculation ou un OR"
              className={`flex cursor-pointer items-center gap-2 rounded-lg bg-brand px-3 py-2 text-xs font-extrabold uppercase text-brand-foreground ${scanning ? "pointer-events-none opacity-60" : ""}`}
            >
              {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />} Démarrage rapide
            </label>
            {/* Input gardé dans le DOM (sr-only) : indispensable pour iPhone/Safari. */}
            <input id="tour-quick-camera" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { void quickScan(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
          <TourSearchForm
            applied={applied}
            onApply={(v) => {
              setApplied(v);
              setGlobalSearch(false);
            }}
          />

          {searching ? (
            <div className="space-y-2">
              {tourSearch.isLoading ? (
                <p className="text-sm text-muted-foreground">Recherche…</p>
              ) : null}
              {searchResults.map((t) => (
                <TourRow key={t.id} t={t} resume={t.status !== "completed"} />
              ))}
              {!tourSearch.isLoading && searchResults.length === 0 ? (
                <div className="space-y-3 rounded-xl border border-dashed border-border p-6 text-center">
                  <p className="text-sm text-muted-foreground">
                    Aucun tour trouvé — rechercher dans les véhicules et clients
                  </p>
                  {!globalSearch ? (
                    <button
                      type="button"
                      onClick={() => setGlobalSearch(true)}
                      className="rounded-lg bg-brand px-4 py-2 text-xs font-extrabold uppercase tracking-widest text-brand-foreground"
                    >
                      Lancer la recherche globale
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {globalSearch ? (
            <div className="mt-3">
              <EntitySearch
                onPick={onPick}
                onDocument={onDocument}
                onDocumentError={(m) => toast.error(m)}
              />
            </div>
          ) : null}
        </section>

        <>
          {/* Mobile : sélecteur simple entre les deux listes */}
          <div className="lg:hidden">
            <div className="mb-3 grid grid-cols-3 gap-2 rounded-xl bg-secondary p-1">
              <button
                onClick={() => setTab("tours")}
                className={`rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-widest ${tab === "tours" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
              >
                Clôturés
              </button>
              <button
                onClick={() => setTab("drafts")}
                className={`rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-widest ${tab === "drafts" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
              >
                Brouillons
              </button>
              <button
                onClick={() => setTab("ors")}
                className={`rounded-lg px-3 py-2 text-xs font-bold uppercase tracking-widest ${tab === "ors" ? "bg-card shadow-sm" : "text-muted-foreground"}`}
              >
                Interventions récentes
              </button>
            </div>
            {tab === "tours" ? toursCol : tab === "drafts" ? draftsCol : ordersCol}
          </div>

          {/* Desktop / tablette large : deux colonnes */}
          <div className="hidden gap-6 lg:grid lg:grid-cols-2 lg:items-start">
            <div className="space-y-6">
              {toursCol}
              {draftsCol}
            </div>
            {ordersCol}
          </div>
        </>
      </main>
    </div>
  );
}
