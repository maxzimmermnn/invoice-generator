import { PDFDocument } from 'pdf-lib';
import { collectInvoiceProblems, exportPreflight } from './checklist.js';
import { downloadBlob } from './desktop.js';
import { resolveFilenamePattern, sanitizeFilename } from './filename.js';
import { $ } from './helpers.js';
import { recordHistoryEntry } from './history.js';
import { t } from './i18n.js';
import { collectInvoice } from './invoice.js';
import { closeModal, openModal } from './modals.js';
import { recordInvoiceNumber } from './numbering.js';
import { embedFacturXIntoPDF, generateInvoicePDF, pdfaPartOf, setPDFTrailerID } from './pdf.js';
import { state } from './state.js';
import { toast } from './toast.js';
import { buildXML } from './xml.js';

const drop = $('drop');
const fileInput = $('file');

async function setFile(f) {
  if (!f.name.toLowerCase().endsWith('.pdf') && f.type !== 'application/pdf') {
    toast(t('msg_pdf_select_first'), 'err'); return;
  }
  state.pdfFile = f;
  drop.classList.add('has-file');
  $('fname').textContent = f.name;
  $('embedPdfaWarning').hidden = true;
  let part = 0;
  try {
    part = pdfaPartOf(await PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false }));
  } catch (_) { }
  if (state.pdfFile !== f) return;
  $('embedPdfaWarning').hidden = part === 2 || part === 3;
}

function openEmbedModal() {
  const modal = $('embedModal');
  if (!modal) return;
  openModal(modal);
  state.pdfFile = null;
  $('embedPdfaWarning').hidden = true;
  $('fname').textContent = '';
  drop.classList.remove('has-file');
  fileInput.value = '';
}
export function closeEmbedModal() {
  const modal = $('embedModal');
  if (!modal) return;
  closeModal(modal);
}

async function runEmbedXML() {
  if (!state.pdfFile) {
    toast(t('msg_pdf_select_first'), 'err');
    return;
  }
  const btn = $('btnEmbedRun');
  try {
    btn.disabled = true;
    btn.textContent = t('btn_embed_progress');

    const invoice = collectInvoice();
    if (collectInvoiceProblems(invoice).some(p => p.blocking)) {
      closeEmbedModal();
      exportPreflight($('btnEmbed'), invoice);
      return;
    }
    const xml = buildXML(invoice);
    const pdfBytes = await state.pdfFile.arrayBuffer();
    const pdfDoc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
    const pdfa = [2, 3].includes(pdfaPartOf(pdfDoc));
    await embedFacturXIntoPDF(pdfDoc, xml, invoice, { stampPdfa: pdfa });
    setPDFTrailerID(pdfDoc);

    const outName = resolveFilenamePattern($('r_filename').value, invoice) + '.pdf';
    const finalBytes = await pdfDoc.save({ useObjectStreams: false });
    const blob = new Blob([finalBytes], { type: 'application/pdf' });
    if (!(await downloadBlob(blob, outName))) return;

    await recordInvoiceNumber(invoice.number);
    await recordHistoryEntry(invoice);
    closeEmbedModal();
    toast(pdfa ? t('msg_embed_done') : `${t('msg_embed_done')}\n${t('embed_not_pdfa')}`, 'ok');
  } catch (e) {
    console.error(e);
    toast(t('msg_embed_failed') + ' ' + e.message, 'err');
  } finally {
    btn.disabled = false;
    btn.textContent = t('btn_embed_run');
  }
}

export async function exportEstimatePDF(estimate, trigger) {}

export function setupExport() {
  drop.addEventListener('click', () => fileInput.click());
  drop.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    fileInput.click();
  });
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('dragover'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
  drop.addEventListener('drop', e => {
    e.preventDefault();
    drop.classList.remove('dragover');
    if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener('change', e => { if (e.target.files[0]) setFile(e.target.files[0]); });
  $('btnXML').addEventListener('click', async () => {
    const invoice = collectInvoice();
    if (!exportPreflight($('btnXML'), invoice)) return;
    try {
      const xml = buildXML(invoice);
      const number = sanitizeFilename(invoice.number) || 'rechnung';
      if (!(await downloadBlob(new Blob([xml], { type: 'application/xml' }), `${number}.xml`))) return;
      await recordInvoiceNumber(invoice.number);
      toast(t('msg_xml_done'), 'ok');
    } catch (e) {
      toast(t('msg_error') + ' ' + e.message, 'err');
    }
  });
  $('btnPDF').addEventListener('click', async () => {
    const btn = $('btnPDF');
    const invoice = collectInvoice();
    if (!exportPreflight(btn, invoice)) return;

    try {
      btn.disabled = true;
      btn.textContent = t('btn_create_pdf_progress');

      const xml = buildXML(invoice);
      const outName = resolveFilenamePattern($('r_filename').value, invoice) + '.pdf';
      const pdfDoc = await generateInvoicePDF(invoice);

      await embedFacturXIntoPDF(pdfDoc, xml, invoice);

      setPDFTrailerID(pdfDoc);

      const outBytes = await pdfDoc.save({ useObjectStreams: false });
      const blob = new Blob([outBytes], { type: 'application/pdf' });
      if (!(await downloadBlob(blob, outName))) return;
      await recordInvoiceNumber(invoice.number);
      await recordHistoryEntry(invoice);
      toast(`${t('msg_pdf_done')} ${outName}\n${t('msg_pdf_done_2')}`, 'ok');
    } catch (e) {
      console.error(e);
      toast(t('msg_error') + ' ' + e.message, 'err');
    } finally {
      btn.disabled = false;
      btn.textContent = t('btn_create_pdf');
    }
  });
  $('btnEmbed').addEventListener('click', () => {
    if (exportPreflight($('btnEmbed'), collectInvoice())) openEmbedModal();
  });
  $('embedClose').addEventListener('click', closeEmbedModal);
  $('btnEmbedRun').addEventListener('click', runEmbedXML);
  $('embedModal').addEventListener('click', (e) => {
    if (e.target === $('embedModal')) closeEmbedModal();
  });
}
