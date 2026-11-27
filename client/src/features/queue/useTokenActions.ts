import { useCallback } from 'react';
import { useQueueStore } from './queue.store';
import type { ActionResult, QueueToken, TokenAction } from './types';

type Notify = (type: 'success' | 'error', text: string) => void;

/** One place that maps UI intents to store actions and reports the outcome. */
export function useTokenActions(notify: Notify) {
  const s = useQueueStore();

  const report = useCallback((r: ActionResult, okText: string) => {
    if (r.ok) notify('success', okText); else notify('error', r.error);
    return r;
  }, [notify]);

  const run = useCallback((action: TokenAction, t: QueueToken) => {
    switch (action) {
      case 'start': return report(s.startConsultation(t.id), `Consultation started for ${t.code}`);
      case 'complete': return report(s.completeConsultation(t.id), `${t.code} completed`);
      case 'skip': return report(s.skip(t.id), `${t.code} skipped. It keeps its number and can be recalled.`);
      case 'recall': return report(s.recall(t.id), `${t.code} recalled`);
      case 'cancel': return report(s.cancel(t.id, 'left'), `${t.code} cancelled`);
      case 'no_show': return report(s.cancel(t.id, 'no_show'), `${t.code} marked as no-show`);
    }
  }, [s, report]);

  const callNext = useCallback((doctorId: string) => {
    const r = s.callNext(doctorId);
    return report(r, r.ok && r.token ? `Called ${r.token.code}: ${r.token.patientName}` : '');
  }, [s, report]);

  const saveAndCallNext = useCallback((doctorId: string) => {
    const r = s.saveAndCallNext(doctorId);
    return report(r, r.ok && r.token ? `Saved. Called ${r.token.code}: ${r.token.patientName}` : '');
  }, [s, report]);

  return { run, callNext, saveAndCallNext };
}
