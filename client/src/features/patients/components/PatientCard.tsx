import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Patient } from '../types';
import type { PatientStats } from '../usePatientStats';

/** Compact patient summary used by duplicate warnings, similar-patient lists and the mobile list. */
export function PatientCard({ patient, stats, action, newTab }: { patient: Patient; stats?: PatientStats; action?: ReactNode; newTab?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface p-3">
      <Link to={`/patients/${patient.id}`} {...(newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {})} className="min-w-0">
        <div className="truncate text-sm font-medium">{patient.name}</div>
        <div className="text-xs text-ink-muted">
          {patient.mrn} · {patient.age} y · {patient.phone}
          {stats?.lastVisitAt ? ` · last visit ${new Date(stats.lastVisitAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ' · no visits yet'}
        </div>
      </Link>
      {action}
    </div>
  );
}
