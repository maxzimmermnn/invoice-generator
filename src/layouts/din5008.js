import { fmt, round2 } from '../utils.js';
import { makeDrawKit } from '../pdf.js';
import {
  shrinkToFit, measureItemLines, paginateItems,
  buildItemFlow, drawEstimateRefLine, drawOptionsHeader, drawDepositLine,
  drawUsageRights, drawAcceptanceBlock, measureTermsPages, drawTermsPages,
} from './shared.js';

export async function renderInvoiceDIN5008(pdfDoc, ctx) {
  const kit = makeDrawKit(pdfDoc, ctx.fonts);
  const { mono, monoBold, SOFT, PAGE_W, PAGE_H,
          widthAt, wrapText, drawText, drawTextRight, drawTextCenter, drawRule, newPage, measure } = kit;
  const { seller, buyer, items, totals, mode, number, date, delivery, deliveryEnd,
          currencySym, project, category, intro, paymentNote, greeting,
          signature, footnote, fmtDate, fmtMoney, countryName: cn, tInvoice: tI,
          docType, docLabel, validUntil, optionalItems, closing, acceptanceBlock } = ctx;
  const isEstimate = docType === 'estimate';

  const mm = (n) => n * 2.83464567;
  const M_L = mm(25);
  const M_R = mm(20);
  const colRight = PAGE_W - M_R;
  const contentW = PAGE_W - M_L - M_R;

  const SIZE = 10.5;
  const SIZE_SMALL = 8;
  const SIZE_TITLE = 13;
  const LINE = 13;
  const LINE_TIGHT = 11;

  const cPosRight    = M_L + mm(10);
  const cTotalRight  = colRight;
  const cAmountRight = colRight - mm(28);
  const cPriceRight  = colRight - mm(56);
  const descX        = cPosRight + mm(4);

  const senderLineY = PAGE_H - mm(45);
  const senderMini = [seller.name, seller.line1, `${seller.zip || ''} ${seller.city || ''}`.trim()]
    .filter(Boolean).join(' \u00b7 ');
  const senderSize = shrinkToFit(senderMini, mono, mm(85), widthAt, SIZE_SMALL, 5.5);
  drawText(senderMini, M_L, senderLineY, mono, senderSize, SOFT);
  drawRule(senderLineY - 2, 0.3, M_L, M_L + mm(85));

  const recipientLines = [
    buyer.name,
    buyer.name2,
    buyer.line1,
    `${buyer.zip || ''} ${buyer.city || ''}`.trim(),
    (buyer.country && buyer.country !== seller.country) ? cn(buyer.country).toUpperCase() : '',
  ].filter(Boolean);
  let y = PAGE_H - mm(52);
  for (const ln of recipientLines) { drawText(ln, M_L, y, mono, SIZE); y -= LINE; }

  const infoValueX = M_L + mm(125);
  const infoLabelX = isEstimate
    ? Math.min(M_L + mm(110), infoValueX - mm(2) - Math.max(...[tI('pdf_no'), tI('pdf_date'), tI('pdf_service'), tI('pdf_valid_until'), tI('pdf_vat_id_label')]
      .map(lbl => widthAt(lbl, mono, SIZE_SMALL))))
    : M_L + mm(110);
  let infoY = PAGE_H - mm(52);
  const drawInfo = (label, value) => {
    if (!value) return;
    drawText(label, infoLabelX, infoY, mono, SIZE_SMALL, SOFT);
    drawText(value, infoValueX, infoY, mono, SIZE);
    infoY -= LINE;
  };
  drawInfo(tI('pdf_no'),   number);
  drawInfo(tI('pdf_date'), fmtDate(date));
  if (delivery) {
    const svc = deliveryEnd && deliveryEnd !== delivery
      ? `${fmtDate(delivery)} \u2013 ${fmtDate(deliveryEnd)}` : fmtDate(delivery);
    drawInfo(tI('pdf_service'), svc);
  }
  if (isEstimate && validUntil) drawInfo(tI('pdf_valid_until'), fmtDate(validUntil));
  if (seller.vat) drawInfo(tI('pdf_vat_id_label'), seller.vat);

  y = PAGE_H - mm(98);
  const numberLabel = isEstimate ? tI('pdf_doc_title_estimate') : tI('pdf_no');
  const subject = project
    ? (number ? `${numberLabel} ${number}: ${project}` : project)
    : (number ? `${numberLabel} ${number}` : docLabel);
  for (const ln of wrapText(subject, monoBold, SIZE_TITLE, contentW)) {
    drawText(ln, M_L, y, monoBold, SIZE_TITLE); y -= LINE * 1.4;
  }
  if (buyer.vat) {
    for (const ln of wrapText(`${tI('pdf_buyer_vat_id_label')}: ${buyer.vat}`, mono, 9, contentW)) {
      drawText(ln, M_L, y, mono, 9); y -= LINE * 0.85;
    }
    y -= LINE * 0.55;
  }
  if (ctx.estimateRef) {
    y = drawEstimateRefLine(ctx, kit, { x: M_L, y, maxWidth: contentW, font: mono, size: 9, lineHeight: LINE * 0.85 });
    y -= LINE * 0.55;
  }
  y -= LINE * 0.5;

  if (intro) {
    for (const ln of wrapText(intro, mono, 9, contentW)) { drawText(ln, M_L, y, mono, 9); y -= LINE * 0.85; }
    y -= LINE * 2;
  }
  if (category) { drawText(category, M_L, y, monoBold, SIZE); y -= LINE * 1.4; }

  const descWidthFor = (it) => cPriceRight - widthAt(fmtMoney(Number(it.price) || 0), mono, SIZE) - descX - mm(6);
  const optionsHeaderAt = (yy) => drawOptionsHeader(ctx, kit, {
    x: M_L, right: colRight, y: yy, label: tI('pdf_options'),
    labelFont: monoBold, labelSize: SIZE, noteFont: mono, noteSize: SIZE_SMALL, color: SOFT,
    lineHeight: LINE * 0.8, gapBefore: LINE * 0.6, gapAfter: LINE * 1.2, rule: { offset: LINE * 0.4, thickness: 0.3 },
  });
  const optionsHeaderH = optionalItems.length ? -measure(() => optionsHeaderAt(0)) : 0;
  const { flow, heights: itemUnits } = buildItemFlow(items, optionalItems,
    it => measureItemLines(it, mono, SIZE, descWidthFor(it), wrapText) * LINE, optionsHeaderH);

  const FOOTER_TOP = mm(20) + LINE * 1.5;
  const PAGE_NUM_RESERVE = LINE * 0.7;
  const BOTTOM_LIMIT = FOOTER_TOP + PAGE_NUM_RESERVE;
  const MINI_HEADER_TOP = PAGE_H - mm(30);

  const tableSpace = (top) => measure(() => drawTableEnd(drawTableHeader(top)) - top);
  const firstPageBudget = y + tableSpace(y) - BOTTOM_LIMIT;
  const midTop = measure(drawMiniHeader);
  const midPageBudget = midTop + tableSpace(midTop) - BOTTOM_LIMIT;
  const closingHeight = -measure(() => drawClosingBlock(0));

  const pages = paginateItems(flow, itemUnits, firstPageBudget, midPageBudget, closingHeight);
  let termsPageNo = pages.length;
  const termsOpts = {
    x: M_L, width: contentW, top: midTop, bottom: BOTTOM_LIMIT,
    title: tI('pdf_terms_title'), titleFont: monoBold, titleSize: SIZE_TITLE,
    titleLineHeight: LINE * 1.4, titleGap: LINE * 0.5,
    font: mono, size: 8, lineHeight: 10,
    beginPage: () => { newPage(); drawMiniHeader(); drawPageFooter(++termsPageNo); },
  };
  const totalPages = pages.length + measureTermsPages(ctx, kit, termsOpts);

  function drawTableHeader(yStart) {
    drawText('Pos.', M_L, yStart, mono, SIZE, SOFT);
    drawText(tI('th_desc'), descX, yStart, mono, SIZE, SOFT);
    drawTextRight(tI('pdf_amount'), cAmountRight, yStart, mono, SIZE, SOFT);
    drawTextRight(tI('pdf_price'),  cPriceRight,  yStart, mono, SIZE, SOFT);
    drawTextRight(tI('pdf_total'),  cTotalRight,  yStart, mono, SIZE, SOFT);
    let yy = yStart - LINE * 0.4;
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
      const descLines = wrapText(it.desc || '', mono, SIZE, descWidthFor(it));
      drawTextRight(String(entry.pos), cPosRight, yy, mono, SIZE, SOFT);
      drawText(descLines[0] || '', descX, yy, mono, SIZE);
      drawTextRight(String(qty % 1 === 0 ? qty : fmt(qty)), cAmountRight, yy, mono, SIZE);
      drawTextRight(fmtMoney(price), cPriceRight, yy, mono, SIZE);
      drawTextRight(fmtMoney(lineTotal), cTotalRight, yy, mono, SIZE);
      yy -= LINE;
      for (let j = 1; j < descLines.length; j++) {
        drawText(descLines[j], descX, yy, mono, SIZE);
        yy -= LINE;
      }
    }
    return yy;
  }

  function drawPageFooter(pageNum) {
    const footY = mm(20);
    drawRule(footY + LINE * 1.5, 0.3, M_L, colRight);
    const colW = contentW / 3;
    const col1 = [seller.name, seller.name2, seller.line1, `${seller.zip || ''} ${seller.city || ''}`.trim(), seller.country ? cn(seller.country) : ''].filter(Boolean);
    const col2 = [seller.phone, seller.email, seller.vat ? `${tI('pdf_vat_id_label')}: ${seller.vat}` : '', seller.siret ? `SIRET: ${seller.siret}` : ''].filter(Boolean);
    const col3 = [seller.bank, seller.iban ? `IBAN: ${seller.iban.replace(/(.{4})/g, '$1 ').trim()}` : '', seller.bic ? `BIC: ${seller.bic}` : ''].filter(Boolean);
    const drawCol = (lines, x) => {
      let yy = footY + LINE * 0.8;
      for (const ln of lines) {
        const s = shrinkToFit(ln, mono, colW - mm(4), widthAt, SIZE_SMALL, 5.5);
        drawText(ln, x, yy, mono, s, SOFT);
        yy -= LINE_TIGHT * 0.85;
      }
    };
    drawCol(col1, M_L);
    drawCol(col2, M_L + colW);
    drawCol(col3, M_L + colW * 2);
    if (totalPages > 1) {
      const label = tI('pdf_page_of').replace('{n}', pageNum).replace('{total}', totalPages);
      drawTextCenter(label, mm(8), mono, SIZE_SMALL - 0.5, SOFT);
    }
  }

  function drawTableEnd(yStart) {
    drawRule(yStart - LINE * 0.4, 0.4, M_L, colRight);
    return yStart - LINE * 1.6;
  }

  function drawMiniHeader() {
    let yy = MINI_HEADER_TOP;
    const left = number ? `${docLabel} ${number}` : docLabel;
    drawText(left, M_L, yy, monoBold, SIZE);
    const cont = tI('pdf_continued');
    if (buyer.name) {
      drawTextRight(`${buyer.name} \u00b7 ${cont}`, colRight, yy, mono, SIZE_SMALL, SOFT);
    } else {
      drawTextRight(cont, colRight, yy, mono, SIZE_SMALL, SOFT);
    }
    yy -= LINE * 0.5;
    drawRule(yy, 0.4, M_L, colRight);
    yy -= LINE * 1.6;
    return yy;
  }

  function drawClosingBlock(yStart) {
    let yy = yStart;
    const totalLabelX = cAmountRight - mm(2);
    drawTextRight(tI('pdf_sum') + ':', totalLabelX, yy, mono, SIZE);
    drawTextRight(fmtMoney(totals.net), cTotalRight, yy, mono, SIZE);
    yy -= LINE;
    if (mode === 'S') {
      const vatGroups = Object.values(totals.groups || {}).filter(g => g.basis !== 0);
      for (const g of vatGroups) {
        const rateStr = g.rate % 1 === 0 ? String(g.rate) : fmt(g.rate);
        drawTextRight(`${tI('total_tax_S')} ${rateStr}%:`, totalLabelX, yy, mono, SIZE);
        drawTextRight(fmtMoney(g.amount), cTotalRight, yy, mono, SIZE);
        yy -= LINE;
      }
    }
    drawRule(yy, 0.4, M_L + mm(80), colRight);
    yy -= LINE;
    drawTextRight(tI('pdf_grand_total') + ':', totalLabelX, yy, monoBold, SIZE);
    drawTextRight(fmtMoney(totals.grand), cTotalRight, yy, monoBold, SIZE);
    yy = drawDepositLine(ctx, { y: yy, drawRow: (label, value, rowY) => {
      const yRow = rowY - LINE;
      drawTextRight(label + ':', totalLabelX, yRow, mono, SIZE);
      drawTextRight(value, cTotalRight, yRow, mono, SIZE);
      return yRow;
    } });
    yy -= LINE * 2;

    if (mode !== 'S') {
      drawText(tI('pdf_vat_' + mode), M_L, yy, monoBold, SIZE); yy -= LINE * 1.4;
    }
    if (ctx.usageRights) {
      yy = drawUsageRights(ctx, kit, {
        x: M_L, y: yy, width: contentW, title: tI('pdf_usage_rights'),
        titleFont: monoBold, titleSize: SIZE - 1, titleGap: LINE,
        font: mono, size: SIZE - 1, lineHeight: LINE_TIGHT,
      });
      yy -= LINE * 0.6;
    }
    if (footnote) {
      for (const ln of wrapText(footnote, mono, SIZE - 1, contentW)) { drawText(ln, M_L, yy, mono, SIZE - 1, SOFT); yy -= LINE_TIGHT; }
      yy -= LINE * 0.6;
    }
    if (paymentNote) {
      for (const ln of wrapText(paymentNote, mono, SIZE, contentW)) { drawText(ln, M_L, yy, mono, SIZE); yy -= LINE; }
      yy -= LINE * 0.8;
    }
    if (closing) {
      for (const ln of wrapText(closing, mono, SIZE, contentW)) { drawText(ln, M_L, yy, mono, SIZE); yy -= LINE; }
      yy -= LINE * 0.8;
    }
    if (greeting)  { drawText(greeting,  M_L, yy, mono, SIZE); yy -= LINE * 1.4; }
    if (signature) { drawText(signature, M_L, yy, mono, SIZE); yy -= LINE; }
    if (acceptanceBlock) {
      yy = drawAcceptanceBlock(ctx, kit, {
        x: M_L, y: yy - LINE * 1.6, width: contentW, title: tI('pdf_acceptance_title'),
        titleFont: monoBold, titleSize: SIZE,
        font: mono, size: SIZE - 1, color: SOFT, captionSize: SIZE_SMALL, lineHeight: LINE, signSpace: LINE * 2,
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
