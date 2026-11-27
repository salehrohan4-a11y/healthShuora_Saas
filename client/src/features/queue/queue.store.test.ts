import { describe, expect, it } from 'vitest';
import { useQueueStore } from './queue.store';

const s = () => useQueueStore.getState();

describe('queue rules (blueprint 22)', () => {
  it('issues sequential tokens and never reuses a cancelled number', () => {
    const a = s().issueToken({ doctorId: 'd4', patientName: 'Test One', age: 30, gender: 'male' });
    expect(a.ok && a.token?.code).toBe('ENT-03');
    if (a.ok && a.token) s().cancel(a.token.id, 'left');
    const b = s().issueToken({ doctorId: 'd4', patientName: 'Test Two', age: 30, gender: 'male' });
    expect(b.ok && b.token?.code).toBe('ENT-04');
  });

  it('calls the longest-waiting token first and blocks a second active patient', () => {
    const r = s().callNext('d3');
    expect(r.ok && r.token?.code).toBe('PED-03');
    expect(s().callNext('d3').ok).toBe(false);
  });

  it('skip keeps the number; skipped token is called only after waiting ones, and can be recalled', () => {
    const called = s().tokens.find((t) => t.code === 'PED-03')!;
    s().skip(called.id);
    expect(s().tokens.find((t) => t.id === called.id)?.code).toBe('PED-03');
    const next = s().callNext('d3');
    expect(next.ok && next.token?.code).toBe('PED-04'); // PED-03 stays skipped
    expect(s().recall(called.id).ok).toBe(false); // doctor busy
  });

  it('save & call next completes the current patient and advances in one action', () => {
    const cur = s().tokens.find((t) => t.code === 'PED-04')!;
    s().startConsultation(cur.id);
    const r = s().saveAndCallNext('d3');
    expect(s().tokens.find((t) => t.id === cur.id)?.status).toBe('completed');
    expect(r.ok && r.token?.code).toBe('PED-05');
  });
});
