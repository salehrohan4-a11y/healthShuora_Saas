export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'void' | 'refunded';
export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'online' | 'cheque' | 'adjustment';

export interface InvoiceItem { id: string; serviceId?: string; description: string; quantity: number; unitPrice: number; lineDiscount: number; taxable: boolean; lineTotal: number }
export interface InvoiceDiscount { type: 'fixed' | 'percent'; value: number; reason: string; grantedBy: string; grantedAt: number; amount: number } // percent value in basis points
export interface ActivityEntry { at: number; by: string; text: string }

/** All money is an integer in minor units (150000 = Rs 1,500.00). Rates are basis points (500 = 5%). */
export interface Invoice {
  id: string; number?: string; // assigned at issue, so a discarded draft never leaves a gap
  patientId: string; doctorId?: string; consultationId?: string; appointmentId?: string;
  items: InvoiceItem[]; subtotal: number; discount: InvoiceDiscount | null; taxRate: number; taxAmount: number;
  total: number; amountPaid: number; balance: number; currency: string; status: InvoiceStatus;
  issuedAt?: number; dueDate?: string; creditNoteFor?: string; creditedBy?: string; notes?: string;
  createdAt: number; updatedAt: number; activity: ActivityEntry[];
  /** Copied at issue time: what is printed must never change when the clinic later edits its settings (blueprint 31.2). */
  taxName?: string; clinicSnapshot?: { name: string; address: string; phone: string };
}

export interface Payment {
  id: string; receiptNumber: string; invoiceId: string; patientId: string; amount: number; currency: string; method: PaymentMethod;
  reference?: string; notes?: string; receivedBy: string; receivedAt: number; localDate: string; status: 'completed' | 'reversed';
  reversal?: { reason: string; by: string; at: number };
}

export interface Reconciliation {
  id: string; date: string; // yyyy-MM-dd, one per clinic day
  expected: number; counted: number; variance: number; reason?: string; paymentCount: number; by: string; at: number;
}

export interface LineInput { serviceId?: string; description: string; quantity: number; unitPrice: number; lineDiscount: number; taxable: boolean }
export interface InvoiceInput {
  patientId: string; doctorId?: string; consultationId?: string; appointmentId?: string; items: LineInput[];
  discount?: { type: 'fixed' | 'percent'; value: number; reason: string } | null; notes?: string; dueDate?: string;
}

export type BillErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'IMMUTABLE' | 'OVERPAYMENT' | 'INVALID_STATE' | 'FORBIDDEN' | 'REASON_REQUIRED';
export type BillResult<T = Invoice> = { ok: true; data: T } | { ok: false; code: BillErrorCode; error: string; fields?: Record<string, string> };
