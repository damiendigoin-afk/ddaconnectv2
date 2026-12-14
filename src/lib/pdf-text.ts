/**
 * Extraction de la couche texte d'un PDF, côté navigateur (pdfjs-dist).
 * Coût : 0 crédit. Aucun envoi de document à une IA.
 */
import type { PageText } from "./packages-parse";

type PdfJs = typeof import("pdfjs-dist");

let pdfjsPromise: Promise<PdfJs> | null = null;

async function getPdfjs(): Promise<PdfJs> {
  if (!pdfjsPromise) {
    pdfjsPromise = (async () => {
      const pdfjs = await import("pdfjs-dist");
      const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
      return pdfjs;
    })();
  }
  return pdfjsPromise;
}

/** Empreinte SHA-256 d'un fichier (anti-doublon et reprise de job). */
export async function fileFingerprint(file: File): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type ExtractProgress = (done: number, total: number) => void;

/** Extrait le texte page par page avec coordonnées X/Y. */
export async function extractPdfText(
  file: File,
  onProgress?: ExtractProgress,
  skipPages?: Set<number>,
): Promise<{ pages: PageText[]; pageCount: number }> {
  const pdfjs = await getPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: PageText[] = [];

  for (let p = 1; p <= doc.numPages; p += 1) {
    if (skipPages?.has(p)) {
      onProgress?.(p, doc.numPages);
      continue;
    }
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items = content.items as unknown as {
      str?: string;
      transform?: number[];
      width?: number;
      height?: number;
    }[];
    const fragments = items
      .filter((i): i is { str: string; transform: number[]; width?: number; height?: number } =>
        typeof i.str === "string",
      )
      .map((i) => ({
        str: i.str,
        x: Math.round(i.transform?.[4] ?? 0),
        y: Math.round(i.transform?.[5] ?? 0),
        width: typeof i.width === "number" ? Math.round(i.width) : undefined,
        height: typeof i.height === "number" ? Math.round(i.height) : undefined,
      }));


    pages.push({ page: p, fragments });
    page.cleanup();
    onProgress?.(p, doc.numPages);
  }

  return { pages, pageCount: doc.numPages };
}

/**
 * Page « scannée » : une image couvre (presque) toute la page. Un scanner de bureau (Canon, Epson…) ajoute souvent
 * une couche texte OCR invisible et dégradée par-dessus : ce texte ne vaut pas une vraie couche texte native.
 * Pure : reçoit la liste d'opérateurs pdfjs (fnArray/argsArray), les codes OPS et la taille de la page.
 */
export function isFullPageImageOps(
  fnArray: ArrayLike<number>,
  argsArray: ArrayLike<unknown>,
  ops: { save: number; restore: number; transform: number; paintImageXObject: number; paintInlineImageXObject?: number; paintImageXObjectRepeat?: number },
  view: { width: number; height: number },
  minCover = 0.85,
): boolean {
  type M = [number, number, number, number, number, number];
  let ctm: M = [1, 0, 0, 1, 0, 0];
  const stack: M[] = [];
  const mul = (m: M, n: M): M => [n[0] * m[0] + n[1] * m[2], n[0] * m[1] + n[1] * m[3], n[2] * m[0] + n[3] * m[2], n[2] * m[1] + n[3] * m[3], n[4] * m[0] + n[5] * m[2] + m[4], n[4] * m[1] + n[5] * m[3] + m[5]];
  for (let i = 0; i < fnArray.length; i += 1) {
    const fn = fnArray[i];
    if (fn === ops.save) stack.push(ctm);
    else if (fn === ops.restore) ctm = stack.pop() ?? ctm;
    else if (fn === ops.transform) {
      const a = argsArray[i] as number[] | undefined;
      if (a && a.length >= 6) ctm = mul(ctm, [a[0]!, a[1]!, a[2]!, a[3]!, a[4]!, a[5]!]);
    } else if (fn === ops.paintImageXObject || fn === ops.paintInlineImageXObject || fn === ops.paintImageXObjectRepeat) {
      const w = Math.hypot(ctm[0], ctm[1]);
      const h = Math.hypot(ctm[2], ctm[3]);
      // Page éventuellement pivotée : largeur/hauteur comparées dans les deux sens.
      const cover = (pw: number, ph: number) => w >= pw * minCover && h >= ph * minCover;
      if (view.width > 0 && view.height > 0 && (cover(view.width, view.height) || cover(view.height, view.width))) return true;
    }
  }
  return false;
}

/** PDF dont TOUTES les pages contrôlées (5 au plus) sont une image pleine page : scan, avec ou sans couche OCR. */
export async function isScannedPdf(file: Blob, maxPages = 5): Promise<boolean> {
  const pdfjs = await getPdfjs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const n = Math.min(doc.numPages, maxPages);
  if (!n) return false;
  for (let p = 1; p <= n; p += 1) {
    const page = await doc.getPage(p);
    const list = await page.getOperatorList();
    const [x0, y0, x1, y1] = page.view as [number, number, number, number];
    const full = isFullPageImageOps(list.fnArray, list.argsArray, pdfjs.OPS, { width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) });
    page.cleanup();
    if (!full) return false;
  }
  return true;
}
