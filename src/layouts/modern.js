import { fmt, round2 } from '../utils.js';
import { makeDrawKit } from '../pdf.js';
import {
  formatPartyAddress, drawCenteredBankLine, measureItemLines, paginateItems, shrinkToFit,
  buildItemFlow, metaSlotXs, drawEstimateRefLine, drawOptionsHeader, drawDepositLine,
  drawUsageRights, drawAcceptanceBlock, measureTermsPages, drawTermsPages,
} from './shared.js';

export async function renderInvoiceModern(pdfDoc, ctx) {
  const kit = makeDrawKit(pdfDoc, ctx.fonts);
  const { mono, monoBold, SOFT, PAGE_W, PAGE_H,
          widthAt, wrapText, drawText, drawTextRight, drawTextCenter, drawRule, newPage, measure } = kit;
  const { seller, buyer, items, totals, mode, number, date, delivery, deliveryEnd,
          currencySym, project, category, intro, paymentNote, greeting,
          signature, footnote, fmtDate, fmtMoney, countryName: cn, tInvoice: tI,
          docType, docLabel, partyLabel, validUntil, optionalItems, closing, acceptanceBlock } = ctx;
  const isEstimate = docType === 'estimate';

  const M_L = 56, M_R = 56, M_T = 64, M_B = 56;
  const colRight = PAGE_W - M_R;
  const contentW = PAGE_W - M_L - M_R;

  const SIZE_TINY = 7.5;
  const SIZE_LABEL = 8.5;
  const SIZE_BODY = 10.5;
  const SIZE_HEAD = 16;
  const SIZE_TITLE = 16;
  const LINE = 14;
  const LINE_TIGHT = 12;

  const cTotalRight  = colRight;
  const cAmountRight = M_L + contentW * 0.62;
  const cPriceRight  = M_L + contentW * 0.82;
  const descColW     = cAmountRight - M_L - 16;

  let y = PAGE_H - M_T;

  drawText(docLabel, M_L, y, monoBold, SIZE_LABEL, SOFT);
  if (category) drawTextRight(category.toUpperCase(), colRight, y, monoBold, SIZE_LABEL, SOFT);
  y -= LINE * 0.5;
  drawRule(y, 0.4, M_L, colRight);
  y -= LINE * 2.4;

  if (project) {
    const projLines = wrapText(project, monoBold, SIZE_TITLE, contentW);
    for (const ln of projLines) { drawText(ln, M_L, y, monoBold, SIZE_TITLE); y -= LINE * 1.1; }
  } else if (number) {
    drawText(number, M_L, y, monoBold, SIZE_HEAD);
    y -= SIZE_HEAD * 1.15;
    y -= LINE * 0.4;
  }

  const meta = [];
  if (number) meta.push([tI('pdf_no'),    number]);
  if (date)   meta.push([tI('pdf_date'),  fmtDate(date)]);
  const svc = deliveryEnd && delivery && deliveryEnd !== delivery
    ? `${fmtDate(delivery)} \u2013 ${fmtDate(deliveryEnd)}`
    : (delivery ? fmtDate(delivery) : '');
  if (svc) meta.push([tI('pdf_service'), svc]);
  if (isEstimate && validUntil) meta.push([tI('pdf_valid_until'), fmtDate(validUntil)]);

  if (meta.length) {
    const slotW = contentW / meta.length;
    const xs = isEstimate
      ? metaSlotXs(meta.map(([lbl, val]) => Math.max(widthAt(lbl, monoBold, SIZE_LABEL), widthAt(val, mono, SIZE_BODY))), M_L, contentW, 12)
      : null;
    const yL = y;
    const yV = y - LINE * 1.05;
    for (let i = 0; i < meta.length; i++) {
      const [lbl, val] = meta[i];
      const x = xs ? xs[i] : M_L + i * slotW;
      drawText(lbl, x, yL, monoBold, SIZE_LABEL, SOFT);
      drawText(val, x, yV, mono, SIZE_BODY);
    }
    y = yV - LINE * 2.6;
  }

  const colL = M_L;
  const colR = M_L + contentW * 0.55;
  drawText(partyLabel, colL, y, monoBold, SIZE_LABEL, SOFT);
  drawText(tI('pdf_from'),      colR, y, monoBold, SIZE_LABEL, SOFT);
  y -= LINE * 1.2;

  const buyerColW  = contentW * 0.55 - 12;
  const sellerColW = contentW * 0.45 - 12;
  let yL2 = y, yR2 = y;
  for (const name of [buyer.name, buyer.name2]) {
    for (const w of wrapText(name, monoBold, SIZE_BODY, buyerColW)) { drawText(w, colL, yL2, monoBold, SIZE_BODY); yL2 -= LINE; }
  }
  for (const name of [seller.name, seller.name2]) {
    for (const w of wrapText(name, monoBold, SIZE_BODY, sellerColW)) { drawText(w, colR, yR2, monoBold, SIZE_BODY); yR2 -= LINE; }
  }

  const buyerLines  = formatPartyAddress(buyer,  cn, { includeContact: true, includeReference: true });
  const sellerLines = formatPartyAddress(seller, cn, { includeContact: true });
  for (const ln of buyerLines) {
    for (const w of wrapText(ln, mono, SIZE_BODY, buyerColW)) {
      drawText(w, colL, yL2, mono, SIZE_BODY, SOFT); yL2 -= LINE_TIGHT;
    }
  }
  for (const ln of sellerLines) {
    for (const w of wrapText(ln, mono, SIZE_BODY, sellerColW)) {
      drawText(w, colR, yR2, mono, SIZE_BODY, SOFT); yR2 -= LINE_TIGHT;
    }
  }
  y = Math.min(yL2, yR2) - LINE * 1.6;

  if (ctx.estimateRef) {
    y = drawEstimateRefLine(ctx, kit, { x: M_L, y, maxWidth: contentW, font: mono, size: 9, color: SOFT, lineHeight: LINE * 0.85 });
    y -= LINE * 1.2;
  }

  if (intro) {
    for (const ln of wrapText(intro, mono, 9, contentW)) { drawText(ln, M_L, y, mono, 9); y -= LINE * 0.85; }
    y -= LINE * 2;
  }

  const optionsHeaderAt = (yy) => drawOptionsHeader(ctx, kit, {
    x: M_L, right: colRight, y: yy, label: tI('pdf_options'),
    labelFont: monoBold, labelSize: SIZE_LABEL, noteFont: mono, noteSize: SIZE_TINY, color: SOFT,
    lineHeight: LINE * 0.8, gapBefore: LINE * 0.6, gapAfter: LINE * 1.2, rule: { offset: LINE * 0.5, thickness: 0.3 },
  });
  const optionsHeaderH = optionalItems.length ? -measure(() => optionsHeaderAt(0)) : 0;
  const { flow, heights: itemUnits } = buildItemFlow(items, optionalItems,
    it => measureItemLines(it, mono, SIZE_BODY, descColW, wrapText) * LINE, optionsHeaderH);
  const FOOTER_RESERVE_PAGE_NUM = LINE * 0.7;
  const FOOTER_RESERVE_BANK = LINE * 1.6;
  const BOTTOM_LIMIT = M_B + FOOTER_RESERVE_BANK + FOOTER_RESERVE_PAGE_NUM;

  const tableSpace = (top) => measure(() => drawTableEnd(drawTableHeader(top)) - top);
  const firstPageBudget = y + tableSpace(y) - BOTTOM_LIMIT;
  const midTop = measure(drawMiniHeader);
  const midPageBudget = midTop + tableSpace(midTop) - BOTTOM_LIMIT;
  const closingHeight = -measure(() => drawClosingBlock(0));

  const pages = paginateItems(flow, itemUnits, firstPageBudget, midPageBudget, closingHeight);
  let termsPageNo = pages.length;
  const termsOpts = {
    x: M_L, width: contentW, top: midTop, bottom: BOTTOM_LIMIT,
    title: tI('pdf_terms_title'), titleFont: monoBold, titleSize: 12,
    titleLineHeight: LINE * 1.2, titleGap: LINE * 0.6,
    font: mono, size: 8, lineHeight: 10.5,
    beginPage: () => { newPage(); drawMiniHeader(); drawPageFooter(++termsPageNo); },
  };
  const totalPages = pages.length + measureTermsPages(ctx, kit, termsOpts);

  function drawTableHeader(yStart) {
    drawText(tI('th_desc'),         M_L,          yStart, monoBold, SIZE_LABEL, SOFT);
    drawTextRight(tI('pdf_amount'), cAmountRight, yStart, monoBold, SIZE_LABEL, SOFT);
    drawTextRight(tI('pdf_price'),  cPriceRight,  yStart, monoBold, SIZE_LABEL, SOFT);
    drawTextRight(tI('pdf_total'),  cTotalRight,  yStart, monoBold, SIZE_LABEL, SOFT);
    let yy = yStart - LINE * 0.5;
    drawRule(yy, 0.4, M_L, colRight);
    yy -= LINE * 1.2;
    return yy;
  }

  function drawItems(entries, yStart) {
    let yy = yStart;
    for (const entry of entries) {
      if (entry.head) yy = optionsHeaderAt(yy);
      const it = entry.item;
      const qty = Number(it.qty) || 0;
      const price = Number(it.price) || 0;
      const lineTotal = round2(qty * price);
      const descLines = wrapText(it.desc || '', mono, SIZE_BODY, descColW);
      drawText(descLines[0] || '', M_L, yy, mono, SIZE_BODY);
      drawTextRight(String(qty % 1 === 0 ? qty : fmt(qty)), cAmountRight, yy, mono, SIZE_BODY);
      drawTextRight(fmtMoney(price), cPriceRight, yy, mono, SIZE_BODY);
      drawTextRight(fmtMoney(lineTotal), cTotalRight, yy, mono, SIZE_BODY);
      yy -= LINE;
      for (let j = 1; j < descLines.length; j++) {
        drawText(descLines[j], M_L, yy, mono, SIZE_BODY, SOFT);
        yy -= LINE;
      }
    }
    return yy;
  }

  function drawPageFooter(pageNum) {
    const footY = M_B;
    drawRule(footY + LINE * 1.2, 0.3, M_L, colRight);
    drawCenteredBankLine(seller, kit, {
      y: footY,
      font: mono,
      maxWidth: contentW,
      startSize: SIZE_TINY,
      minSize: 5,
      color: SOFT,
    });
    if (totalPages > 1) {
      const label = tI('pdf_page_of').replace('{n}', pageNum).replace('{total}', totalPages);
      drawTextCenter(label, footY - LINE * 0.9, mono, SIZE_TINY - 0.5, SOFT);
    }
  }

  function drawTableEnd(yStart) {
    drawRule(yStart - LINE * 0.4, 0.4, M_L, colRight);
    return yStart - LINE * 1.8;
  }

  function drawMiniHeader() {
    let yy = PAGE_H - M_T;
    const left = number ? `${docLabel} ${number}` : docLabel;
    drawText(left, M_L, yy, monoBold, SIZE_LABEL, SOFT);
    const cont = tI('pdf_continued');
    if (buyer.name) {
      drawTextRight(`${buyer.name} \u00b7 ${cont}`, colRight, yy, monoBold, SIZE_LABEL, SOFT);
    } else {
      drawTextRight(cont, colRight, yy, monoBold, SIZE_LABEL, SOFT);
    }
    yy -= LINE * 0.5;
    drawRule(yy, 0.4, M_L, colRight);
    yy -= LINE * 2.0;
    return yy;
  }

  let pageY = y;
  pageY = drawTableHeader(pageY);
  if (pages[0].items.length > 0) {
    pageY = drawItems(pages[0].items, pageY);
  }
  if (pages.length === 1) drawClosingBlock(drawTableEnd(pageY));
  drawPageFooter(1);

  for (let pi = 1; pi < pages.length; pi++) {
    newPage();
    let yy = drawMiniHeader();
    yy = drawTableHeader(yy);
    if (pages[pi].items.length > 0) {
      yy = drawItems(pages[pi].items, yy);
    }
    if (pi === pages.length - 1) drawClosingBlock(drawTableEnd(yy));
    drawPageFooter(pi + 1);
  }
  drawTermsPages(ctx, kit, termsOpts);

  function drawClosingBlock(yStart) {
    let yy = yStart;
    const labelX = M_L + contentW * 0.55;
    const valueXRight = colRight;
    drawText(tI('pdf_sum').toUpperCase(), labelX, yy, monoBold, SIZE_LABEL, SOFT);
    drawTextRight(fmtMoney(totals.net), valueXRight, yy, mono, SIZE_BODY);
    yy -= LINE * 1.1;
    const vatGroups = mode === 'S'
      ? Object.values(totals.groups || {}).filter(g => g.basis !== 0)
      : [];
    if (vatGroups.length > 0) {
      for (const g of vatGroups) {
        const rateStr = g.rate % 1 === 0 ? String(g.rate) : fmt(g.rate);
        drawText(`${tI('total_tax_S')} ${rateStr}%`, labelX, yy, monoBold, SIZE_LABEL, SOFT);
        drawTextRight(fmtMoney(g.amount), valueXRight, yy, mono, SIZE_BODY);
        yy -= LINE * 1.1;
      }
      yy -= LINE * 0.7;
    } else {
      drawText(tI('total_tax_S'), labelX, yy, monoBold, SIZE_LABEL, SOFT);
      const vatNote = (tI('pdf_vat_' + mode) || '').replace(/^[^:]+:\s*/, '');
      drawTextRight(vatNote, valueXRight, yy, mono, SIZE_BODY - 1, SOFT);
      yy -= LINE * 1.8;
    }
    drawRule(yy + LINE * 0.7, 0.5, labelX, valueXRight);
    yy -= LINE * 0.9;
    drawText(tI('pdf_grand_total').toUpperCase(), labelX, yy, monoBold, SIZE_LABEL, SOFT);
    drawTextRight(fmtMoney(totals.grand), valueXRight, yy - LINE * 0.25, monoBold, SIZE_BODY + 2);
    yy = drawDepositLine(ctx, { y: yy, drawRow: (label, value, rowY) => {
      const yRow = rowY - LINE * 1.6;
      const text = label.toUpperCase();
      const room = valueXRight - widthAt(value, mono, SIZE_BODY) - 10 - labelX;
      drawText(text, labelX, yRow, monoBold, shrinkToFit(text, monoBold, room, widthAt, SIZE_LABEL), SOFT);
      drawTextRight(value, valueXRight, yRow, mono, SIZE_BODY);
      return yRow;
    } });
    yy -= LINE * 2.4;

    if (ctx.usageRights) {
      yy = drawUsageRights(ctx, kit, {
        x: M_L, y: yy, width: contentW, title: tI('pdf_usage_rights'),
        titleFont: monoBold, titleSize: SIZE_LABEL, titleColor: SOFT, titleGap: LINE,
        font: mono, size: SIZE_BODY - 1.5, lineHeight: LINE_TIGHT,
      });
      yy -= LINE * 0.6;
    }

    if (footnote) {
      for (const ln of wrapText(footnote, mono, SIZE_BODY - 1.5, contentW)) {
        drawText(ln, M_L, yy, mono, SIZE_BODY - 1.5, SOFT); yy -= LINE_TIGHT;
      }
      yy -= LINE * 0.6;
    }

    if (paymentNote) {
      drawText(tI('pdf_payment'), M_L, yy, monoBold, SIZE_LABEL, SOFT);
      yy -= LINE;
      for (const ln of wrapText(paymentNote, mono, SIZE_BODY, contentW)) {
        drawText(ln, M_L, yy, mono, SIZE_BODY); yy -= LINE;
      }
      yy -= LINE * 0.4;
    }
    if (closing) {
      for (const ln of wrapText(closing, mono, SIZE_BODY, contentW)) { drawText(ln, M_L, yy, mono, SIZE_BODY); yy -= LINE; }
      yy -= LINE * 0.4;
    }
    if (greeting)  { drawText(greeting,  M_L, yy, mono, SIZE_BODY); yy -= LINE; }
    if (signature) { drawText(signature, M_L, yy, monoBold, SIZE_BODY); yy -= LINE; }
    if (acceptanceBlock) {
      yy = drawAcceptanceBlock(ctx, kit, {
        x: M_L, y: yy - LINE * 1.4, width: contentW, title: tI('pdf_acceptance_title').toUpperCase(),
        titleFont: monoBold, titleSize: SIZE_LABEL, titleColor: SOFT,
        font: mono, size: SIZE_BODY - 1.5, color: SOFT, captionSize: SIZE_TINY, lineHeight: LINE, signSpace: LINE * 1.8,
      });
    }
    return yy;
  }
}
