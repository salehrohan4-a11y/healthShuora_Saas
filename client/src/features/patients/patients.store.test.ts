import { describe, expect, it } from 'vitest';
import { checkDuplicate, normalizeName } from './duplicates';
import { parseQuery, queryPatients } from './query';
import { patientSchema } from './schemas';
import { usePatientsStore } from './patients.store';

const s = () => usePatientsStore.getState();
const input = { name: 'Test Patient', phone: '+923111111111', gender: 'male' as const, age: 40 };

describe('patient rules (blueprint 19)', () => {
  it('assigns sequential MRNs and never reuses one, even after a soft delete', () => {
    const a = s().create(input);
    expect(a.mrn).toMatch(/^HS-KHI001-\d{5}$/);
    expect(s().softDelete(a.id).ok).toBe(true);
    const b = s().create({ ...input, phone: '+923111111112' });
    expect(Number(b.mrn.slice(-5))).toBe(Number(a.mrn.slice(-5)) + 1);
  });

  it('an entered age becomes an approximate DOB of 1 January', () => {
    const p = s().create({ ...input, phone: '+923111111113', age: 30 });
    expect(p.dobIsApproximate).toBe(true);
    expect(p.dateOfBirth).toBe(`${new Date().getFullYear() - 30}-01-01`);
    expect(p.age).toBe(30);
    const exact = s().create({ ...input, phone: '+923111111114', age: undefined, dateOfBirth: '1990-06-15' });
    expect(exact.dobIsApproximate).toBe(false);
  });

  it('soft delete is blocked while a balance is unpaid, and hides deleted patients from queries', () => {
    const owing = s().patients.find((p) => p.outstandingBalance > 0);
    const r = s().softDelete(owing?.id ?? '');
    expect(!r.ok && r.code).toBe('HAS_BALANCE');
    const p = s().create({ ...input, name: 'Zzyzx Hidden', phone: '+923111111115' });
    s().softDelete(p.id);
    const res = queryPatients(s().patients, {}, parseQuery(new URLSearchParams('q=zzyzx')));
    expect(res.total).toBe(0);
  });

  it('update keeps the MRN immutable', () => {
    const p = s().create({ ...input, phone: '+923111111116' });
    const r = s().update(p.id, { ...input, phone: '+923111111116', name: 'Renamed Person' });
    expect(r.ok && r.data.mrn).toBe(p.mrn);
    expect(r.ok && r.data.name).toBe('Renamed Person');
  });
});

describe('duplicate detection (blueprint 19.2.2)', () => {
  it('normalises names: honorifics, case, diacritics, whitespace', () => {
    expect(normalizeName('  Dr.  Syed  Muhammad  ALI ')).toBe('ali');
    expect(normalizeName('José   Álvarez')).toBe('jose alvarez');
  });

  it('exact phone is a strong match; name + birth year moderate; name alone weak', () => {
    const base = s().patients.find((p) => p.name === 'Bilal Ahmed');
    if (!base) throw new Error('seed');
    const byPhone = checkDuplicate(s().patients, { phone: base.phone });
    expect(byPhone.strong.map((p) => p.id)).toContain(base.id);
    const year = Number(base.dateOfBirth.slice(0, 4));
    const mod = checkDuplicate(s().patients, { name: 'bilal  AHMED', birthYear: year });
    expect(mod.moderate.map((p) => p.id)).toContain(base.id);
    const weak = checkDuplicate(s().patients, { name: 'Bilal Ahmed', birthYear: year + 5 });
    expect(weak.weak.map((p) => p.id)).toContain(base.id);
    expect(checkDuplicate(s().patients, { phone: base.phone, excludeId: base.id }).strong).toHaveLength(0);
  });
});

describe('list query', () => {
  it('searches partial name, partial phone and exact MRN only', () => {
    const p = s().patients[3];
    const run = (qs: string) => queryPatients(s().patients, {}, parseQuery(new URLSearchParams(qs)));
    expect(run(`q=${p.name.slice(0, 4)}`).all.map((x) => x.id)).toContain(p.id);
    expect(run(`q=${p.phone.slice(-5)}`).all.map((x) => x.id)).toContain(p.id);
    expect(run(`q=${p.mrn}`).total).toBe(1);
    expect(run(`q=${p.mrn.slice(0, -2)}`).total).toBe(0); // partial MRN does not match
  });

  it('filters, sorts and paginates; invalid date ranges are ignored', () => {
    const all = queryPatients(s().patients, {}, parseQuery(new URLSearchParams('limit=25')));
    expect(all.rows.length).toBeLessThanOrEqual(25);
    const males = queryPatients(s().patients, {}, parseQuery(new URLSearchParams('gender=male&sort=age&dir=desc')));
    expect(males.all.every((p) => p.gender === 'male')).toBe(true);
    expect(males.all[0].age).toBeGreaterThanOrEqual(males.all[males.all.length - 1].age);
    const bad = queryPatients(s().patients, {}, parseQuery(new URLSearchParams('regFrom=2030-01-01&regTo=2020-01-01')));
    expect(bad.total).toBe(all.total);
  });
});

describe('form validation', () => {
  const ok = {
    name: 'Ayesha Khan', phone: '+923001234567', gender: 'female', ageMode: 'age', age: '34', dateOfBirth: '', bloodGroup: 'unknown', maritalStatus: 'undisclosed',
    nationalId: '', occupation: '', phoneAlt: '', email: '', line1: '', line2: '', city: '', state: '', postalCode: '', ecName: '', ecRelation: '', ecPhone: '',
    allergies: [{ substance: '', reaction: '', severity: 'unknown' }], conditions: [{ name: '', icd10Code: '', since: '', status: 'active', notes: '' }], notes: '',
  };
  it('accepts the four quick fields with blank optional rows', () => expect(patientSchema.safeParse(ok).success).toBe(true));
  it('requires E.164 phone, age 0-130 and a substance when an allergy row is started', () => {
    expect(patientSchema.safeParse({ ...ok, phone: '0300123' }).success).toBe(false);
    expect(patientSchema.safeParse({ ...ok, age: '131' }).success).toBe(false);
    expect(patientSchema.safeParse({ ...ok, allergies: [{ substance: '', reaction: 'rash', severity: 'mild' }] }).success).toBe(false);
    expect(patientSchema.safeParse({ ...ok, email: 'nope' }).success).toBe(false);
  });
  it('rejects a date of birth in the future', () => {
    expect(patientSchema.safeParse({ ...ok, ageMode: 'dob', dateOfBirth: '2999-01-01' }).success).toBe(false);
  });
});
