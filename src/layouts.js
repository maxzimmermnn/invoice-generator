import { renderInvoiceDIN5008 } from './layouts/din5008.js';
import { renderInvoiceModern } from './layouts/modern.js';
import { renderInvoiceTypewriter } from './layouts/typewriter.js';

export const DEFAULT_LAYOUT = 'modern';
export const LAYOUTS = {
  modern:     { label: 'Modern',            render: renderInvoiceModern },
  din5008:    { label: 'DIN 5008 (German)', render: renderInvoiceDIN5008 },
  typewriter: { label: 'Typewriter',        render: renderInvoiceTypewriter },
};
