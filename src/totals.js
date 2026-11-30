import { round2 } from './utils.js';

export function computeTotals(items, mode) {
  const groups = {};
  let net = 0;
  for (const it of items) {
    const qty = Number(it.qty) || 0;
    const price = Number(it.price) || 0;
    const rate = mode === 'S' ? (Number(it.vat) || 0) : 0;
    const lineNet = round2(qty * price);
    const key = rate.toFixed(2);
    if (!groups[key]) groups[key] = { rate, basis: 0, amount: 0 };
    groups[key].basis = round2(groups[key].basis + lineNet);
    net = round2(net + lineNet);
  }
  let tax = 0;
  for (const g of Object.values(groups)) {
    g.amount = round2(g.basis * g.rate / 100);
    tax = round2(tax + g.amount);
  }
  return { net, tax, grand: round2(net + tax), groups };
}
