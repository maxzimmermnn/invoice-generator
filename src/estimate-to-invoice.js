import { todayLocalISO } from './helpers.js';

export function estimateToInvoiceDraft(estimate, { itemIds = null, number = '', today = todayLocalISO() } = {}) {
  if (!estimate) return null;
  const items = Array.isArray(estimate.items) ? estimate.items : [];
  const wanted = Array.isArray(itemIds) ? new Set(itemIds) : null;
  const selected = items.filter(it => (wanted ? wanted.has(it.id) : !it.optional));
  return {
    buyer: { ...(estimate.buyer || {}) },
    buyerId: estimate.buyerId || '',
    items: selected.map(it => ({
      id: crypto.randomUUID(),
      desc: it.desc,
      qty: it.qty,
      unit: it.unit,
      price: it.price,
      vat: it.vat,
    })),
    number,
    date: today,
    delivery: estimate.delivery || '',
    deliveryEnd: estimate.deliveryEnd || '',
    dueDays: estimate.paymentDays,
    currency: estimate.currency,
    mode: estimate.mode,
    project: estimate.project || '',
    category: estimate.category || '',
    note: '',
    usageRights: estimate.texts?.usageRights || '',
    estimateRef: { id: estimate.id, number: estimate.number, date: estimate.date },
    invoiceLang: estimate.invoiceLang || '',
    font: estimate.font,
    layout: estimate.layout,
  };
}
