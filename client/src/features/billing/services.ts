export interface Service { id: string; name: string; category: string; price: number; taxable: boolean; departmentId: string | null; active: boolean }

/** Sample service catalogue. Settings → Service catalogue replaces this with the clinic's own list. */
export const SERVICES: Service[] = [
  { id: 'svc-gp', name: 'Consultation: General Physician', category: 'Consultation', price: 150000, taxable: false, departmentId: 'dep-gm', active: true },
  { id: 'svc-derm', name: 'Consultation: Dermatology', category: 'Consultation', price: 200000, taxable: false, departmentId: 'dep-derm', active: true },
  { id: 'svc-ped', name: 'Consultation: Pediatrics', category: 'Consultation', price: 150000, taxable: false, departmentId: 'dep-ped', active: true },
  { id: 'svc-ent', name: 'Consultation: ENT', category: 'Consultation', price: 180000, taxable: false, departmentId: 'dep-ent', active: true },
  { id: 'svc-fu', name: 'Follow-up consultation', category: 'Consultation', price: 80000, taxable: false, departmentId: null, active: true },
  { id: 'svc-ecg', name: 'ECG', category: 'Diagnostics', price: 100000, taxable: true, departmentId: null, active: true },
  { id: 'svc-xray', name: 'X-ray (single view)', category: 'Diagnostics', price: 120000, taxable: true, departmentId: null, active: true },
  { id: 'svc-us', name: 'Ultrasound abdomen', category: 'Diagnostics', price: 300000, taxable: true, departmentId: null, active: true },
  { id: 'svc-cbc', name: 'CBC', category: 'Laboratory', price: 80000, taxable: true, departmentId: null, active: true },
  { id: 'svc-urine', name: 'Urine routine exam', category: 'Laboratory', price: 40000, taxable: true, departmentId: null, active: true },
  { id: 'svc-bs', name: 'Blood sugar (random)', category: 'Laboratory', price: 30000, taxable: true, departmentId: null, active: true },
  { id: 'svc-dress', name: 'Dressing', category: 'Procedures', price: 50000, taxable: true, departmentId: null, active: true },
  { id: 'svc-inj', name: 'Injection administration', category: 'Procedures', price: 30000, taxable: true, departmentId: null, active: true },
  { id: 'svc-neb', name: 'Nebulisation', category: 'Procedures', price: 60000, taxable: true, departmentId: null, active: true },
];
export const doctorFeeServiceId: Record<string, string> = { d1: 'svc-gp', d2: 'svc-derm', d3: 'svc-ped', d4: 'svc-ent' };
export const getService = (id: string) => SERVICES.find((s) => s.id === id);
/** Replace the live catalogue in place; invoices keep their own snapshot of name and price. */
export function syncServices(next: Service[]) { SERVICES.splice(0, SERVICES.length, ...next); }
export const searchServices = (q: string, limit = 8) => {
  const t = q.trim().toLowerCase();
  return t.length < 2 ? [] : SERVICES.filter((s) => s.active && (s.name.toLowerCase().includes(t) || s.category.toLowerCase().includes(t))).slice(0, limit);
};
