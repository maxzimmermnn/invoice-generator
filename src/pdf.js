import { AFRelationship, decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFRawStream, PDFRef, PDFString, rgb } from 'pdf-lib';
import { countryName } from './countries.js';
import { loadInvoiceFonts } from './font-loader.js';
import { currencySymbol, pdfText, xmlEsc } from './helpers.js';
import { tInvoice, tInvoiceIn } from './i18n.js';
import { collectEstimate } from './estimate-editor.js';
import { collectInvoice } from './invoice.js';
import { DEFAULT_LAYOUT, LAYOUTS } from './layouts.js';
import { computeTotals } from './totals.js';
import { fmtPDF, round2 } from './utils.js';

export async function generateInvoicePDF(invoice = collectInvoice()) {
  const pdfDoc = await PDFDocument.create();
  const ctx = await buildInvoiceContext(pdfDoc, invoice);
  const renderer = (LAYOUTS[invoice.layout] || LAYOUTS[DEFAULT_LAYOUT]).render;
  await renderer(pdfDoc, ctx);
  return pdfDoc;
}

export async function generatePreviewPDFBytes() {
  const pdfDoc = await generateInvoicePDF();
  return pdfDoc.save({ useObjectStreams: false });
}

export async function generateEstimatePDF(estimate = collectEstimate()) {
  const pdfDoc = await PDFDocument.create();
  const ctx = await buildEstimateContext(pdfDoc, estimate);
  const renderer = (LAYOUTS[estimate.layout] || LAYOUTS[DEFAULT_LAYOUT]).render;
  await renderer(pdfDoc, ctx);
  finalizeEstimatePDF(pdfDoc, estimate);
  return pdfDoc;
}

export async function generateEstimatePreviewPDFBytes(estimate = collectEstimate()) {
  const pdfDoc = await generateEstimatePDF(estimate);
  return pdfDoc.save({ useObjectStreams: false });
}

export function finalizeEstimatePDF(pdfDoc, estimate) {
  const tInvoice = (key, vars) => tInvoiceIn(estimate.invoiceLang, key, vars);
  const producer = tInvoice('pdf_doc_producer');
  pdfDoc.setTitle([tInvoice('pdf_doc_title_estimate'), estimate.number].filter(Boolean).join(' '));
  pdfDoc.setAuthor(estimate.seller?.name || '');
  pdfDoc.setSubject(tInvoice('pdf_doc_subject_estimate'));
  pdfDoc.setProducer(producer);
  pdfDoc.setCreator(producer);
  setPDFTrailerID(pdfDoc);
}

