import { create } from 'zustand';
import { useAppointmentsStore } from '@/features/appointments/appointments.store';
import { useBillingStore } from '@/features/billing/billing.store';
import { SERVICES, syncServices, type Service } from '@/features/billing/services';
import { allDepartments, bookableDoctors, syncDepartments, type Department } from '@/features/doctors/mock';
import { hasPermission } from '@/lib/permissions';
import { validateDepartmentName, validateService, type ServiceInput } from './validation';

/**
 * Departments and the service catalogue ("server"). Both are LIVE lists read by pickers, filters and the invoice form.
 * Rows are deactivated rather than deleted whenever history points at them (blueprint 31.2).
 */
export type CatalogResult<T = null> = { ok: true; data: T } | { ok: false; code: 'VALIDATION' | 'FORBIDDEN' | 'IN_USE' | 'NOT_FOUND'; error: string; fields?: Record<string, string> };
export interface Actor { permissions: string[] }
const fail = (code: 'VALIDATION' | 'FORBIDDEN' | 'IN_USE' | 'NOT_FOUND', error: string, fields?: Record<string, string>): CatalogResult<never> => ({ ok: false, code, error, fields });
const ok = <T,>(data: T): CatalogResult<T> => ({ ok: true, data });
const deny = (a: Actor, p: string) => (hasPermission(a.permissions, p) ? null : fail('FORBIDDEN', `You need the ${p} permission to change this.`));

export const departmentRefs = (id: string) => ({
  activeDoctors: bookableDoctors.filter((d) => d.isActive && d.departmentIds.includes(id)).length,
  doctors: bookableDoctors.filter((d) => d.departmentIds.includes(id)).length,
  services: SERVICES.filter((s) => s.departmentId === id).length,
  appointments: useAppointmentsStore.getState().appointments.filter((a) => a.departmentId === id).length,
});
export const serviceInvoiceLines = (id: string) => useBillingStore.getState().invoices.reduce((n, i) => n + i.items.filter((x) => x.serviceId === id).length, 0);

interface State {
  departments: Department[]; services: Service[];
  createDepartment: (name: string, a: Actor) => CatalogResult<Department>;
  renameDepartment: (id: string, name: string, a: Actor) => CatalogResult<Department>;
  setDepartmentActive: (id: string, active: boolean, a: Actor) => CatalogResult<Department>;
  moveDepartment: (id: string, dir: -1 | 1, a: Actor) => CatalogResult;
  removeDepartment: (id: string, a: Actor) => CatalogResult;
  createService: (i: ServiceInput, a: Actor) => CatalogResult<Service>;
  updateService: (id: string, i: ServiceInput, a: Actor) => CatalogResult<Service>;
  setServiceActive: (id: string, active: boolean, a: Actor) => CatalogResult<Service>;
  removeService: (id: string, a: Actor) => CatalogResult;
}

const sorted = (l: Department[]) => [...l].sort((a, b) => a.order - b.order);
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'x';

