import { useState } from 'react';
import { ArrowDown, ArrowUp, Layers, Pencil, Plus, RotateCcw, Trash2, UserX } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { DataTable, type Column, type RowAction } from '@/components/data/DataTable';
import { EmptyState } from '@/components/data/EmptyState';
import { useCan } from '@/hooks/useCan';
import { useNotice } from '@/features/queue/useNotice';
import { Notice } from '@/features/queue/components/Notice';
import type { Department } from '@/features/doctors/mock';
import { departmentRefs, useCatalogStore } from '@/features/settings/catalog.store';
import { SettingsShell, useActor } from '@/features/settings/components/SettingsShell';
import { validateDepartmentName } from '@/features/settings/validation';

function NameForm({ initial, others, selfId, label, onSubmit, onClose }: { initial: string; others: Department[]; selfId?: string; label: string; onSubmit: (name: string) => string | null; onClose: () => void }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  const go = () => { const m = validateDepartmentName(name, others, selfId) ?? onSubmit(name); if (m) return setError(m); onClose(); };
  return (
    <div className="space-y-4">
      <div><label htmlFor="dep-name" className="mb-1.5 block text-sm font-medium">Department name</label><Input id="dep-name" autoFocus maxLength={60} value={name} aria-invalid={!!error} onChange={(e) => { setName(e.target.value); setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} />
        {error && <p className="mt-1 text-xs text-red-500">{error}</p>}<p className="mt-1.5 text-xs text-ink-muted">Renaming is safe: appointments, doctors and services keep pointing at the same department.</p></div>
      <div className="flex justify-end gap-2 border-t border-border pt-4"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={go}>{label}</Button></div>
    </div>
  );
}

export function Component() {
  const actor = useActor();
  const mayEdit = useCan('settings:clinic');
  const departments = useCatalogStore((s) => s.departments);
  const store = useCatalogStore.getState;
  const { notice, show } = useNotice(6000);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<Department | null>(null);
  const [removing, setRemoving] = useState<Department | null>(null);
  const [toggling, setToggling] = useState<Department | null>(null);

  const rows = [...departments].sort((a, b) => a.order - b.order);
  const reason = (d: Department) => { const r = departmentRefs(d.id); const n = r.doctors + r.services + r.appointments; return n > 0 ? `Used by ${r.doctors} doctor(s), ${r.services} service(s), ${r.appointments} appointment(s). Deactivate it instead.` : undefined; };
  const result = (r: { ok: true } | { ok: false; error: string }, okText: string) => show(r.ok ? 'success' : 'error', r.ok ? okText : r.error);

  const columns: Column<Department>[] = [
    { key: 'order', header: '#', cell: (d) => <span className="text-ink-muted">{rows.findIndex((x) => x.id === d.id) + 1}</span> },
    { key: 'name', header: 'Department', sortable: true, sortValue: (d) => d.name, cell: (d) => <span className="font-medium">{d.name}</span> },
    { key: 'doctors', header: 'Doctors', align: 'right', cell: (d) => { const r = departmentRefs(d.id); return <span>{r.activeDoctors}<span className="text-ink-muted"> / {r.doctors}</span></span>; } },
    { key: 'services', header: 'Services', align: 'right', hideBelow: 'md', cell: (d) => departmentRefs(d.id).services },
    { key: 'appts', header: 'Appointments', align: 'right', hideBelow: 'lg', cell: (d) => departmentRefs(d.id).appointments.toLocaleString() },
    { key: 'status', header: 'Status', cell: (d) => (d.active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Inactive</Badge>) },
  ];
  const actions: RowAction<Department>[] = mayEdit ? [
    { key: 'up', label: 'Move up', icon: ArrowUp, inline: true, onClick: (d) => store().moveDepartment(d.id, -1, actor), disabledReason: (d) => (rows[0].id === d.id ? 'Already first' : undefined) },
    { key: 'down', label: 'Move down', icon: ArrowDown, inline: true, onClick: (d) => store().moveDepartment(d.id, 1, actor), disabledReason: (d) => (rows[rows.length - 1].id === d.id ? 'Already last' : undefined) },
    { key: 'edit', label: 'Rename', icon: Pencil, inline: true, onClick: setRenaming },
    { key: 'off', label: 'Deactivate', icon: UserX, inline: true, onClick: setToggling, hidden: (d) => !d.active },
    { key: 'on', label: 'Reactivate', icon: RotateCcw, inline: true, onClick: (d) => result(store().setDepartmentActive(d.id, true, actor), `${d.name} reactivated.`), hidden: (d) => d.active },
    { key: 'del', label: 'Delete', icon: Trash2, tone: 'danger', inline: true, onClick: setRemoving, disabledReason: reason },
  ] : [];

  return (
    <SettingsShell title="Departments" description="The groups your doctors and services belong to. Deactivate a department rather than deleting it once history uses it." section="departments"
      actions={mayEdit && <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add department</Button>}>
      <Notice notice={notice} />
      {!mayEdit && <p className="rounded-lg border border-border bg-canvas px-4 py-2.5 text-sm text-ink-muted">You can view departments but not change them.</p>}
      <DataTable<Department> label="Departments" title="Departments" data={rows} rowKey={(d) => d.id} columns={columns} actions={actions}
        empty={<EmptyState icon={Layers} title="No departments yet" hint="Add a department so doctors and services can be grouped." action={mayEdit ? <Button onClick={() => setAdding(true)}><Plus className="size-4" />Add department</Button> : undefined} />} />
      <p className="text-xs text-ink-muted">The order here is the order departments appear in pickers and filters across the app.</p>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add department">{adding && <NameForm initial="" others={departments} label="Add department" onClose={() => setAdding(false)} onSubmit={(n) => { const r = store().createDepartment(n, actor); if (!r.ok) return r.error; show('success', `${r.data.name} added.`); return null; }} />}</Modal>
      <Modal open={!!renaming} onClose={() => setRenaming(null)} title="Rename department" description={renaming?.name}>{renaming && <NameForm initial={renaming.name} others={departments} selfId={renaming.id} label="Save name" onClose={() => setRenaming(null)} onSubmit={(n) => { const r = store().renameDepartment(renaming.id, n, actor); if (!r.ok) return r.error; show('success', `Renamed to ${r.data.name}.`); return null; }} />}</Modal>
      <Modal open={!!toggling} onClose={() => setToggling(null)} title="Deactivate this department?" description={toggling?.name}>
        <p className="text-sm text-ink-muted">It stops appearing in pickers and filters. Past appointments, doctors and services keep it. You can reactivate it at any time. A department with active doctors cannot be deactivated.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setToggling(null)}>Cancel</Button><Button variant="danger" onClick={() => { if (toggling) result(store().setDepartmentActive(toggling.id, false, actor), `${toggling.name} deactivated.`); setToggling(null); }}>Deactivate</Button></div>
      </Modal>
      <Modal open={!!removing} onClose={() => setRemoving(null)} title="Delete this department?" description={removing?.name}>
        <p className="text-sm text-ink-muted">Only a department nothing has ever used can be deleted. This cannot be undone.</p>
        <div className="mt-5 flex justify-end gap-2"><Button variant="secondary" onClick={() => setRemoving(null)}>Keep it</Button><Button variant="danger" onClick={() => { if (removing) result(store().removeDepartment(removing.id, actor), `${removing.name} deleted.`); setRemoving(null); }}>Delete</Button></div>
      </Modal>
    </SettingsShell>
  );
}
