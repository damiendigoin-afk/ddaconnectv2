/**
 * Devis pneus — génération d'un VRAI document PDF A4 (pdf-lib, déjà présent
 * dans le projet). Aucun calcul ici : seules les offres déjà chiffrées par le
 * moteur pneus partagé sont mises en page. Aucun prix d'achat ni marge n'est
 * imprimé.
 *
 * Maquette : esprit Renault (noir franc, jaune Renault, blanc), en-tête sombre
 * pleine largeur avec le logo du projet, puis trois bandes de gamme
 * (haut / milieu / entrée) portant chacune deux cartes ÉTÉ et 4 SAISONS.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { faurieOfferRef, isFaurieOffer } from "@/lib/faurie-portal-link";
import { clientVisibleOffers, hiddenEntrySlots } from "@/lib/tire-quote-entry-visibility";

import ddaRenaultLogo from "@/assets/dda-renault-logo.jpeg.asset.json";
import { GROUP_LABEL, siteHeader, type Site } from "@/lib/sites";
import { MOUNT_LABEL, type SevenOffer } from "@/lib/tires";
import { discountNote, offerDiscountStatus, offerPriceLines, unitSellTtc, UNIT_HT_LABEL } from "@/lib/tire-quote-display";

export type TireQuotePdfHeader = {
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

const A4 = { w: 595.28, h: 841.89 };
const M = 36;

const BLACK = rgb(0.07, 0.07, 0.07);
const INK = rgb(0.12, 0.12, 0.12);
const GREY = rgb(0.45, 0.45, 0.45);
const LIGHT = rgb(0.86, 0.86, 0.86);
const PAPER = rgb(1, 1, 1);
const YELLOW = rgb(1, 0.8, 0);
const SUN = rgb(0.95, 0.6, 0.05);
const ICE = rgb(0.13, 0.42, 0.72);

type Rgb = ReturnType<typeof rgb>;

/**
 * Densités de mise en page, de la plus aérée à la plus serrée. Le document retient la première qui tient sur
 * UNE page A4 (contenu mesuré, désignations complètes) ; seuls espacements et corps du titre changent, jamais
 * le contenu. Si aucune ne suffit (désignation hors norme), la plus serrée est paginée.
 */
type Density = {
  headGap: number; infoGap: number; bandH: number; bandGap: number; cardTop: number; labelY: number;
  title: number; lineH: number; rowGap: number; minRow: number;
  /** Lignes du pied de carte, depuis le bas : total, libellé total, montage, PU HT, PU TTC, tarif de référence. */
  foot: readonly [number, number, number, number, number, number];
  footH: number; footStatusH: number; mention: number;
};
const DENSITIES: readonly Density[] = [
  { headGap: 14, infoGap: 20, bandH: 17, bandGap: 6, cardTop: 36, labelY: 18, title: 11, lineH: 12, rowGap: 16, minRow: 96,
    foot: [10, 20, 33, 44, 55, 66], footH: 67, footStatusH: 77, mention: 108 },
  { headGap: 10, infoGap: 12, bandH: 15, bandGap: 4, cardTop: 31, labelY: 16, title: 10.5, lineH: 11, rowGap: 9, minRow: 84,
    foot: [9, 19, 31, 41, 51, 61], footH: 61, footStatusH: 71, mention: 84 },
  { headGap: 8, infoGap: 9, bandH: 14, bandGap: 3, cardTop: 28, labelY: 15, title: 9.5, lineH: 10, rowGap: 6, minRow: 76,
    foot: [8, 17.5, 28, 37.5, 47, 56.5], footH: 56, footStatusH: 66, mention: 78 },
];