function pdfFormatters(currency) {
  const currencySym = currencySymbol(currency) || currency;
  const fmtDate = (iso) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}.${m}.${y}`;
  };
  const fmtMoney = (n) => `${fmtPDF(n)} ${currencySym}`;
  return { currencySym, fmtDate, fmtMoney };
}

const trimmed = (v) => String(v ?? '').trim();

async function buildInvoiceContext(pdfDoc, invoice) {
  const fonts = await loadInvoiceFonts(pdfDoc, invoice.font);

  const { seller, buyer, mode, number, date, deliveryEnd, due, currency, project, category, texts, totals } = invoice;
  const delivery = invoice.delivery || date;
  const intro = texts.intro.trim();
  const paymentNoteTpl = texts.payment_note.trim();
  const greeting = texts.greeting.trim();
  const signature = texts.signature.trim() || seller.name || '';
  const footnote = texts.footnote.trim();
  const { currencySym, fmtDate, fmtMoney } = pdfFormatters(currency);
  const paymentNote = paymentNoteTpl.replace(/\{due\}/gi, due ? fmtDate(due) : '').replace(/  +/g, ' ');

  return {
    pdfDoc, fonts,
    seller, buyer,
    mode, number, date, delivery, deliveryEnd, due, currency, currencySym,
    project, category, intro, paymentNote, greeting, signature, footnote,
    items: invoice.items,
    totals,
    fmtDate, fmtMoney,
    countryName,
    tInvoice,
    docType: 'invoice',
    docLabel: tInvoice('pdf_invoice_label'),
    partyLabel: tInvoice('pdf_billed_to'),
    estimateRef: invoice.estimateRef?.number ? invoice.estimateRef : null,
    usageRights: trimmed(invoice.usageRights),
    terms: trimmed(invoice.terms),
    validUntil: '', paymentDays: null,
    optionalItems: [], optionsNet: 0, deposit: null,
    closing: '', acceptanceBlock: false,
  };
}

function lineNet(it) {
  return round2((Number(it.qty) || 0) * (Number(it.price) || 0));
}

function estimateDeposit(deposit, totals) {
  if (!deposit || (deposit.type !== 'percent' && deposit.type !== 'amount')) return null;
  const value = Number(deposit.value) || 0;
  const amount = Number.isFinite(deposit.amount)
    ? deposit.amount
    : round2(deposit.type === 'percent' ? totals.grand * value / 100 : value);
  return amount > 0 ? { type: deposit.type, value, amount } : null;
}

async function buildEstimateContext(pdfDoc, estimate) {
  const tInvoice = (key, vars) => tInvoiceIn(estimate.invoiceLang, key, vars);
  const fonts = await loadInvoiceFonts(pdfDoc, estimate.font);

  const { seller, buyer, mode, number, date, currency } = estimate;
  const allItems = estimate.items || [];
  const items = estimate.regularItems || allItems.filter(it => !it.optional);
  const optionalItems = estimate.optionalItems || allItems.filter(it => it.optional);
  const totals = estimate.totals || computeTotals(items, mode);
  const optionsNet = Number.isFinite(estimate.optionsNet)
    ? estimate.optionsNet
    : optionalItems.reduce((sum, it) => round2(sum + lineNet(it)), 0);
  const texts = estimate.texts || {};
  const paymentDays = Number(estimate.paymentDays) > 0 ? Number(estimate.paymentDays) : null;
  const { currencySym, fmtDate, fmtMoney } = pdfFormatters(currency);

  return {
    pdfDoc, fonts,
    seller, buyer,
    mode, number, date,
    delivery: estimate.delivery || '',
    deliveryEnd: estimate.deliveryEnd || '',
    due: '', currency, currencySym,
    project: trimmed(estimate.project), category: trimmed(estimate.category),
    intro: trimmed(texts.intro),
    paymentNote: paymentDays === null ? '' : tInvoice('pdf_payment_terms_estimate', { days: paymentDays }),
    greeting: trimmed(texts.greeting),
    signature: trimmed(texts.signature) || seller.name || '',
    footnote: '',
    items,
    totals,
    fmtDate, fmtMoney,
    countryName,
    tInvoice,
    docType: 'estimate',
    docLabel: tInvoice('pdf_estimate_label'),
    partyLabel: tInvoice('pdf_estimate_to'),
    validUntil: estimate.validUntil || '',
    paymentDays,
    optionalItems, optionsNet,
    deposit: estimateDeposit(estimate.deposit, totals),
    usageRights: trimmed(texts.usageRights),
    closing: trimmed(texts.closing),
    acceptanceBlock: estimate.acceptanceBlock !== false,
    terms: estimate.attachTerms ? trimmed(estimate.terms) : '',
    estimateRef: null,
  };
}

export function makeDrawKit(pdfDoc, fonts, opts = {}) {
  const { mono, monoBold, synthBold } = fonts;
  const INK = rgb(0.08, 0.08, 0.08);
  const SOFT = rgb(0.25, 0.25, 0.25);
  const PAGE_W = opts.pageW || 595.28;
  const PAGE_H = opts.pageH || 841.89;

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let dryRun = false;

  const widthAt = (text, font, size) => font.widthOfTextAtSize(pdfText(text), size);

  function wrapText(text, font, size, maxWidth) {
    if (!text) return [];
    const paragraphs = pdfText(text).split('\n');
    const result = [];
    for (const para of paragraphs) {
      if (!para) { result.push(''); continue; }
      const words = para.split(' ');
      let current = '';
      for (const word of words) {
        const test = current ? current + ' ' + word : word;
        if (widthAt(test, font, size) <= maxWidth) { current = test; continue; }
        if (current) result.push(current);
        current = '';
        for (const ch of word) {
          if (current && widthAt(current + ch, font, size) > maxWidth) {
            result.push(current);
            current = ch;
          } else {
            current += ch;
          }
        }
      }
      if (current) result.push(current);
    }
    return result;
  }

  function drawText(text, x, y, font, size, color = INK) {
    if (dryRun || text === undefined || text === null || text === '') return;
    const clean = pdfText(text);
    page.drawText(clean, { x, y, font, size, color });
    if (synthBold && font === monoBold) {
      page.drawText(clean, { x: x + 0.35, y, font, size, color });
    }
  }
  function drawTextRight(text, xRight, y, font, size, color = INK) {
    if (text === undefined || text === null || text === '') return;
    const w = widthAt(text, font, size);
    drawText(text, xRight - w, y, font, size, color);
  }
  function drawTextCenter(text, y, font, size, color = INK) {
    if (!text) return;
    const w = widthAt(text, font, size);
    drawText(text, (PAGE_W - w) / 2, y, font, size, color);
  }
  function drawRule(y, thickness, x1, x2) {
    if (dryRun) return;
    page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness, color: INK });
  }

  function newPage() {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    return page;
  }

  function measure(draw) {
    dryRun = true;
    try { return draw(); } finally { dryRun = false; }
  }

  return { mono, monoBold, INK, SOFT, PAGE_W, PAGE_H, get page() { return page; },
    widthAt, wrapText, drawText, drawTextRight, drawTextCenter, drawRule, newPage, measure };
}

const SRGB_ICC_PROFILE_B64 =
  'AAACTGxjbXMEQAAAbW50clJHQiBYWVogB+oABAAcABEAHwAkYWNzcEFQUEwAAAAAAAAAAAAAAAAA' +
  'AAAAAAAAAAAAAAAAAPbWAAEAAAAA0y1sY21zAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' +
  'AAAAAAAAAAAAAAAAAAAAAAALZGVzYwAAAQgAAAA2Y3BydAAAAUAAAABMd3RwdAAAAYwAAAAUY2hh' +
  'ZAAAAaAAAAAsclhZWgAAAcwAAAAUYlhZWgAAAeAAAAAUZ1hZWgAAAfQAAAAUclRSQwAAAggAAAAg' +
  'Z1RSQwAAAggAAAAgYlRSQwAAAggAAAAgY2hybQAAAigAAAAkbWx1YwAAAAAAAAABAAAADGVuVVMA' +
  'AAAaAAAAHABzAFIARwBCACAAYgB1AGkAbAB0AC0AaQBuAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAA' +
  'ADAAAAAcAE4AbwAgAGMAbwBwAHkAcgBpAGcAaAB0ACwAIAB1AHMAZQAgAGYAcgBlAGUAbAB5WFla' +
  'IAAAAAAAAPbWAAEAAAAA0y1zZjMyAAAAAAABDEIAAAXe///zJQAAB5MAAP2Q///7of///aIAAAPc' +
  'AADAblhZWiAAAAAAAABvoAAAOPUAAAOQWFlaIAAAAAAAACSfAAAPhAAAtsNYWVogAAAAAAAAYpcA' +
  'ALeHAAAY2XBhcmEAAAAAAAMAAAACZmYAAPKnAAANWQAAE9AAAApbY2hybQAAAAAAAwAAAACj1wAA' +
  'VHsAAEzNAACZmgAAJmYAAA9c';

function srgbIccBytes() {
  const bin = atob(SRGB_ICC_PROFILE_B64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function addPDFAOutputIntent(pdfDoc) {
  const existing = pdfDoc.catalog.lookupMaybe(PDFName.of('OutputIntents'), PDFArray);
  if (existing && existing.size() > 0) return;
  const iccBytes = srgbIccBytes();

  const iccStream = pdfDoc.context.flateStream(iccBytes, { N: 3 });
  const iccRef = pdfDoc.context.register(iccStream);

  const outputIntent = pdfDoc.context.obj({
    Type: 'OutputIntent',
    S: 'GTS_PDFA1',
    OutputConditionIdentifier: PDFString.of('sRGB IEC61966-2.1'),
    OutputCondition: PDFString.of(''),
    RegistryName: PDFString.of(''),
    Info: PDFString.of('sRGB IEC61966-2.1'),
    DestOutputProfile: iccRef,
  });
  const oiRef = pdfDoc.context.register(outputIntent);

  pdfDoc.catalog.set(PDFName.of('OutputIntents'), pdfDoc.context.obj([oiRef]));
}

export function setPDFTrailerID(pdfDoc) {
  const idBytes = new Uint8Array(16);
  crypto.getRandomValues(idBytes);
  const hex = Array.from(idBytes, b => b.toString(16).padStart(2, '0')).join('');
  const idObj = PDFHexString.of(hex);
  pdfDoc.context.trailerInfo.ID = pdfDoc.context.obj([idObj, idObj]);
}

const INVOICE_ATTACHMENT_NAMES = ['factur-x.xml', 'zugferd-invoice.xml'];

function isInvoiceAttachmentName(obj) {
  const name = obj instanceof PDFString || obj instanceof PDFHexString ? obj.decodeText() : '';
  return INVOICE_ATTACHMENT_NAMES.includes(name.trim().toLowerCase());
}

function deleteFileSpec(context, ref) {
  if (!(ref instanceof PDFRef)) return;
  const spec = context.lookupMaybe(ref, PDFDict);
  const ef = spec?.lookupMaybe(PDFName.of('EF'), PDFDict);
  for (const key of ['F', 'UF']) {
    const stream = ef?.get(PDFName.of(key));
    if (stream instanceof PDFRef) context.delete(stream);
  }
  context.delete(ref);
}

function removeInvoiceAttachments(pdfDoc) {
  const { catalog, context } = pdfDoc;
  const removed = new Set();
  const prune = (node, depth = 0) => {
    const names = node.lookupMaybe(PDFName.of('Names'), PDFArray);
    if (names) {
      for (let i = names.size() - 2; i >= 0; i -= 2) {
        if (!isInvoiceAttachmentName(names.lookup(i))) continue;
        const ref = names.get(i + 1);
        removed.add(String(ref));
        names.remove(i + 1);
        names.remove(i);
        deleteFileSpec(context, ref);
      }
    }
    const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
    if (kids && depth < 32) {
      for (let i = 0; i < kids.size(); i++) {
        const kid = kids.lookupMaybe(i, PDFDict);
        if (kid) prune(kid, depth + 1);
      }
    }
  };
  const embedded = catalog.lookupMaybe(PDFName.of('Names'), PDFDict)
    ?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
  if (embedded) prune(embedded);
  const af = catalog.lookupMaybe(PDFName.of('AF'), PDFArray);
  if (!af) return;
  for (let i = af.size() - 1; i >= 0; i--) {
    const ref = af.get(i);
    const spec = af.lookupMaybe(i, PDFDict);
    const named = spec && (isInvoiceAttachmentName(spec.lookup(PDFName.of('UF')))
      || isInvoiceAttachmentName(spec.lookup(PDFName.of('F'))));
    if (removed.has(String(ref)) || named) {
      af.remove(i);
      if (!removed.has(String(ref))) deleteFileSpec(context, ref);
    }
  }
}

export function pdfaPartOf(pdfDoc) {
  try {
    const stream = pdfDoc.catalog.lookup(PDFName.of('Metadata'));
    if (!(stream instanceof PDFRawStream)) return 0;
    const bytes = stream.dict.has(PDFName.of('Filter')) ? decodePDFRawStream(stream).decode() : stream.contents;
    const xmp = new TextDecoder().decode(bytes);
    const m = xmp.match(/pdfaid:part\s*=\s*["'](\d)["']/) || xmp.match(/<pdfaid:part>\s*(\d)\s*<\/pdfaid:part>/);
    return m ? Number(m[1]) : 0;
  } catch (_) {
    return 0;
  }
}

export async function embedFacturXIntoPDF(pdfDoc, xml, invoice, { stampPdfa = true } = {}) {
  removeInvoiceAttachments(pdfDoc);
  const xmlBytes = new TextEncoder().encode(xml);
  await pdfDoc.attach(xmlBytes, 'factur-x.xml', {
    mimeType: 'application/xml',
    description: 'Factur-X / ZUGFeRD Invoice (EN 16931)',
    creationDate: new Date(),
    modificationDate: new Date(),
    afRelationship: AFRelationship.Alternative,
  });

  const docTitleWord = tInvoice('pdf_doc_title');
  const number = invoice.number || docTitleWord;
  const sellerName = invoice.seller.name;
  const producer = tInvoice('pdf_doc_producer');
  pdfDoc.setTitle(`${docTitleWord} ${number}`);
  pdfDoc.setAuthor(sellerName);
  pdfDoc.setSubject(tInvoice('pdf_doc_subject'));
  pdfDoc.setKeywords(['factur-x', 'zugferd', 'einvoice', 'en16931', 'rechnung']);
  pdfDoc.setProducer(producer);
  pdfDoc.setCreator(producer);

  addPDFAOutputIntent(pdfDoc);

  try {
    injectFacturXMP(pdfDoc, 'EN 16931', {
      title: `${docTitleWord} ${number}`,
      creator: sellerName,
      producer,
      pdfa: stampPdfa,
    });
  } catch (e) { console.warn('XMP injection skipped:', e); }
}

function injectFacturXMP(pdfDoc, conformance, meta = {}) {
  const isoDate = (d) => {
    const pad = (n) => String(n).padStart(2, '0');
    const tzMin = -d.getTimezoneOffset();
    const sign = tzMin >= 0 ? '+' : '-';
    const abs = Math.abs(tzMin);
    const tz = `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
      `T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${tz}`;
  };
  const now = meta.modifyDate || new Date();
  const created = meta.createDate || now;
  const title = xmlEsc(meta.title || '');
  const creator = xmlEsc(meta.creator || '');
  const producer = xmlEsc(meta.producer || 'Factur-X Browser Tool');
  const xmp = `<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Factur-X Browser Tool">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
      xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/"
      xmlns:dc="http://purl.org/dc/elements/1.1/"
      xmlns:pdf="http://ns.adobe.com/pdf/1.3/"
      xmlns:xmp="http://ns.adobe.com/xap/1.0/"
      xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/"
      xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#"
      xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#"
      xmlns:fx="urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#">
${meta.pdfa === false ? '' : `      <pdfaid:part>3</pdfaid:part>
      <pdfaid:conformance>B</pdfaid:conformance>
