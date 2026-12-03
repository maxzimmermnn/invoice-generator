export function collectEstimate() {
  return null;
}

export function isEstimateOpen() {
  return false;
}

export function openEstimateId() {
  return null;
}

export async function newEstimate({ from } = {}) {}

export async function openEstimate(id, { from, tab } = {}) {}

export function flushEstimateSave() {}

export async function startInvoiceFromEstimate(id, { from } = {}) {}

export function closeConvertSheet() {}

export function setupEstimateEditor() {}
