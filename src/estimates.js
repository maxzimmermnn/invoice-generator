import { todayLocalISO } from './helpers.js';
import { state } from './state.js';

export const ESTIMATE_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'invoiced'];

export function sanitizeEstimate(raw) {
  return null;
}

export function sanitizeEstimates(list) {
  return Array.isArray(list) ? list.map(sanitizeEstimate).filter(Boolean) : [];
}

export async function loadEstimates() {
  state.estimates = [];
}

export function listEstimates() {
  return state.estimates;
}

export function getEstimate(id) {
  return state.estimates.find(e => e.id === id) || null;
}

export async function newEstimateDraft(defaults = {}) {
  return null;
}

export async function saveEstimate(estimate) {
  return estimate;
}

export async function deleteEstimate(id) {
  return null;
}

export async function restoreEstimate(estimate) {}

export async function duplicateEstimate(id) {
  return null;
}

export async function setEstimateStatus(id, status) {}

export async function markEstimateSent(id) {}

export async function noteInvoiceExported(invoice) {}

export function effectiveStatus(estimate, today = todayLocalISO()) {
  return estimate.status;
}

export function isExpiringSoon(estimate, today = todayLocalISO()) {
  return false;
}

export function filterEstimates(list, filter = 'open', today = todayLocalISO()) {
  return list;
}

export function estimateTotals(estimate) {
  return { totals: { net: 0, tax: 0, grand: 0, groups: {} }, regularItems: [], optionalItems: [], optionsNet: 0, depositAmount: 0 };
}

export function depositAmount(deposit, totals) {
  return 0;
}

export function estimateStats(list, today = todayLocalISO()) {
  return { openNetByCurrency: {}, accepted: 0, decided: 0, rate: null };
}

export async function getEstimateValidDays() {
  return state.estimateValidDays;
}

export async function setEstimateValidDays(n) {}

export function onEstimatesChange(fn) {}

export function setupEstimates() {}
