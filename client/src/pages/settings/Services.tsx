import { useMemo, useState } from 'react';
import { Eye, ListChecks, Pencil, Plus, RotateCcw, Search, Trash2, UserX, X } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useDebounce } from '@/hooks/useDebounce';
import { fmt, moneyToInput, parseMoney } from '@/features/billing/money';
import type { Service } from '@/features/billing/services';
import { getDepartment } from '@/features/doctors/mock';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import { serviceInvoiceLines, useCatalogStore } from '@/features/settings/catalog.store';
import { SettingsShell, useActor } from '@/features/settings/components/SettingsShell';
import { validateService, type ServiceInput } from '@/features/settings/validation';

const lbl = 'mb-1.5 block text-sm font-medium';
const er = (m?: string) => (m ? <p className="mt-1 text-xs text-red-500">{m}</p> : null);

function ServiceForm({ service, onClose, onSaved }: { service?: Service; onClose: () => void; onSaved: (s: Service, created: boolean) => void }) {
  const actor = useActor();
  const services = useCatalogStore((s) => s.services);
  const departments = useCatalogStore((s) => s.departments);
  const [name, setName] = useState(service?.name ?? '');
  const [category, setCategory] = useState(service?.category ?? '');
  const [dep, setDep] = useState(service?.departmentId ?? '');
  const [price, setPrice] = useState(service ? moneyToInput(service.price) : '');
  const [taxable, setTaxable] = useState(service?.taxable ?? false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const cats = [...new Set(services.map((s) => s.category))].sort();

  const submit = () => {
    const minor = price.trim() === '' ? null : parseMoney(price);
    const input: ServiceInput = { name, category, price: minor, taxable, departmentId: dep || null };
    const found = validateService(input, services, departments.map((d) => d.id), service?.id);
    if (price.trim() !== '' && minor === null) found.price = 'Enter a valid amount, e.g. 1500 or 1500.50';
    setErrors(found);
    if (Object.keys(found).length) return;
    const r = service ? useCatalogStore.getState().updateService(service.id, input, actor) : useCatalogStore.getState().createService(input, actor);
    if (!r.ok) return setErrors({ ...(r.fields ?? {}), form: r.error });
    onSaved(r.data, !service); onClose();
  };
  return (
    <div className="space-y-4">
      <div><label htmlFor="sv-name" className={lbl}>Service name</label><Input id="sv-name" autoFocus maxLength={120} value={name} aria-invalid={!!errors.name} onChange={(e) => { setName(e.target.value); setErrors({}); }} />{er(errors.name)}</div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="sv-cat" className={lbl}>Category</label><Input id="sv-cat" list="svc-cats" maxLength={60} value={category} aria-invalid={!!errors.category} onChange={(e) => { setCategory(e.target.value); setErrors({}); }} /><datalist id="svc-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>{er(errors.category)}</div>
        <div><label htmlFor="sv-dep" className={lbl}>Department (optional)</label>
          <Select id="sv-dep" className="w-full" value={dep} onChange={(e) => setDep(e.target.value)}><option value="">None</option>{departments.filter((d) => d.active || d.id === service?.departmentId).map((d) => <option key={d.id} value={d.id}>{d.name}{d.active ? '' : ' (inactive)'}</option>)}</Select>{er(errors.departmentId)}</div>
        <div><label htmlFor="sv-price" className={lbl}>Price</label><div className="flex items-center gap-2"><span className="text-sm text-ink-muted">Rs</span><Input id="sv-price" inputMode="decimal" className="text-right" value={price} aria-invalid={!!errors.price} onChange={(e) => { if (/^\d*\.?\d{0,2}$/.test(e.target.value)) { setPrice(e.target.value); setErrors({}); } }} /></div>{er(errors.price)}</div>
        <label className="flex cursor-pointer items-center gap-2 self-end rounded-lg border border-border px-3 py-2.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent-soft"><input type="checkbox" className="size-4 accent-[var(--accent)]" checked={taxable} onChange={(e) => setTaxable(e.target.checked)} />Taxable</label>
      </div>
      {service && <p className="text-xs text-ink-muted">A new price applies to invoices created from now on. Existing invoice lines keep the name and price they were created with.</p>}
      {errors.form && <p role="alert" className="text-sm text-red-500">{errors.form}</p>}
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit}>{service ? 'Save changes' : 'Add service'}</Button></div>
    </div>
  );
}

