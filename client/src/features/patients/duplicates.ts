import type { Patient } from './types';

const HONORIFICS = ['mr', 'mrs', 'ms', 'miss', 'dr', 'muhammad', 'mohammad', 'md', 'syed', 'malik'];

/** Blueprint 19.2.2: lowercase, strip diacritics and prefix honorifics, collapse whitespace. */
export function normalizeName(name: string) {
  const cleaned = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const parts = cleaned.split(' ');
  while (parts.length > 1 && HONORIFICS.includes(parts[0])) parts.shift();
  return parts.join(' ');
}

export interface DuplicateProbe { name?: string; phone?: string; nationalId?: string; birthYear?: number; excludeId?: string }
export interface DuplicateMatches { strong: Patient[]; moderate: Patient[]; weak: Patient[] }

const idKey = (s?: string) => (s ?? '').trim().toLowerCase();

/**
 * strong   = exact phone or national id  -> block and warn, needs explicit confirmation
 * moderate = same normalised name + birth year -> inline warning
 * weak     = same normalised name only -> passive "similar patients" list
 */
export function checkDuplicate(patients: Patient[], p: DuplicateProbe): DuplicateMatches {
  const live = patients.filter((x) => !x.isDeleted && x.id !== p.excludeId);
  const phone = (p.phone ?? '').replace(/\s/g, '');
  const nid = idKey(p.nationalId);
  const strong = live.filter((x) => (phone && x.phone === phone) || (nid && idKey(x.nationalId) === nid));
  const nm = p.name && p.name.trim().length >= 2 ? normalizeName(p.name) : '';
  const sameName = nm ? live.filter((x) => x.nameNormalized === nm && !strong.includes(x)) : [];
  const moderate = p.birthYear ? sameName.filter((x) => Number(x.dateOfBirth.slice(0, 4)) === p.birthYear) : [];
  return { strong, moderate, weak: sameName.filter((x) => !moderate.includes(x)) };
}
