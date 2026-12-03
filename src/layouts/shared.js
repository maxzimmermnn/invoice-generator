export function shrinkToFit(text, font, maxWidth, widthAt, start, min = 5, step = 0.25) {
  let size = start;
  while (widthAt(text, font, size) > maxWidth && size > min) size -= step;
  return size;
}

export function formatPartyAddress(p, cn, { includeContact = false, includeReference = false } = {}) {
  return [
    p.line1,
    `${p.zip || ''} ${p.city || ''}`.trim(),
    p.country ? cn(p.country) : '',
    includeContact ? p.email : '',
    includeContact ? p.phone : '',
    p.vat ? `VAT: ${p.vat}` : '',
    p.siret ? `SIRET: ${p.siret}` : '',
    includeReference && p.reference ? `Ref: ${p.reference}` : '',
  ].filter(Boolean);
}

export function drawCenteredBankLine(seller, kit, { y, font, maxWidth, separator = '  \u00b7  ', startSize, minSize, color }) {
  const { drawTextCenter, widthAt } = kit;
  const parts = [
    seller.name,
    seller.bank,
    seller.iban ? `IBAN: ${seller.iban.replace(/(.{4})/g, '$1 ').trim()}` : '',
    seller.bic ? `BIC: ${seller.bic}` : '',
  ].filter(Boolean);
  const line = parts.join(separator);
  const size = shrinkToFit(line, font, maxWidth, widthAt, startSize, minSize);
  drawTextCenter(line, y, font, size, color);
}

export function drawJustifiedLines({
  lines, x, yStart, contentW, lineHeight,
  font, size, color, drawText, widthAt, justifyLast = false,
}) {
  let yy = yStart;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1 && !justifyLast;
    const words = line.split(/\s+/).filter(Boolean);

    let leftAlign = isLast || words.length < 2;
    if (!leftAlign) {
      const wordsW = words.reduce((s, w) => s + widthAt(w, font, size), 0);
      const extra = contentW - wordsW;
      if (extra <= 0) {
        leftAlign = true;
      } else {
        const gap = extra / (words.length - 1);
        let xx = x;
        for (let w = 0; w < words.length; w++) {
          drawText(words[w], xx, yy, font, size, color);
          xx += widthAt(words[w], font, size) + gap;
        }
      }
    }
    if (leftAlign) drawText(line, x, yy, font, size, color);
    yy -= lineHeight;
  }
  return yy;
}

export function drawJustifiedParagraphs({ text, wrapText, bottom, breakPage, ...opts }) {
  let yy = opts.yStart;
  let atTop = false;
  const paras = String(text).split('\n');
  const fitAt = (y) => (y < bottom ? 0 : Math.floor((y - bottom) / opts.lineHeight + 1e-6) + 1);
  for (let p = 0; p < paras.length; p++) {
    const para = paras[p];
    if (!para) { if (!atTop) yy -= opts.lineHeight; continue; }
    const lines = wrapText(para, opts.font, opts.size, opts.contentW);
    if (!breakPage) { yy = drawJustifiedLines({ ...opts, lines, yStart: yy }); continue; }
    const keepWithNext = lines.length === 1 && Boolean(paras[p + 1]);
    let from = 0;
    while (from < lines.length) {
      const fit = Math.max(atTop ? 1 : 0, fitAt(yy));
      const left = lines.length - from;
      const tooFew = !atTop && ((keepWithNext && fit < 3) || (fit === 1 && left > 1));
      if (fit === 0 || tooFew) { yy = breakPage(); atTop = true; continue; }
      const chunk = lines.slice(from, from + fit);
      from += chunk.length;
      yy = drawJustifiedLines({ ...opts, lines: chunk, yStart: yy, justifyLast: from < lines.length });
      atTop = false;
    }
  }
  return yy;
}

export function measureItemLines(item, font, size, maxWidth, wrapText) {
  const lines = wrapText(item.desc || '', font, size, maxWidth);
  return Math.max(1, lines.length);
}

export function paginateItems(items, lineHeights, firstPageBudget, midPageBudget, closingHeight) {
  const pages = [];
  let cursor = 0;
  let pageItems = [];
  let pageHeight = 0;
  let isFirst = true;

  while (cursor < items.length) {
    const budget = isFirst ? firstPageBudget : midPageBudget;
    const itemH = lineHeights[cursor];
    if (pageHeight + itemH <= budget) {
      pageItems.push(items[cursor]);
      pageHeight += itemH;
      cursor++;
    } else if (pageItems.length === 0) {
      pageItems.push(items[cursor]);
      pageHeight += itemH;
      cursor++;
    } else {
      pages.push({ items: pageItems, indexFrom: cursor - pageItems.length, indexTo: cursor - 1 });
      pageItems = [];
      pageHeight = 0;
      isFirst = false;
    }
  }
  if (pageItems.length > 0) {
    pages.push({ items: pageItems, indexFrom: cursor - pageItems.length, indexTo: cursor - 1 });
  }

  if (pages.length > 0) {
    const last = pages[pages.length - 1];
    const lastIsFirst = pages.length === 1;
    const lastBudget = lastIsFirst ? firstPageBudget : midPageBudget;
    const lastUsed = last.items.reduce((sum, _, i) => sum + lineHeights[last.indexFrom + i], 0);
    if (lastUsed + closingHeight > lastBudget) {
      pages.push({ items: [], indexFrom: items.length, indexTo: items.length - 1, isTail: true });
    }
  } else {
    pages.push({ items: [], indexFrom: 0, indexTo: -1 });
  }

  return pages;
}

