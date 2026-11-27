import { computeTotals } from './money';
import { CLINIC } from './money';
import type { InvoiceInput } from './types';

/** One validator for the form and the store, so what the screen warns about is exactly what the "server" enforces. */
export function validateInvoice(input: InvoiceInput, opts: { forIssue: boolean; actorIsOwner: boolean }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!input.patientId) e.patient = 'Select a patient.';
  if (opts.forIssue && input.items.length < 1) e.items = 'Add at least one line item to issue the invoice.';
  input.items.forEach((i, n) => {
    const d = i.description.trim();
    if (d.length < 2 || d.length > 200) e[`items.${n}.description`] = 'Description must be 2-200 characters.';
    if (!Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 999) e[`items.${n}.quantity`] = 'Quantity must be a whole number from 1 to 999.';
    if (!Number.isInteger(i.unitPrice) || i.unitPrice < 0) e[`items.${n}.unitPrice`] = 'Price cannot be negative.';
    if (!Number.isInteger(i.lineDiscount) || i.lineDiscount < 0 || i.lineDiscount > i.quantity * i.unitPrice) e[`items.${n}.lineDiscount`] = 'Line discount cannot exceed the line amount.';
  });
  const d = input.discount;
  if (d) {
    const sub = computeTotals(input.items, null, 0).subtotal;
    if (d.reason.trim().length < 5) e['discount.reason'] = 'A discount needs a reason of at least 5 characters.';
    if (!(d.value > 0)) e['discount.value'] = 'Enter a discount greater than zero.';
    else if (d.type === 'percent' && d.value > 10000) e['discount.value'] = 'A percentage cannot exceed 100%.';
    else if (d.type === 'fixed' && d.value > sub) e['discount.value'] = 'A discount may not exceed the subtotal.';
    else if (d.type === 'percent' && d.value > CLINIC.maxDiscountBp && !opts.actorIsOwner) e['discount.value'] = `Discounts above ${CLINIC.maxDiscountBp / 100}% need an owner.`;
  }
  if ((input.notes ?? '').length > 500) e.notes = 'Notes can be at most 500 characters.';
  return e;
}
