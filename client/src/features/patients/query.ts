import { dateKey } from '@/features/appointments/utils';
import { normalizeName } from './duplicates';
import type { PatientStats } from './usePatientStats';
import type { Patient } from './types';

export const PAGE_SIZES = [25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];
export const SORT_KEYS = ['mrn', 'name', 'age', 'gender', 'phone', 'lastVisit', 'visits', 'balance'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const AGE_BANDS = [
  { key: '0-12', label: '0–12 years', min: 0, max: 12 }, { key: '13-17', label: '13–17 years', min: 13, max: 17 },
  { key: '18-39', label: '18–39 years', min: 18, max: 39 }, { key: '40-59', label: '40–59 years', min: 40, max: 59 },
  { key: '60+', label: '60+ years', min: 60, max: 200 },
];

export interface PatientQuery {
  q: string; gender: string; ageBand: string; city: string; regFrom: string; regTo: string; visitFrom: string; visitTo: string;
  sort: SortKey; dir: 'asc' | 'desc'; page: number; limit: PageSize;
}
export type PatientRow = Patient & { totalVisits: number; lastVisitAt?: number };

/** Every filter lives in the query string so lists are shareable and survive a refresh (blueprint 17.2.3). */
export function parseQuery(sp: URLSearchParams): PatientQuery {
  const sort = sp.get('sort') as SortKey;
  const limit = Number(sp.get('limit'));
  return {
    q: sp.get('q') ?? '', gender: sp.get('gender') ?? '', ageBand: sp.get('age') ?? '', city: sp.get('city') ?? '',
    regFrom: sp.get('regFrom') ?? '', regTo: sp.get('regTo') ?? '', visitFrom: sp.get('visitFrom') ?? '', visitTo: sp.get('visitTo') ?? '',
    sort: SORT_KEYS.includes(sort) ? sort : 'name', dir: sp.get('dir') === 'desc' ? 'desc' : 'asc',
    page: Math.max(1, Number(sp.get('page')) || 1), limit: (PAGE_SIZES as readonly number[]).includes(limit) ? (limit as PageSize) : 25,
  };
}

export const validRange = (from: string, to: string) => !from || !to || from <= to;

export function queryPatients(patients: Patient[], stats: Record<string, PatientStats>, q: PatientQuery) {
  const term = q.q.trim().toLowerCase();
  const nt = normalizeName(term);
  const digits = term.replace(/\D/g, '');
  const band = AGE_BANDS.find((b) => b.key === q.ageBand);
  const regOk = validRange(q.regFrom, q.regTo);
  const visitOk = validRange(q.visitFrom, q.visitTo);

  let rows: PatientRow[] = patients.filter((p) => !p.isDeleted).map((p) => ({ ...p, totalVisits: stats[p.id]?.totalVisits ?? 0, lastVisitAt: stats[p.id]?.lastVisitAt }));
  rows = rows.filter((p) => {
    // partial name, partial phone, exact MRN (blueprint FR-056)
    if (term && !((nt && p.nameNormalized.includes(nt)) || p.name.toLowerCase().includes(term) || (digits.length >= 3 && p.phone.replace(/\D/g, '').includes(digits)) || p.mrn.toLowerCase() === term)) return false;
    if (q.gender && p.gender !== q.gender) return false;
    if (band && (p.age < band.min || p.age > band.max)) return false;
    if (q.city && p.address.city !== q.city) return false;
    const reg = dateKey(new Date(p.createdAt));
    if (regOk && ((q.regFrom && reg < q.regFrom) || (q.regTo && reg > q.regTo))) return false;
    if (visitOk && (q.visitFrom || q.visitTo)) {
      if (!p.lastVisitAt) return false;
      const lv = dateKey(new Date(p.lastVisitAt));
      if ((q.visitFrom && lv < q.visitFrom) || (q.visitTo && lv > q.visitTo)) return false;
    }
    return true;
  });

  const val = (p: PatientRow): string | number => {
    switch (q.sort) {
      case 'mrn': return p.mrn; case 'name': return p.nameNormalized; case 'age': return p.age; case 'gender': return p.gender;
      case 'phone': return p.phone; case 'lastVisit': return p.lastVisitAt ?? 0; case 'visits': return p.totalVisits; case 'balance': return p.outstandingBalance;
    }
  };
  rows.sort((a, b) => {
    const x = val(a), y = val(b);
    const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return q.dir === 'asc' ? c : -c;
  });

  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / q.limit));
  const page = Math.min(q.page, pages);
  return { rows: rows.slice((page - 1) * q.limit, page * q.limit), all: rows, total, pages, page };
}
