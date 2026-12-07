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
import { assessOrScan, type OrScanData, type OrScanDoubt } from "./or-scan-validate";
import { normalizePlate } from "./plate";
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
  const key = (d: OrScanData) => normalizePlate(String(d.vehicle["plate"] ?? ""));
  let current = prep.data;
  let doubts = prep.doubts;
  let data: OrScanData;
  for (;;) {
    const ix = await scanIxellio(current, orNumber);
    const c = await ctx.confirm(current, [...doubts, ...ix.doubts], orNumber, ix.cross);
    if (!c) { finishOrScan(prep.log, read, null, "cancelled"); return { kind: "cancelled" }; }
    if (key(c) === key(current)) { data = c; break; }
    // Plaque corrigée à l'écran : le résultat Ixellio de l'ancienne plaque est écarté, la nouvelle est recontrôlée
    // (mêmes règles d'indisponibilité) et l'écran est représenté avant toute création.
    const n = String(c.order["or_number"] ?? "").trim();
    if (orNumber && isWinmotorOrNumber(n)) orNumber = n;
    // Identité reprise du référentiel pour l'ancienne plaque : retour à la lecture d'origine, puis référentiel de la nouvelle.
    const vehicle = { ...c.vehicle };
    for (const k of ["vin", "brand", "model"]) {
      if (read.vehicle[k] !== base.vehicle[k] && vehicle[k] === read.vehicle[k]) { if (base.vehicle[k] != null) vehicle[k] = base.vehicle[k]; else delete vehicle[k]; }
    }
    const again = assessOrScan({ data: { ...c, vehicle: await prioritizeRefVehicleIdentity(vehicle) }, orNumber });
    current = again.data;
    doubts = again.doubts;
  }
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
