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
  font, size, color, drawText, widthAt,
}) {
  let yy = yStart;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const isLast = i === lines.length - 1;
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

export function drawJustifiedParagraphs({ text, wrapText, ...opts }) {
  let yy = opts.yStart;
  for (const para of String(text).split('\n')) {
    if (!para) { yy -= opts.lineHeight; continue; }
    const lines = wrapText(para, opts.font, opts.size, opts.contentW);
    yy = drawJustifiedLines({ ...opts, lines, yStart: yy });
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
