export function currentView() {
  return 'editor';
}

export function currentDocType() {
  return 'invoice';
}

export async function showHome({ from } = {}) {}

export async function showEditor(docType, { from, tab } = {}) {}

export function onViewChange(fn) {}

export function updateBreadcrumb() {}

export function setupViews() {}
