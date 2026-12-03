import { fmt, round2 } from '../utils.js';
import { makeDrawKit } from '../pdf.js';
import {
  formatPartyAddress, drawCenteredBankLine, drawJustifiedLines, drawJustifiedParagraphs, measureItemLines, paginateItems,
  buildItemFlow, metaSlotXs, drawEstimateRefLine, drawOptionsHeader, drawDepositLine,
  drawUsageRights, drawAcceptanceBlock, measureTermsPages, drawTermsPages,
} from './shared.js';

export async function renderInvoiceTypewriter(pdfDoc, ctx) {
  const kit = makeDrawKit(pdfDoc, ctx.fonts);
  const { mono, monoBold, SOFT, PAGE_W, PAGE_H,
          widthAt, wrapText, drawText, drawTextRight, drawTextCenter, drawRule, newPage, measure } = kit;

  const { seller, buyer, items, totals, mode, number, date, delivery, deliveryEnd,
          currencySym, project, category, intro, paymentNote, greeting,
          signature, footnote, fmtDate, fmtMoney, countryName: cn, tInvoice: tI,
          docType, docLabel, partyLabel, validUntil, optionalItems, closing, acceptanceBlock } = ctx;
  const isEstimate = docType === 'estimate';

  const M_L = 70, M_R = 70, M_T = 72, M_B = 56;
  const colRight = PAGE_W - M_R;
  const contentW = PAGE_W - M_L - M_R;
  const SIZE_BODY = 10.5;
  const SIZE_TITLE = 16;
  const LINE_H = 14;
  const LINE_TIGHT = 12;
  const LABEL_SIZE = 8;
  const RULE_NAME_GAP = 14;

  const cTotalRight  = colRight;
  const cAmountRight = M_L + contentW * 0.75;
  const cPriceRight  = M_L + contentW * 0.55;

  function drawLabel(text, x, yy, align = 'left') {
    if (align === 'right') drawTextRight(text, x, yy, monoBold, LABEL_SIZE, SOFT);
    else drawText(text, x, yy, monoBold, LABEL_SIZE, SOFT);
  }

  let y = PAGE_H - M_T;
  const topY = y;

  const buyerAddr  = formatPartyAddress(buyer,  cn, { includeContact: true, includeReference: true });
  const sellerAddr = formatPartyAddress(seller, cn, { includeContact: true });

  const colBuyerX = M_L;
  const colSellerX = colRight;

  drawLabel(partyLabel, colBuyerX, topY);
  drawLabel(tI('pdf_from'), colSellerX, topY, 'right');

  const partyColW = (contentW - 24) / 2;
  const fitCol = (lines, font) => lines.flatMap(ln => wrapText(ln, font, SIZE_BODY, partyColW));
  let yBuyer = topY - RULE_NAME_GAP;
  let ySeller = topY - RULE_NAME_GAP;
  for (const ln of fitCol([buyer.name, buyer.name2], monoBold)) { drawText(ln, colBuyerX, yBuyer, monoBold, SIZE_BODY); yBuyer -= LINE_H; }
  for (const ln of fitCol([seller.name, seller.name2], monoBold)) { drawTextRight(ln, colSellerX, ySeller, monoBold, SIZE_BODY); ySeller -= LINE_H; }
  for (const ln of fitCol(buyerAddr, mono))  { drawText(ln, colBuyerX, yBuyer, mono, SIZE_BODY); yBuyer -= LINE_TIGHT; }
  for (const ln of fitCol(sellerAddr, mono)) { drawTextRight(ln, colSellerX, ySeller, mono, SIZE_BODY); ySeller -= LINE_TIGHT; }

  const headerBottom = Math.min(yBuyer, ySeller) - 14;
  drawRule(headerBottom, 0.4, M_L, colRight);

  const serviceText = deliveryEnd && delivery && deliveryEnd !== delivery
    ? `${fmtDate(delivery)} \u2013 ${fmtDate(deliveryEnd)}`
    : (delivery ? fmtDate(delivery) : '');
  const metaRow = [];
  if (number) metaRow.push([tI('pdf_no'), number]);
  if (date) metaRow.push([tI('pdf_date'), fmtDate(date)]);
  if (serviceText) metaRow.push([tI('pdf_service'), serviceText]);
  if (isEstimate && validUntil) metaRow.push([tI('pdf_valid_until'), fmtDate(validUntil)]);

  const metaY = headerBottom - LINE_H * 1.6;
  if (metaRow.length > 0) {
    const slotWidth = contentW / metaRow.length;
    const xs = isEstimate
      ? metaSlotXs(metaRow.map(([lbl, val]) => Math.max(widthAt(lbl, monoBold, LABEL_SIZE), widthAt(val, mono, SIZE_BODY))), M_L, contentW, 12)
      : null;
    for (let i = 0; i < metaRow.length; i++) {
      const [lbl, val] = metaRow[i];
      const slotX = xs ? xs[i] : M_L + i * slotWidth;
      drawText(lbl, slotX, metaY, monoBold, LABEL_SIZE, SOFT);
      drawText(val, slotX, metaY - LINE_H, mono, SIZE_BODY);
    }
  }
  y = metaY - LINE_H * 3.4;

  if (isEstimate) { drawLabel(docLabel, M_L, y); y -= LINE_H * 1.6; }
  if (project) {
    const projLines = wrapText(project, monoBold, SIZE_TITLE, contentW);
    for (const ln of projLines) { drawText(ln, M_L, y, monoBold, SIZE_TITLE); y -= LINE_H * 1.4; }
    y -= LINE_H * 0.6;
  }
  if (ctx.estimateRef) {
    y = drawEstimateRefLine(ctx, kit, { x: M_L, y, maxWidth: contentW, font: mono, size: 9, lineHeight: LINE_H * 0.85 });
    y -= LINE_H * 0.8;
  }
  if (intro) {
    const introLines = wrapText(intro, mono, 9, contentW);
    y = drawJustifiedLines({
      lines: introLines, x: M_L, yStart: y, contentW, lineHeight: LINE_H * 0.85,
      font: mono, size: 9, drawText, widthAt,
    });
    y -= LINE_H * 0.8;
  }
  if (category) { drawText(category, M_L, y, monoBold, SIZE_BODY); y -= LINE_H * 1.6; } else { y -= LINE_H * 0.5; }

  const descWidthFor = (it) => cPriceRight - M_L - widthAt(fmtMoney(Number(it.price) || 0), monoBold, SIZE_BODY) - 20;
  const optionsHeaderAt = (yy) => drawOptionsHeader(ctx, kit, {
    x: M_L, right: colRight, y: yy, label: tI('pdf_options'),
    labelFont: monoBold, labelSize: LABEL_SIZE, noteFont: mono, noteSize: LABEL_SIZE, color: SOFT,
    lineHeight: LINE_TIGHT, gapBefore: LINE_H * 0.6, gapAfter: LINE_H * 1.4,
  });
  const optionsHeaderH = optionalItems.length ? -measure(() => optionsHeaderAt(0)) : 0;
  const { flow, heights: itemUnits } = buildItemFlow(items, optionalItems,
    it => measureItemLines(it, monoBold, SIZE_BODY, descWidthFor(it), wrapText) * LINE_H, optionsHeaderH);

  const FOOTER_TOP = M_B + LINE_H + 6;
  const PAGE_NUM_RESERVE = LINE_H * 0.9;
  const BOTTOM_LIMIT = FOOTER_TOP + PAGE_NUM_RESERVE;
  const MINI_HEADER_TOP = PAGE_H - M_T;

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
    titleLineHeight: LINE_H * 1.3, titleGap: LINE_H * 0.6,
    font: mono, size: 8.5, lineHeight: 11,
    beginPage: () => { newPage(); drawMiniHeader(); drawPageFooter(++termsPageNo); },
  };
  const totalPages = pages.length + measureTermsPages(ctx, kit, termsOpts);

  function drawTableHeader(yStart) {
    drawTextRight(tI('pdf_price'),  cPriceRight,  yStart, mono, SIZE_BODY);
    drawTextRight(tI('pdf_amount'), cAmountRight, yStart, mono, SIZE_BODY);
    drawTextRight(tI('pdf_total'),  cTotalRight,  yStart, mono, SIZE_BODY);
    return yStart - LINE_H * 1.4;
  }

  function drawItems(entries, yStart) {
    let yy = yStart;
    for (const entry of entries) {
      if (entry.head) yy = optionsHeaderAt(yy);
      const it = entry.item;
      const qty = Number(it.qty) || 0;
      const price = Number(it.price) || 0;
      const lineTotal = round2(qty * price);
      const descLines = wrapText(it.desc || '', monoBold, SIZE_BODY, descWidthFor(it));
      drawText(descLines[0] || '', M_L, yy, monoBold, SIZE_BODY);
      drawTextRight(fmtMoney(price), cPriceRight, yy, monoBold, SIZE_BODY);
      drawTextRight(String(qty % 1 === 0 ? qty : fmt(qty)), cAmountRight, yy, monoBold, SIZE_BODY);
      drawTextRight(fmtMoney(lineTotal), cTotalRight, yy, monoBold, SIZE_BODY);
      yy -= LINE_H;
      for (let i = 1; i < descLines.length; i++) {
        drawText(descLines[i], M_L, yy, mono, SIZE_BODY);
        yy -= LINE_H;
      }
    }
    return yy;
  }

  function drawPageFooter(pageNum) {
    drawRule(FOOTER_TOP, 0.6, M_L, colRight);
    drawCenteredBankLine(seller, kit, {
      y: M_B,
      font: monoBold,
      maxWidth: contentW,
      startSize: SIZE_BODY,
      minSize: 6,
    });
    if (totalPages > 1) {
      const label = tI('pdf_page_of').replace('{n}', pageNum).replace('{total}', totalPages);
      drawTextCenter(label, M_B - LINE_H * 1.8, mono, LABEL_SIZE - 0.5, SOFT);
    }
  }

  function drawTableEnd(yStart) {
    drawRule(yStart, 0.8, M_L, colRight);
    return yStart - LINE_H * 1.5;
  }

  function drawMiniHeader() {
    let yy = MINI_HEADER_TOP;
    const left = number ? `${docLabel} ${number}` : docLabel;
    drawText(left, M_L, yy, monoBold, LABEL_SIZE, SOFT);
    const cont = tI('pdf_continued');
    if (buyer.name) {
      drawTextRight(`${buyer.name} \u00b7 ${cont}`, colRight, yy, monoBold, LABEL_SIZE, SOFT);
    } else {
      drawTextRight(cont, colRight, yy, monoBold, LABEL_SIZE, SOFT);
    }
    yy -= LINE_H * 0.8;
    drawRule(yy, 0.4, M_L, colRight);
    yy -= LINE_H * 1.6;
    return yy;
  }

  function drawClosingBlock(yStart) {
    let yy = yStart;
    const sumLabel = tI('pdf_sum');
    drawText(sumLabel, cAmountRight - widthAt(sumLabel, mono, SIZE_BODY), yy, mono, SIZE_BODY);
    drawTextRight(fmtMoney(totals.net), cTotalRight, yy, mono, SIZE_BODY);
    yy -= LINE_H * 1.4;
    if (mode === 'S') {
      const vatGroups = Object.values(totals.groups || {}).filter(g => g.basis !== 0);
      for (const g of vatGroups) {
        const rateStr = g.rate % 1 === 0 ? String(g.rate) : fmt(g.rate);
        const vatLine = `${tI('total_tax_S')} ${rateStr}%`;
        drawText(vatLine, cAmountRight - widthAt(vatLine, mono, SIZE_BODY), yy, mono, SIZE_BODY);
        drawTextRight(fmtMoney(g.amount), cTotalRight, yy, mono, SIZE_BODY);
        yy -= LINE_H * 1.4;
      }
    }
    const grandLabel = tI('pdf_grand_total');
    drawText(grandLabel, cAmountRight - widthAt(grandLabel, monoBold, SIZE_BODY), yy, monoBold, SIZE_BODY);
    drawTextRight(fmtMoney(totals.grand), cTotalRight, yy, monoBold, SIZE_BODY);
    yy = drawDepositLine(ctx, { y: yy, drawRow: (label, value, rowY) => {
      const yRow = rowY - LINE_H * 1.4;
      drawText(label, cAmountRight - widthAt(label, mono, SIZE_BODY), yRow, mono, SIZE_BODY);
      drawTextRight(value, cTotalRight, yRow, mono, SIZE_BODY);
      return yRow;
    } });
    yy -= LINE_H * 2.2;

    if (mode !== 'S') {
      const vatLabel = tI('pdf_vat_' + mode);
      drawText(vatLabel || tI('pdf_vat_label'), M_L, yy, monoBold, SIZE_BODY);
      yy -= LINE_H * 1.8;
    }
    if (ctx.usageRights) {
      yy = drawUsageRights(ctx, kit, {
        x: M_L, y: yy, width: contentW, title: tI('pdf_usage_rights'),
        titleFont: monoBold, titleSize: LABEL_SIZE, titleColor: SOFT, titleGap: LINE_H,
        font: mono, size: SIZE_BODY - 1, lineHeight: LINE_TIGHT, justify: true,
      });
      yy -= LINE_H * 0.8;
    }

    if (footnote) {
      yy = drawJustifiedParagraphs({
        text: footnote, wrapText, x: M_L, yStart: yy, contentW, lineHeight: LINE_TIGHT,
        font: mono, size: SIZE_BODY - 1, color: SOFT, drawText, widthAt,
      });
      yy -= LINE_H * 0.8;
    } else { yy -= LINE_H * 0.2; }

    if (paymentNote) {
      yy = drawJustifiedParagraphs({
        text: paymentNote, wrapText, x: M_L, yStart: yy, contentW, lineHeight: LINE_H,
        font: mono, size: SIZE_BODY, drawText, widthAt,
      });
      yy -= LINE_H * 0.8;
    }
    if (closing) {
      yy = drawJustifiedParagraphs({
        text: closing, wrapText, x: M_L, yStart: yy, contentW, lineHeight: LINE_H,
        font: mono, size: SIZE_BODY, drawText, widthAt,
      });
      yy -= LINE_H * 0.8;
    }
    if (greeting)  { drawText(greeting,  M_L, yy, mono, SIZE_BODY); yy -= LINE_H; }
    if (signature) { drawText(signature, M_L, yy, mono, SIZE_BODY); yy -= LINE_H; }
    if (acceptanceBlock) {
      yy = drawAcceptanceBlock(ctx, kit, {
        x: M_L, y: yy - LINE_H * 1.6, width: contentW, title: tI('pdf_acceptance_title').toUpperCase(),
        titleFont: monoBold, titleSize: LABEL_SIZE, titleColor: SOFT,
        font: mono, size: SIZE_BODY - 1, captionSize: LABEL_SIZE, lineHeight: LINE_H, signSpace: LINE_H * 2,
        ruleThickness: 0.6,
      });
    }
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
}