function euro(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${Number(v).toFixed(2).replace(".", ",")} €`;
}

/** Helvetica ne connaît que WinAnsi : on remplace les caractères hors jeu. */
function safe(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[—–]/g, "-")
    .replace(/[•·]/g, "-");
}

function clip(font: PDFFont, text: string, size: number, max: number): string {
  let out = safe(text);
  if (font.widthOfTextAtSize(out, size) <= max) return out;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > max) out = out.slice(0, -1);
  return `${out}...`;
}

/** Wrap without ellipsis, including an unusually long unbroken model token. */
function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of safe(text).split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && font.widthOfTextAtSize(`${line} ${word}`, size) <= width) {
        line += ` ${word}`;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const char of word) {
        if (line && font.widthOfTextAtSize(line + char, size) > width) {
          lines.push(line);
          line = "";
        }
        line += char;
      }
    }
    lines.push(line);
  }
  return lines;
}

function draw(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  opts: { font: PDFFont; size: number; color?: Rgb; maxWidth?: number },
) {
  const t = opts.maxWidth ? clip(opts.font, text, opts.size, opts.maxWidth) : safe(text);
  page.drawText(t, { x, y, size: opts.size, font: opts.font, color: opts.color ?? INK });
}

function drawRight(
  page: PDFPage,
  text: string,
  right: number,
  y: number,
  opts: { font: PDFFont; size: number; color?: Rgb; maxWidth?: number },
) {
  const t = opts.maxWidth ? clip(opts.font, text, opts.size, opts.maxWidth) : safe(text);
  page.drawText(t, {
    x: right - opts.font.widthOfTextAtSize(t, opts.size),
    y,
    size: opts.size,
    font: opts.font,
    color: opts.color ?? INK,
  });
}

async function logoBytes(): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(ddaRenaultLogo.url);
    if (!res.ok) return null;
    return await res.arrayBuffer();
  } catch {
    return null;
  }
}

/** Petit soleil dessiné vectoriellement (aucun asset externe). */
function drawSun(page: PDFPage, cx: number, cy: number, r: number, color: Rgb) {
  page.drawCircle({ x: cx, y: cy, size: r, color });
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI / 4) * i;
    page.drawLine({
      start: { x: cx + Math.cos(a) * (r + 1.4), y: cy + Math.sin(a) * (r + 1.4) },
      end: { x: cx + Math.cos(a) * (r + 3.4), y: cy + Math.sin(a) * (r + 3.4) },
      thickness: 1,
      color,
    });
  }
}

/** Petit flocon dessiné vectoriellement (aucun asset externe). */
function drawSnowflake(page: PDFPage, cx: number, cy: number, r: number, color: Rgb) {
  for (let i = 0; i < 3; i += 1) {
    const a = (Math.PI / 3) * i;
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    page.drawLine({
      start: { x: cx - dx, y: cy - dy },
      end: { x: cx + dx, y: cy + dy },
      thickness: 1.1,
      color,
    });
    for (const s of [-1, 1]) {
      const tipX = cx + dx * s;
      const tipY = cy + dy * s;
      const b1 = a + Math.PI * 0.75 * s;
      const b2 = a - Math.PI * 0.75 * s;
      page.drawLine({
        start: { x: tipX, y: tipY },
        end: { x: tipX + Math.cos(b1) * r * 0.4, y: tipY + Math.sin(b1) * r * 0.4 },
        thickness: 0.9,
        color,
      });
      page.drawLine({
        start: { x: tipX, y: tipY },
        end: { x: tipX + Math.cos(b2) * r * 0.4, y: tipY + Math.sin(b2) * r * 0.4 },
        thickness: 0.9,
        color,
      });
    }
  }
}

const TIERS: { key: string; label: string; band: Rgb }[] = [
  // Ordre client : du haut de gamme vers l'entrée de gamme.
  { key: "haut", label: "HAUT DE GAMME", band: BLACK },
  { key: "milieu", label: "MILIEU DE GAMME", band: rgb(0.26, 0.26, 0.26) },
  { key: "entree", label: "ENTRÉE DE GAMME", band: rgb(0.42, 0.42, 0.42) },
];

function offerFor(offers: SevenOffer[], tier: string, season: string): SevenOffer | null {
  return (
    offers.find((o) => o.slot === `${tier}_${season}`) ??
    offers.find((o) => o.tier === tier && o.season === season) ??
    null
  );
}

/** Document client A4 : densité choisie pour tenir sur une page (contenu mesuré) ; pages supplémentaires seulement si une désignation hors norme l'impose. */
export async function buildTireQuotePdf(
  header: TireQuotePdfHeader,
  offers: SevenOffer[],
  /** Photos annotées venant d'État pneus (vraie photo + profondeurs) : 2e page, 4 maximum. */
  photos: { dataUrl: string; caption: string }[] = [],
): Promise<Blob> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Devis pneumatiques ${header.size}`);
  let page = pdf.addPage([A4.w, A4.h]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const h = siteHeader(header.site);
  const garage = header.site ? h.title : header.siteLabel || GROUP_LABEL;
  const date = new Date(header.createdAt).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const rightX = A4.w - M;
  const innerW = rightX - M;

  /* ------------------------------ En-tête ------------------------------- */
  const headH = 118;
  page.drawRectangle({ x: 0, y: A4.h - headH, width: A4.w, height: headH, color: BLACK });
  page.drawRectangle({ x: 0, y: A4.h - headH - 5, width: A4.w, height: 5, color: YELLOW });

  let textX = M;
  const bytes = await logoBytes();
  if (bytes) {
    try {
      const img = await pdf.embedJpg(bytes);
      // Le logo est déjà sur fond noir : il se pose directement sur l'en-tête.
      const logoW = 190;
      const logoH = (img.height / img.width) * logoW;
      page.drawImage(img, { x: M, y: A4.h - headH + 44, width: logoW, height: logoH });
      textX = M;
    } catch {
      /* Logo indisponible : le document reste valide sans image. */
    }
  }


  let gy = A4.h - headH + 26;
  draw(page, garage, textX, gy, { font: bold, size: 10.5, color: PAPER, maxWidth: 320 });
  gy -= 10;
  for (const line of h.lines.slice(0, 2)) {
    draw(page, line, textX, gy, { font: regular, size: 7.5, color: rgb(0.75, 0.75, 0.75), maxWidth: 320 });
    gy -= 9;
  }

  drawRight(page, "DEVIS", rightX, A4.h - 46, { font: bold, size: 22, color: PAPER });
  drawRight(page, "PNEUMATIQUES", rightX, A4.h - 68, { font: bold, size: 15, color: YELLOW });
  drawRight(page, date, rightX, A4.h - 86, { font: regular, size: 9, color: PAPER });
  if (header.userName) {
    drawRight(page, header.userName, rightX, A4.h - 98, {
      font: regular,
      size: 8,
      color: rgb(0.75, 0.75, 0.75),
      maxWidth: 200,
    });
  }

  /* -------------------------- Bloc informations -------------------------- */
  const dimension = `${header.size}${
    header.loadIndex || header.speedIndex
      ? ` ${header.loadIndex ?? ""}${header.speedIndex ?? ""}`
      : ""
  }`;
  const info: [string, string][] = [
    ["DIMENSION", dimension],
    ["QUANTITÉ", `${header.quantity} pneu${header.quantity > 1 ? "s" : ""}`],
    ["CLIENT", header.customerName || "—"],
    ["VÉHICULE", [header.vehicleLabel, header.plate].filter(Boolean).join(" - ") || "—"],
  ];
  if (header.requestedBrand) info.push(["MARQUE DEMANDÉE", header.requestedBrand]);

  const rows = Math.ceil(info.length / 2);
  const infoH = rows * 22 + 10;

  /* --------------------- Plan des cartes et densité ---------------------- */
  const cardW = (innerW - 12) / 2;
  type ContentLine = { text: string; font: PDFFont; size: number; color: Rgb };
  type Cell = { offer: SevenOffer | null; x: number; width: number; label: string; color: Rgb; icon: "sun" | "snow" | null };
  const contentFor = (o: SevenOffer | null, width: number, dens: Density): ContentLine[] => {
    const lines: ContentLine[] = [];
    const add = (text: string, font: PDFFont, size: number, color: Rgb) => {
      lines.push(...wrap(font, text, size, width - 24).map((text) => ({ text, font, size, color })));
    };
    add(o?.available ? [o.brand, o.model].filter(Boolean).join(" ") || "—" : o?.brand || "—", bold, dens.title, o?.available ? INK : GREY);
    if (o && isFaurieOffer(o)) {
      const ref = faurieOfferRef(o);
      if (ref) add(`Réf. Renault : ${ref}`, regular, 8, GREY);
    }
    add(o?.available
      ? [o.size, [o.loadIndex, o.speedIndex].filter(Boolean).join("")].filter(Boolean).join(" ")
      : o?.unavailableReason || "Non disponible", regular, 8, GREY);
    return lines;
  };
  // Pied de carte : une seule ligne en plus (tarif de référence ou « non calculable ») ; le badge remise est en tête de carte.
  const footerFor = (cells: { offer: SevenOffer | null }[], dens: Density) =>
    cells.some((c) => c.offer && offerDiscountStatus(c.offer)) ? dens.footStatusH : dens.footH;
  const seasons = [
    { key: "ete", label: "ÉTÉ", color: SUN, icon: "sun" as const },
    { key: "quatre_saisons", label: "4 SAISONS", color: ICE, icon: "snow" as const },
  ];
  const hiddenEntries = hiddenEntrySlots(offers);
  const specs: { label: string; band: Rgb; cells: Cell[] }[] = [];
  for (const tier of TIERS) {
    const cells = seasons.flatMap((season, i) => {
      const o = offerFor(offers, tier.key, season.key);
      if (tier.key === "entree" && (!o || hiddenEntries.has(o.slot))) return [];
      return [{ offer: o, x: M + i * (cardW + 12), width: cardW, label: season.label, color: season.color, icon: season.icon }];
    });
    if (cells.length) specs.push({ label: tier.label, band: tier.band, cells });
  }
  const extra = offers.find((o) => o.kind === "identique");
  if (extra) specs.push({ label: "MARQUE DEMANDÉE", band: BLACK, cells: [{ offer: extra, x: M, width: innerW,
    label: extra.title || "MARQUE DEMANDÉE", color: GREY, icon: null }] });
  const remiseNote = discountNote(clientVisibleOffers(offers));
  const mentionTop = (dens: Density) => dens.mention + (remiseNote ? 10 : 0);
  const fitsOnePage = (dens: Density) => {
    let yy = A4.h - headH - 5 - dens.headGap - infoH - dens.infoGap;
    for (const spec of specs) {
      const n = Math.max(...spec.cells.map((c) => contentFor(c.offer, c.width, dens).length));
      yy -= dens.bandH + dens.bandGap + Math.max(dens.minRow, dens.cardTop + n * dens.lineH + footerFor(spec.cells, dens)) + dens.rowGap;
    }
    return yy + dens.rowGap - 6 >= mentionTop(dens);
  };
  const d = DENSITIES.find(fitsOnePage) ?? DENSITIES[DENSITIES.length - 1]!;

  let y = A4.h - headH - 5 - d.headGap - infoH;
  page.drawRectangle({
    x: M,
    y,
    width: innerW,
    height: infoH,
    color: rgb(0.965, 0.965, 0.965),
    borderColor: LIGHT,
    borderWidth: 0.6,
  });
  const colW = innerW / 2;
  info.forEach((pair, i) => {
    const x = M + (i % 2) * colW + 12;
    const ry = y + infoH - 16 - Math.floor(i / 2) * 22;
    draw(page, pair[0], x, ry, { font: bold, size: 6.5, color: GREY });
    draw(page, pair[1], x, ry - 10, { font: bold, size: 10.5, maxWidth: colW - 24 });
  });

  y -= d.infoGap;

  /* ------------------------- Cartes par gamme ---------------------------- */
  const { bandH, lineH } = d;
  const bottomLimit = 70; // reserve footer + breathing room on every page
  const continuationTop = A4.h - 66;
  const quotePages: PDFPage[] = [page];
  const nextPage = () => {
    page = pdf.addPage([A4.w, A4.h]);
    quotePages.push(page);
    draw(page, "DEVIS PNEUMATIQUES - SUITE", M, A4.h - 38, { font: bold, size: 12 });
    drawRight(page, dimension, rightX, A4.h - 38, { font: regular, size: 9 });
    y = continuationTop;
  };
  const drawCard = (o: SevenOffer | null, lines: ContentLine[], x: number, width: number, height: number,
    label: string, color: Rgb, icon: "sun" | "snow" | null, final: boolean) => {
    const top = y;
    const bottom = top - height;
    page.drawRectangle({ x, y: bottom, width, height, color: PAPER, borderColor: LIGHT, borderWidth: 0.8 });
    page.drawRectangle({ x, y: bottom, width: 3, height, color });
    if (icon === "sun") drawSun(page, x + 20, top - d.labelY + 3, 4, color);
    if (icon === "snow") drawSnowflake(page, x + 20, top - d.labelY + 3, 5, color);
    const labelX = x + (icon ? 30 : 12);
    draw(page, label, labelX, top - d.labelY, { font: bold, size: 8.5, color });
    lines.forEach((line, index) => draw(page, line.text, x + 12, top - d.cardTop - index * lineH, line));
    if (!final) return;
    if (o?.available) {
      const pl = offerPriceLines(o);
      const status = offerDiscountStatus(o);
      const [fTotal, fTotalLabel, fMount, fHt, fTtc, fRef] = d.foot;
      if (status && status.kind !== "unavailable") {
        // Remise en tête de carte, à droite de la saison : aucune hauteur supplémentaire.
        const isBadge = status.kind === "discount";
        const font = isBadge ? bold : regular;
        const room = x + width - 12 - (labelX + bold.widthOfTextAtSize(safe(label), 8.5) + 8) - (isBadge ? 10 : 0);
        let size = isBadge ? 8 : 7.5;
        while (size > 5.5 && font.widthOfTextAtSize(safe(status.label), size) > room) size -= 0.5;
        const w = font.widthOfTextAtSize(safe(status.label), size);
        if (isBadge) {
          page.drawRectangle({ x: x + width - 12 - w - 10, y: top - d.labelY - 3.5, width: w + 10, height: 13, color: YELLOW });
          draw(page, status.label, x + width - 17 - w, top - d.labelY, { font, size });
        } else draw(page, status.label, x + width - 12 - w, top - d.labelY, { font, size, color: GREY });
        draw(page, `Tarif de référence ${euro(status.referenceTtc)} TTC / pneu`, x + 12, bottom + fRef, { font: regular, size: 7.5, color: GREY });
      } else if (status) draw(page, status.label, x + 12, bottom + fRef, { font: regular, size: 7, color: GREY });
      draw(page, `Prix unitaire TTC / pneu : ${euro(unitSellTtc(o))}`, x + 12, bottom + fTtc, { font: bold, size: 8.5 });
      draw(page, `${UNIT_HT_LABEL} : ${euro(pl.unitSellHt)}`, x + 12, bottom + fHt, { font: bold, size: 8.5 });
      draw(page, `Montage (main-d'oeuvre) : ${pl.mountTtc == null ? "non paramétré" : `${euro(pl.mountTtc)} TTC`}`,
        x + 12, bottom + fMount, { font: regular, size: 7.5, color: GREY });
      draw(page, `Total TTC ${header.quantity} pneu${header.quantity > 1 ? "s" : ""}`, x + 12, bottom + fTotalLabel, { font: regular, size: 7.5, color: GREY });
      draw(page, "+ montage", x + 12, bottom + fTotal, { font: regular, size: 7.5, color: GREY });
      drawRight(page, euro(o.totalTtc), x + width - 12, bottom + fTotal, { font: bold, size: 15 });
    } else {
      drawRight(page, "Indisponible", x + width - 12, bottom + d.foot[0] + 2, { font: bold, size: 10, color: GREY });
    }
  };
  const drawRow = (label: string, band: Rgb, cells: Cell[]) => {
    const remaining = cells.map((cell) => ({ ...cell, lines: contentFor(cell.offer, cell.width, d) }));
    let continuation = false;
    const footH = footerFor(cells, d);
    while (remaining.some((cell) => cell.lines.length)) {
      const fullH = Math.max(d.minRow, d.cardTop + Math.max(...remaining.map((c) => c.lines.length)) * lineH + footH);
      if (y - bandH - d.bandGap - fullH < bottomLimit && y !== continuationTop) nextPage();
      const capacity = Math.max(1, Math.floor((y - bottomLimit - bandH - d.bandGap - d.cardTop - footH) / lineH));
      const count = Math.min(capacity, Math.max(...remaining.map((c) => c.lines.length)));
      const rowH = Math.max(d.minRow, d.cardTop + count * lineH + footH);
      page.drawRectangle({ x: M, y: y - bandH, width: innerW, height: bandH, color: band });
      page.drawRectangle({ x: M, y: y - bandH, width: 4, height: bandH, color: YELLOW });
      draw(page, `${label}${continuation ? " - SUITE" : ""}`, M + 12, y - bandH + (bandH - 8) / 2 + 1, { font: bold, size: 8, color: PAPER });
      y -= bandH + d.bandGap;
      for (const cell of remaining) {
        if (!cell.lines.length) continue;
        const part = cell.lines.splice(0, count);
        drawCard(cell.offer, part, cell.x, cell.width, rowH, cell.label, cell.color, cell.icon, cell.lines.length === 0);
      }
      y -= rowH + d.rowGap;
      if (remaining.some((cell) => cell.lines.length)) { nextPage(); continuation = true; }
    }
  };
  for (const spec of specs) drawRow(spec.label, spec.band, spec.cells);

  /* ------------------------------- Mentions ------------------------------ */
  if (y + d.rowGap - 6 < mentionTop(d)) nextPage();
  y = Math.min(y, mentionTop(d));
  page.drawLine({ start: { x: M, y: y - 2 }, end: { x: rightX, y: y - 2 }, thickness: 1, color: BLACK });
  y -= 16;
  draw(page, `Totaux TTC ${MOUNT_LABEL} compris. Prix unitaire HT par pneu hors montage.`, M, y, { font: bold, size: 9.5 });
  y -= 12;
  draw(
    page,
    "Prix TTC indicatifs sous réserve de disponibilité au moment de la commande. Devis valable 15 jours.",
    M,
    y,
    { font: regular, size: 7.5, color: GREY, maxWidth: innerW },
  );
  y -= 10;
  if (remiseNote) {
    draw(page, remiseNote, M, y, { font: regular, size: 7.5, color: GREY, maxWidth: innerW });
    y -= 10;
  }
  draw(page, "Aucune autre prestation n'est incluse dans ces montants.", M, y, {
    font: regular,
    size: 7.5,
    color: GREY,
    maxWidth: innerW,
  });

  /* ------------------------------- Pied ---------------------------------- */
  const foot = [garage, ...h.lines].join(" - ");
  quotePages.forEach((quotePage, index) => {
    quotePage.drawRectangle({ x: 0, y: 0, width: A4.w, height: 26, color: BLACK });
    quotePage.drawRectangle({ x: 0, y: 26, width: A4.w, height: 3, color: YELLOW });
    draw(quotePage, foot, M, 10, { font: regular, size: 7, color: rgb(0.8, 0.8, 0.8), maxWidth: innerW - 65 });
    drawRight(quotePage, `${index + 1} / ${quotePages.length}`, rightX, 10, { font: regular, size: 7, color: PAPER });
  });

  const usable = photos.filter((p) => p.dataUrl.startsWith("data:image/jpeg")).slice(0, 4);
  if (usable.length) {
    const p2 = pdf.addPage([A4.w, A4.h]);
    draw(p2, "ÉTAT DES PNEUS", M, A4.h - 50, { font: bold, size: 15, color: BLACK });
    draw(p2, "Profondeurs estimées sur photo — estimation visuelle à confirmer par une mesure manuelle.", M, A4.h - 66, { font: regular, size: 8, color: rgb(0.35, 0.35, 0.35), maxWidth: A4.w - 2 * M });
    const cols = usable.length === 1 ? 1 : 2;
    const cellW = (A4.w - 2 * M - (cols - 1) * 14) / cols;
    const cellH = usable.length <= 2 ? 560 : 330;
    for (const [i, ph] of usable.entries()) {
      try {
        const img = await pdf.embedJpg(Uint8Array.from(atob(ph.dataUrl.split(",")[1] ?? ""), (c) => c.charCodeAt(0)));
        const k = Math.min(cellW / img.width, (cellH - 18) / img.height);
        const x = M + (i % cols) * (cellW + 14);
        const top = A4.h - 84 - Math.floor(i / cols) * (cellH + 10);
        p2.drawImage(img, { x, y: top - img.height * k, width: img.width * k, height: img.height * k });
        draw(p2, ph.caption, x, top - img.height * k - 12, { font: bold, size: 9, color: BLACK, maxWidth: cellW });
      } catch { /* photo illisible : ignorée, le devis reste valide */ }
    }
    draw(p2, "Rouge <= 1,6 mm · Orange 1,6 – 3 mm · Vert >= 3 mm", M, 40, { font: regular, size: 8, color: rgb(0.35, 0.35, 0.35) });
  }
  const data = await pdf.save();
  return new Blob([data.slice() as unknown as ArrayBuffer], { type: "application/pdf" });
}

/** Ouvre le PDF dans un nouvel onglet, avec repli par téléchargement direct. */
export function openPdfBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
