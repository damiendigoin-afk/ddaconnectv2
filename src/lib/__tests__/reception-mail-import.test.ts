import { beforeEach, describe, expect, it, vi } from "vitest";

/** Faux client : maybeSingle() lit une file de réponses ; single() = conflit d'index unique ; le reste répond « vide ». */
const dupQueue: { data: { id: string } | null; error: { message: string } | null }[] = [];
const insert = vi.fn();
const chain: Record<string, unknown> = new Proxy({}, {
  get: (_t, prop: string) => {
    if (prop === "then") return (ok: (v: unknown) => unknown) => ok({ data: [], error: null });
    if (prop === "maybeSingle") return async () => dupQueue.shift() ?? { data: null, error: null };
    if (prop === "single") return async () => ({ data: null, error: { message: "duplicate key value violates unique constraint", code: "23505" } });
    if (prop === "insert") return (...a: unknown[]) => { insert(...a); return chain; };
    return () => chain;
  },
});
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => chain, storage: { from: () => ({ upload: async () => ({ data: {}, error: null }), remove: async () => ({ data: [], error: null }) }) } },
}));

const { importEmailAttachment, receptionDocHandled } = await import("../supplier-docs");
const { canReceiveMail, docSearchable, pendingMailState } = await import("../reception-feed");
const { filterOrdersByQuery } = await import("../order-search");

const attachment = { id: "att-1", filename: "APV_1.pdf", mime_type: "application/pdf", storage_path: null, imported_doc_id: null };
const mail = { id: "m1", sent_at: "2026-12-08T08:00:00Z", from_name: null, from_address: "bl@garagecastillon.fr", to_addresses: [], cc_addresses: [], body_text: null, snippet: null, subject: "Votre original Bon de Livraison", detected_plate: null, site_id: null, effective_site_id: "CAS", files: ["APV_1.pdf"], attachments: [attachment] };
const fetchFile = vi.fn(async () => ({ ok: true as const, filename: "APV_1.pdf", mime: "application/pdf", base64: btoa("%PDF-1.4 test") }));
const read = vi.fn(async (file: File) => ({ file, extracted: { supplier: "FAURIE AUTO BRIVE HUB", lines: [{ reference: "410608885R", label: "PLAQUETTE", quantity: 1, unit_price: 57.78, discount_pct: null, amount: 57.78 }] }, warning: null }));
const run = (auto = true) => importEmailAttachment({ mail, attachment, siteId: "CAS", fetchFile, read, auto });

describe("ajout d'une PJ de BL : anti-doublon", () => {
  beforeEach(() => { dupQueue.length = 0; insert.mockClear(); fetchFile.mockClear(); read.mockClear(); });

  it("vérification du doublon en échec : erreur propagée, aucune récupération ni lecture du fichier", async () => {
    dupQueue.push({ data: null, error: { message: "réseau" } });
    await expect(run()).rejects.toThrow(/Vérification du doublon impossible/);
    expect(fetchFile).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
  });
  it("PJ déjà ajoutée : fiche existante réutilisée sans relecture", async () => {
    dupQueue.push({ data: { id: "doc-1" }, error: null });
    expect(await run()).toEqual({ doc: null, existing: "doc-1" });
    expect(read).not.toHaveBeenCalled();
  });
  it("deux ouvertures simultanées : conflit d'index unique à l'insertion → fiche de l'autre session réutilisée", async () => {
    dupQueue.push({ data: null, error: null }, { data: { id: "doc-autre" }, error: null });
    expect(await run()).toEqual({ doc: null, existing: "doc-autre" });
    expect(insert).toHaveBeenCalledTimes(1);
  });
  it("conflit sans fiche retrouvée : l'erreur d'origine remonte (carte conservée en « BL à lire »)", async () => {
    dupQueue.push({ data: null, error: null }, { data: null, error: null });
    await expect(run()).rejects.toThrow();
  });
  it("lecture automatique inexploitable : aucune fiche créée", async () => {
    dupQueue.push({ data: null, error: null });
    read.mockResolvedValueOnce({ file: new File([], "APV_1.pdf"), extracted: {} as never, warning: "Lecture automatique indisponible" as never });
    expect(await run()).toMatchObject({ doc: null, existing: null, error: "Lecture automatique indisponible" });
    expect(insert).not.toHaveBeenCalled();
  });
});

describe("cartes BL non lues et BL déjà traités", () => {
  it("hors fenêtre ou plafond atteint : « non lu », réceptionnable au clic ; jamais relu une fois fait", () => {
    expect(pendingMailState(undefined, true)).toBe("queued");
    expect(pendingMailState(undefined, false)).toBe("unread");
    expect(pendingMailState("reading", false)).toBe("reading");
    expect(pendingMailState({ error: "x" }, true)).toBe("failed");
    expect(pendingMailState("done", true)).toBe("done");
    expect(["queued", "unread", "failed"].map((s) => canReceiveMail(s as never, false))).toEqual([true, true, true]);
    expect(canReceiveMail("reading", false)).toBe(false);
    expect(canReceiveMail("unread", true)).toBe(false);
  });
  it("« à vérifier » ne masque pas un BL : seul un traitement réel le retire", () => {
    const handled = new Set(["recu"]);
    expect(receptionDocHandled({ id: "a_verifier_non_recu", linked_kind: null }, handled)).toBe(false);
    expect(receptionDocHandled({ id: "recu", linked_kind: null }, handled)).toBe(true);
    expect(receptionDocHandled({ id: "rattache", linked_kind: "part_receipt" }, handled)).toBe(true);
  });
  it("recherche : repères du document (customer_reference, free_reference) et notes manuscrites", () => {
    const d = { id: "d", file_name: "bl.pdf", site_id: "CAS", received_at: "2026-12-08T08:00:00Z", from_mail: true, extracted: { supplier: "X", customer_reference: "MARTIN 51900", free_reference: "CHANTIER-7", handwritten_notes: "urgent Kévin", lines: [] } as never };
    const s = [docSearchable(d, null)];
    for (const q of ["martin", "51900", "chantier7", "kevin"]) expect(filterOrdersByQuery(s, q)).toHaveLength(1);
    expect(filterOrdersByQuery(s, "dupont")).toHaveLength(0);
  });
});
