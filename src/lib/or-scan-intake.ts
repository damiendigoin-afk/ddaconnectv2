/**
 * Parcours commun d'identification d'un OR avant toute création de dossier, pour toutes les entrées
 * (Atelier, Tour, Scanner OR / plaque, Nouvelle intervention) : lecture complète (photo) ou saisie,
 * journal privé (+ photo si présente), croisement Ixellio, écran de vérification. Rien n'est créé ici.
 */
import { localDocText } from "./doc-text.browser";
import { orScanNeedsRetry } from "./doc-rules";
import { ocrRepairOrder } from "./ocr.functions";
import { isWinmotorOrNumber, parseRepairOrderScan, type DossierData } from "./or-scan-decision";
import { finishOrScan, prepareOrScan, scanIxellio, type OrScanTrace } from "./or-scan-flow";
import type { OrScanData, OrScanDoubt } from "./or-scan-validate";
import { blobToDataUrl, compressImage } from "./photo";
import { prioritizeRefVehicleIdentity } from "./refbase";
import type { IxellioCross } from "./vehicle-dates";

/** Photo prête à lire ; `text` = 1re passe OCR locale déjà calculée et suffisante (évite un 2e OCR). */
export type OrScanSource = { dataUrl: string; text?: string; filename?: string };
export type OrScanConfirmFn = (data: OrScanData, doubts: OrScanDoubt[], orNumber: string | null, ix?: IxellioCross | null) => Promise<OrScanData | null>;
export type OrIntakeCtx = { siteId: string | null | undefined; entry: "atelier" | "tour"; userName: string | null; confirm: OrScanConfirmFn };
export type OrIntakeOk = {
  kind: "ok";
  /** N° d'OR validé à l'écran (éventuellement corrigé) ; null = identification par plaque seule. */
  orNumber: string | null;
  plate: string | null;
  data: OrScanData;
  /** Clôt le journal privé (issue + dossier rattaché) ; ne bloque jamais. */
  finish: (outcome: string, orId?: string | null) => void;
};
export type OrIntakeResult = OrIntakeOk | { kind: "cancelled" } | { kind: "unreadable"; error: string } | { kind: "none" };

export async function orPhotoSource(file: File): Promise<OrScanSource> {
  return { dataUrl: await blobToDataUrl(await compressImage(file, 1800, 0.9)) };
}

async function verify(base: OrScanData, orNumber: string | null, trace: OrScanTrace | undefined, dataUrl: string, ctx: OrIntakeCtx): Promise<OrIntakeOk | { kind: "cancelled" }> {
  const read = { ...base, vehicle: await prioritizeRefVehicleIdentity(base.vehicle) };
  const prep = prepareOrScan({ data: read, orNumber, trace, siteId: ctx.siteId, entry: ctx.entry, userName: ctx.userName, dataUrl });
  const ix = await scanIxellio(prep.data, orNumber);
  const data = await ctx.confirm(prep.data, [...prep.doubts, ...ix.doubts], orNumber, ix.cross);
  if (!data) { finishOrScan(prep.log, read, null, "cancelled"); return { kind: "cancelled" }; }
  const num = String(data.order["or_number"] ?? "").trim();
  return {
    kind: "ok",
    orNumber: orNumber ? (isWinmotorOrNumber(num) ? num : orNumber) : null,
    plate: (data.vehicle["plate"] as string | undefined) ?? null,
    data,
    finish: (outcome, orId) => finishOrScan(prep.log, read, data, outcome, orId ?? null),
  };
}

/** Photo d'un OR (ou d'une plaque) : lecture complète puis vérification commune. */
export async function readOrScanPhoto(src: OrScanSource, ctx: OrIntakeCtx, opts?: { requireIdentifier?: boolean }): Promise<OrIntakeResult & { json?: string }> {
  const text = src.text ?? (await localDocText(src.dataUrl, src.filename ?? "or.jpg", orScanNeedsRetry));
  const res = await ocrRepairOrder({ data: { text, dataUrl: src.dataUrl, ...(src.filename ? { filename: src.filename } : {}) } });
  if (!res.ok) return { kind: "unreadable", error: res.error };
  const parsed = parseRepairOrderScan(res.json);
  if (opts?.requireIdentifier && !parsed.or_number && !parsed.plate) return { kind: "none" };
  const v = await verify(parsed.data, parsed.or_number, res.trace, src.dataUrl, ctx);
  return v.kind === "ok" ? { ...v, json: res.json } : v;
}

/** Saisie manuelle d'une nouvelle identification (n° d'OR + immatriculation) : même vérification, sans photo. */
export async function verifyManualOr(orNumber: string, plate: string, base: DossierData | null, ctx: OrIntakeCtx): Promise<OrIntakeOk | { kind: "cancelled" }> {
  const b = base ?? { client: {}, order: {}, vehicle: {} };
  return verify({ ...b, order: { ...b.order, or_number: orNumber }, vehicle: { ...b.vehicle, plate } }, orNumber, { route: "manual", ai_calls: 0 }, "", ctx);
}