export function buildItemFlow(items, optionalItems, rowHeight, optionsHeaderHeight) {
  const flow = items.map((item, i) => ({ item, pos: i + 1 }));
  (optionalItems || []).forEach((item, i) => flow.push({ item, pos: items.length + i + 1, option: true, head: i === 0 }));
  const heights = flow.map(e => rowHeight(e.item) + (e.head ? optionsHeaderHeight : 0));
  return { flow, heights };
}

export function metaSlotXs(widths, x, width, gap) {
  const slotW = width / widths.length;
  if (widths.every(w => w + gap <= slotW)) return widths.map((_, i) => x + i * slotW);
  const free = width - widths.reduce((s, w) => s + w, 0);
  const between = widths.length > 1 ? Math.max(gap, free / (widths.length - 1)) : 0;
  const xs = [];
  let xx = x;
  for (const w of widths) { xs.push(xx); xx += w + between; }
  return xs;
}

export function drawEstimateRefLine(ctx, kit, { x, y, maxWidth, font, size, color, lineHeight }) {
  const ref = ctx.estimateRef;
  if (!ref || !ref.number) return y;
  const text = ctx.tInvoice('pdf_estimate_ref', { number: ref.number, date: ctx.fmtDate(ref.date) });
  let yy = y;
  for (const ln of kit.wrapText(text, font, size, maxWidth)) { kit.drawText(ln, x, yy, font, size, color); yy -= lineHeight; }
  return yy;
}

export function drawOptionsHeader(ctx, kit, { x, right, y, label, labelFont, labelSize, noteFont, noteSize, color, lineHeight, gapBefore, gapAfter, rule }) {
  const { drawText, drawRule, widthAt, wrapText } = kit;
  const note = ctx.tInvoice('pdf_options_note');
  let yy = y - gapBefore;
  drawText(label, x, yy, labelFont, labelSize, color);
  const noteX = x + widthAt(label, labelFont, labelSize) + labelSize * 1.5;
  if (noteX + widthAt(note, noteFont, noteSize) <= right) {
    drawText(note, noteX, yy, noteFont, noteSize, color);
  } else {
    for (const ln of wrapText(note, noteFont, noteSize, right - x)) { yy -= lineHeight; drawText(ln, x, yy, noteFont, noteSize, color); }
  }
  if (rule) { yy -= rule.offset; drawRule(yy, rule.thickness, x, right); }
  return yy - gapAfter;
}

export function drawDepositLine(ctx, { y, drawRow }) {
  const d = ctx.deposit;
  if (!d || !(d.amount > 0)) return y;
  const pct = Number(d.value);
  const pctText = Number.isInteger(pct) ? String(pct) : String(pct).replace('.', ',');
  const label = d.type === 'percent'
    ? ctx.tInvoice('pdf_deposit_percent', { pct: pctText })
    : ctx.tInvoice('pdf_deposit');
  return drawRow(label, ctx.fmtMoney(d.amount), y);
}

export function drawUsageRights(ctx, kit, { x, y, width, title, titleFont, titleSize, titleColor, titleGap, font, size, color, lineHeight, justify }) {
  const text = ctx.usageRights;
  if (!text) return y;
  const { drawText, wrapText, widthAt } = kit;
  let yy = y;
  drawText(title, x, yy, titleFont, titleSize, titleColor);
  yy -= titleGap;
  if (justify) {
    return drawJustifiedParagraphs({ text, wrapText, x, yStart: yy, contentW: width, lineHeight, font, size, color, drawText, widthAt });
  }
  for (const ln of wrapText(text, font, size, width)) { drawText(ln, x, yy, font, size, color); yy -= lineHeight; }
  return yy;
}

export function drawAcceptanceBlock(ctx, kit, { x, y, width, title, titleFont, titleSize, titleColor, font, size, color, captionSize, lineHeight, signSpace, gutter = 24, ruleThickness = 0.4 }) {
  const { drawText, drawRule, wrapText } = kit;
  const tI = ctx.tInvoice;
  let yy = y;
  drawText(title, x, yy, titleFont, titleSize, titleColor);
  yy -= lineHeight;
  for (const ln of wrapText(tI('pdf_acceptance_note'), font, size, width)) { drawText(ln, x, yy, font, size, color); yy -= lineHeight; }
  yy -= signSpace;
  const colW = (width - gutter) / 2;
  drawRule(yy, ruleThickness, x, x + colW);
  drawRule(yy, ruleThickness, x + colW + gutter, x + width);
  yy -= lineHeight * 0.9;
  drawText(tI('pdf_acceptance_place_date'), x, yy, font, captionSize, color);
  drawText(tI('pdf_acceptance_signature'), x + colW + gutter, yy, font, captionSize, color);
  return yy - lineHeight;
}

function flowTerms(ctx, kit, o, paint) {
  const { drawText, wrapText, widthAt } = kit;
  let pages = 0;
  const breakPage = () => {
    pages++;
    if (paint) o.beginPage();
    return o.top;
  };
  let yy = breakPage();
  for (const ln of wrapText(o.title, o.titleFont, o.titleSize, o.width)) {
    drawText(ln, o.x, yy, o.titleFont, o.titleSize, o.titleColor);
    yy -= o.titleLineHeight;
  }
  yy -= o.titleGap;
  drawJustifiedParagraphs({
    text: ctx.terms, wrapText, x: o.x, yStart: yy, contentW: o.width, lineHeight: o.lineHeight,
    font: o.font, size: o.size, color: o.color, drawText, widthAt, bottom: o.bottom, breakPage,
  });
  return pages;
}

export function measureTermsPages(ctx, kit, opts) {
  return ctx.terms ? kit.measure(() => flowTerms(ctx, kit, opts, false)) : 0;
}

export function drawTermsPages(ctx, kit, opts) {
  if (ctx.terms) flowTerms(ctx, kit, opts, true);
}