export const useCatalogStore = create<State>((set, get) => {
  const putDeps = (next: Department[]) => { syncDepartments(next); set({ departments: next }); };
  const putSvcs = (next: Service[]) => { syncServices(next); set({ services: next }); };
  return {
    departments: allDepartments.slice(), services: SERVICES.slice(),

    createDepartment: (name, a) => {
      const f = deny(a, 'settings:clinic'); if (f) return f;
      const m = validateDepartmentName(name, get().departments); if (m) return fail('VALIDATION', m, { name: m });
      const id = `dep-${slug(name)}-${get().departments.length + 1}`;
      const d: Department = { id, name: name.trim(), active: true, order: get().departments.reduce((n, x) => Math.max(n, x.order), -1) + 1, createdAt: Date.now() };
      putDeps([...get().departments, d]);
      return ok(d);
    },
    renameDepartment: (id, name, a) => {
      const f = deny(a, 'settings:clinic'); if (f) return f;
      const cur = get().departments.find((d) => d.id === id); if (!cur) return fail('NOT_FOUND', 'Department not found.');
      const m = validateDepartmentName(name, get().departments, id); if (m) return fail('VALIDATION', m, { name: m });
      const next = { ...cur, name: name.trim() }; // the id is what records point at, so renaming is safe everywhere
      putDeps(get().departments.map((d) => (d.id === id ? next : d)));
      return ok(next);
    },
    setDepartmentActive: (id, active, a) => {
      const f = deny(a, 'settings:clinic'); if (f) return f;
      const cur = get().departments.find((d) => d.id === id); if (!cur) return fail('NOT_FOUND', 'Department not found.');
      const refs = departmentRefs(id);
      if (!active && refs.activeDoctors > 0) return fail('IN_USE', `${refs.activeDoctors} active doctor${refs.activeDoctors === 1 ? ' belongs' : 's belong'} to ${cur.name}. Move or deactivate them first.`);
      const next = { ...cur, active };
      putDeps(get().departments.map((d) => (d.id === id ? next : d)));
      return ok(next);
    },
    moveDepartment: (id, dir, a) => {
      const f = deny(a, 'settings:clinic'); if (f) return f;
      const list = sorted(get().departments); const i = list.findIndex((d) => d.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return ok(null);
      [list[i], list[j]] = [list[j], list[i]];
      putDeps(list.map((d, k) => ({ ...d, order: k })));
      return ok(null);
    },
    removeDepartment: (id, a) => {
      const f = deny(a, 'settings:clinic'); if (f) return f;
      const cur = get().departments.find((d) => d.id === id); if (!cur) return fail('NOT_FOUND', 'Department not found.');
      const r = departmentRefs(id);
      if (r.doctors + r.services + r.appointments > 0) return fail('IN_USE', `${cur.name} is used by ${[r.doctors && `${r.doctors} doctor${r.doctors === 1 ? '' : 's'}`, r.services && `${r.services} service${r.services === 1 ? '' : 's'}`, r.appointments && `${r.appointments} appointment${r.appointments === 1 ? '' : 's'}`].filter(Boolean).join(', ')}. Deactivate it instead: history keeps its name.`);
      putDeps(get().departments.filter((d) => d.id !== id));
      return ok(null);
    },

    createService: (i, a) => {
      const f = deny(a, 'settings:services'); if (f) return f;
      const errs = validateService(i, get().services, get().departments.map((d) => d.id));
      if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
      let id = `svc-${slug(i.name)}`; while (get().services.some((s) => s.id === id)) id += '-x';
      const s: Service = { id, name: i.name.trim(), category: i.category.trim(), price: i.price as number, taxable: i.taxable, departmentId: i.departmentId, active: true };
      putSvcs([...get().services, s]);
      return ok(s);
    },
    updateService: (id, i, a) => {
      const f = deny(a, 'settings:services'); if (f) return f;
      const cur = get().services.find((s) => s.id === id); if (!cur) return fail('NOT_FOUND', 'Service not found.');
      const errs = validateService(i, get().services, get().departments.map((d) => d.id), id);
      if (Object.keys(errs).length) return fail('VALIDATION', Object.values(errs)[0], errs);
      // prospective only: existing invoice lines keep the name and price they were created with
      const next: Service = { ...cur, name: i.name.trim(), category: i.category.trim(), price: i.price as number, taxable: i.taxable, departmentId: i.departmentId };
      putSvcs(get().services.map((s) => (s.id === id ? next : s)));
      return ok(next);
    },
    setServiceActive: (id, active, a) => {
      const f = deny(a, 'settings:services'); if (f) return f;
      const cur = get().services.find((s) => s.id === id); if (!cur) return fail('NOT_FOUND', 'Service not found.');
      const next = { ...cur, active };
      putSvcs(get().services.map((s) => (s.id === id ? next : s)));
      return ok(next);
    },
    removeService: (id, a) => {
      const f = deny(a, 'settings:services'); if (f) return f;
      const cur = get().services.find((s) => s.id === id); if (!cur) return fail('NOT_FOUND', 'Service not found.');
      const lines = serviceInvoiceLines(id);
      if (lines > 0) return fail('IN_USE', `${cur.name} appears on ${lines} invoice line${lines === 1 ? '' : 's'}. Deactivate it instead: it stops appearing for new invoices and history is untouched.`);
      putSvcs(get().services.filter((s) => s.id !== id));
      return ok(null);
    },
  };
});