`}      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${title}</rdf:li></rdf:Alt></dc:title>
      <dc:creator><rdf:Seq><rdf:li>${creator}</rdf:li></rdf:Seq></dc:creator>
      <xmp:CreateDate>${isoDate(created)}</xmp:CreateDate>
      <xmp:ModifyDate>${isoDate(now)}</xmp:ModifyDate>
      <pdf:Producer>${producer}</pdf:Producer>
      <fx:DocumentType>INVOICE</fx:DocumentType>
      <fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>
      <fx:Version>1.0</fx:Version>
      <fx:ConformanceLevel>${conformance}</fx:ConformanceLevel>
      <pdfaExtension:schemas>
        <rdf:Bag>
          <rdf:li rdf:parseType="Resource">
            <pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
            <pdfaSchema:namespaceURI>urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#</pdfaSchema:namespaceURI>
            <pdfaSchema:prefix>fx</pdfaSchema:prefix>
            <pdfaSchema:property>
              <rdf:Seq>
                <rdf:li rdf:parseType="Resource">
                  <pdfaProperty:name>DocumentFileName</pdfaProperty:name>
                  <pdfaProperty:valueType>Text</pdfaProperty:valueType>
                  <pdfaProperty:category>external</pdfaProperty:category>
                  <pdfaProperty:description>name of the embedded XML invoice file</pdfaProperty:description>
                </rdf:li>
                <rdf:li rdf:parseType="Resource">
                  <pdfaProperty:name>DocumentType</pdfaProperty:name>
                  <pdfaProperty:valueType>Text</pdfaProperty:valueType>
                  <pdfaProperty:category>external</pdfaProperty:category>
                  <pdfaProperty:description>INVOICE</pdfaProperty:description>
                </rdf:li>
                <rdf:li rdf:parseType="Resource">
                  <pdfaProperty:name>Version</pdfaProperty:name>
                  <pdfaProperty:valueType>Text</pdfaProperty:valueType>
                  <pdfaProperty:category>external</pdfaProperty:category>
                  <pdfaProperty:description>factur-x version</pdfaProperty:description>
                </rdf:li>
                <rdf:li rdf:parseType="Resource">
                  <pdfaProperty:name>ConformanceLevel</pdfaProperty:name>
                  <pdfaProperty:valueType>Text</pdfaProperty:valueType>
                  <pdfaProperty:category>external</pdfaProperty:category>
                  <pdfaProperty:description>Factur-X conformance level</pdfaProperty:description>
                </rdf:li>
              </rdf:Seq>
            </pdfaSchema:property>
          </rdf:li>
        </rdf:Bag>
      </pdfaExtension:schemas>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;

  const { context, catalog } = pdfDoc;
  const metadataStream = context.flateStream(new TextEncoder().encode(xmp), {
    Type: 'Metadata',
    Subtype: 'XML',
  });
  const metadataRef = context.register(metadataStream);
  catalog.set(PDFName.of('Metadata'), metadataRef);
}