export function Component() {
  const actor = useActor();
  const mayEdit = useCan('settings:services');
  const services = useCatalogStore((s) => s.services);
  const departments = useCatalogStore((s) => s.departments);
  const store = useCatalogStore.getState;
  const { notice, show } = useNotice(6000);
  const [qInput, setQInput] = useState('');
  const q = useDebounce(qInput, 250).trim().toLowerCase();
  const [category, setCategory] = useState('');
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState<'active' | 'inactive' | ''>('active');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [viewing, setViewing] = useState<Service | null>(null);
  const [removing, setRemoving] = useState<Service | null>(null);

  const categories = useMemo(() => [...new Set(services.map((s) => s.category))].sort(), [services]);
  const rows = useMemo(() => services.filter((s) => (!status || (status === 'active') === s.active) && (!category || s.category === category) && (!dept || s.departmentId === dept) && (!q || s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q))), [services, status, category, dept, q]);
  const lines = (id: string) => serviceInvoiceLines(id);
  const toggle = (s: Service, active: boolean) => { const r = store().setServiceActive(s.id, active, actor); show(r.ok ? 'success' : 'error', r.ok ? `${s.name} ${active ? 'reactivated' : 'deactivated'}.` : r.error); };

  const columns: Column<Service>[] = [
    { key: 'name', header: 'Service', sortable: true, sortValue: (s) => s.name, cell: (s) => <div className="leading-tight"><div className="font-medium">{s.name}</div>{s.departmentId && <div className="text-xs text-ink-muted">{getDepartment(s.departmentId)?.name}</div>}</div> },
    { key: 'category', header: 'Category', sortable: true, sortValue: (s) => s.category, hideBelow: 'md', cell: (s) => <Badge tone="neutral">{s.category}</Badge> },
    { key: 'price', header: 'Price', align: 'right', sortable: true, sortValue: (s) => s.price, className: 'whitespace-nowrap font-medium', cell: (s) => fmt(s.price) },
    { key: 'tax', header: 'Tax', hideBelow: 'lg', cell: (s) => (s.taxable ? <Badge tone="info">Taxable</Badge> : <span className="text-ink-muted">Exempt</span>) },
    { key: 'used', header: 'On invoices', align: 'right', hideBelow: 'xl', cell: (s) => lines(s.id).toLocaleString() },
    { key: 'status', header: 'Status', sortable: true, sortValue: (s) => (s.active ? 0 : 1), cell: (s) => (s.active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>) },
  ];
  const actions: RowAction<Service>[] = [
    { key: 'view', label: 'View', icon: Eye, inline: true, onClick: setViewing },
    ...(mayEdit ? [
      { key: 'edit', label: 'Edit', icon: Pencil, inline: true, onClick: setEditing },
      { key: 'off', label: 'Deactivate', icon: UserX, inline: true, onClick: (s: Service) => toggle(s, false), hidden: (s: Service) => !s.active },
      { key: 'on', label: 'Reactivate', icon: RotateCcw, inline: true, onClick: (s: Service) => toggle(s, true), hidden: (s: Service) => s.active },
      { key: 'del', label: 'Delete', icon: Trash2, tone: 'danger' as const, inline: true, onClick: setRemoving, disabledReason: (s: Service) => (lines(s.id) > 0 ? `On ${lines(s.id)} invoice line(s). Deactivate it instead.` : undefined) },
    ] : []),
  ];
  const filtered = !!(q || category || dept || status !== 'active');

  return (
    <SettingsShell title="Services" description="The price list used when creating invoices. Prices apply from now on; issued invoices keep the price they were issued with." section="services"
      actions={mayEdit && <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add service</Button>}>
      <Notice notice={notice} />
      {!mayEdit && <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted">You can view the service list but not change it.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-xs"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden /><input aria-label="Search services" placeholder="Name or category…" value={qInput} onChange={(e) => setQInput(e.target.value)} className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/40" /></div>
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</Select>
        <Select aria-label="Department" value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All departments</option>{departments.filter((d) => d.active).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <Select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'inactive' | '')}><option value="active">Active</option><option value="inactive">Inactive</option><option value="">All</option></Select>
        {filtered && <Button variant="ghost" size="sm" onClick={() => { setQInput(''); setCategory(''); setDept(''); setStatus('active'); }}><X className="size-4" />Clear</Button>}
      </div>
      <DataTable<Service> label="Services" title="Service list" data={rows} rowKey={(s) => s.id} columns={columns} actions={actions} paginate pageSizes={[10, 25, 50]} onRowClick={setViewing}
        empty={<EmptyState icon={ListChecks} title={filtered ? 'No services match these filters' : 'No services yet'} hint={filtered ? 'Try another search or show inactive services.' : 'Add the services you charge for.'} action={mayEdit && !filtered ? <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add service</Button> : undefined} />} />

      <Modal open={adding} onClose={() => setAdding(false)} title="Add service" description="It becomes available on new invoices straight away.">{adding && <ServiceForm onClose={() => setAdding(false)} onSaved={(s) => show('success', `${s.name} added at ${fmt(s.price)}.`)} />}</Modal>
      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit service" description={editing?.name}>{editing && <ServiceForm service={editing} onClose={() => setEditing(null)} onSaved={(s) => show('success', `${s.name} updated.`)} />}</Modal>
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name ?? ''} description={viewing ? `${viewing.category}${viewing.departmentId ? ` · ${getDepartment(viewing.departmentId)?.name}` : ''}` : undefined}>
        {viewing && (
          <div className="space-y-4"><dl className="rounded-lg border border-border px-4 text-sm">{[['Price', fmt(viewing.price)], ['Tax', viewing.taxable ? 'Taxable' : 'Exempt'], ['Status', viewing.active ? 'Active' : 'Inactive'], ['Used on', `${lines(viewing.id)} invoice line${lines(viewing.id) === 1 ? '' : 's'}`]].map(([k, v]) => <div key={k} className="flex justify-between border-b border-border py-2 last:border-b-0"><dt className="text-ink-muted">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>
            {mayEdit && <div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setViewing(null)}>Close</Button><Button onClick={() => { const s = viewing; setViewing(null); setEditing(s); }}><Pencil className="size-4" />Edit</Button></div>}</div>
        )}
      </Modal>
      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Delete this service?" description={removing?.name}>
        <p className="text-sm text-ink-muted">Only a service that has never been on an invoice can be deleted. Otherwise deactivate it: it disappears from new invoices and history is untouched.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setRemoving(null)}>Keep it</Button><Button variant="danger" onClick={() => { if (removing) { const r = store().removeService(removing.id, actor); show(r.ok ? 'success' : 'error', r.ok ? `${removing.name} deleted.` : r.error); } setRemoving(null); }}>Delete</Button></div>
      </Modal>
    </SettingsShell>
  );
}
