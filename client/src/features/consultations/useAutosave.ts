import { useCallback, useEffect, useRef, useState } from 'react';
import { draftStore } from '@/hooks/useLocalDraft';
import { pickContent, useConsultationsStore } from './consultations.store';
import type { Consultation, ConsultationContent } from './types';

export type SaveStatus = 'idle' | 'saving' | 'error' | 'offline' | 'conflict';
const DEBOUNCE_MS = 20_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mirrorKey = (id: string) => `hs:consult:${id}`;

/**
 * Autosave per blueprint 23.3: 20 s after the last keystroke, on blur, Ctrl+S, before leaving and on regaining connectivity.
 * Sends changed fields only with the loaded version, mirrors every change to sessionStorage, retries with backoff,
 * and never silently overwrites when another session changed the record.
 */
export function useAutosave(initial: Consultation, enabled: boolean) {
  const id = initial.id;
  const [content, setContent] = useState<ConsultationContent>(() => pickContent(initial));
  const contentRef = useRef(content);
  const versionRef = useRef(initial.version);
  const dirty = useRef(new Set<keyof ConsultationContent>());
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempt = useRef(0);
  const inFlight = useRef(false);
  const [status, setStatus] = useState<SaveStatus>(() => (typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle'));
  const [savedAt, setSavedAt] = useState<number | null>(initial.updatedAt);
  const [unsaved, setUnsaved] = useState(0);
  const [conflict, setConflict] = useState<Consultation | null>(null);
  const [recovery, setRecovery] = useState<{ content: ConsultationContent; at: number } | null>(null);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  // a newer local draft than the server copy prompts recovery
  useEffect(() => {
    const local = draftStore.read<{ content: ConsultationContent; at: number }>(mirrorKey(id));
    if (local && local.at > initial.updatedAt && JSON.stringify(local.content) !== JSON.stringify(pickContent(initial))) setRecovery(local);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const clearTimers = () => { if (debounce.current) clearTimeout(debounce.current); if (retryTimer.current) clearTimeout(retryTimer.current); };

  const flush = useCallback(async (): Promise<boolean> => {
    if (!enabledRef.current) return true;
    if (dirty.current.size === 0) return true;
    if (!navigator.onLine) { setStatus('offline'); return false; }
    if (inFlight.current) return false;
    inFlight.current = true;
    if (debounce.current) clearTimeout(debounce.current);
    setStatus('saving');
    const keys = [...dirty.current];
    const sent = contentRef.current;
    const changes = Object.fromEntries(keys.map((k) => [k, sent[k]])) as Partial<ConsultationContent>;
    try {
      await sleep(120); // stands in for the PATCH round trip (<250 ms p95)
      const r = useConsultationsStore.getState().patch(id, changes, versionRef.current);
      if (!r.ok) {
        if (r.code === 'VERSION_CONFLICT' && r.current) { setConflict(r.current); setStatus('conflict'); return false; }
        throw new Error(r.error);
      }
      keys.forEach((k) => { if (contentRef.current[k] === sent[k]) dirty.current.delete(k); }); // keep keys edited while saving
      attempt.current = 0;
      setUnsaved(dirty.current.size);
      setSavedAt(r.data.updatedAt);
      if (dirty.current.size === 0) { draftStore.clear(mirrorKey(id)); setStatus('idle'); }
      else debounce.current = setTimeout(() => void flush(), DEBOUNCE_MS);
      return true;
    } catch {
      setStatus('error'); // persistent amber indicator, keep the local draft, retry with backoff
      const delay = Math.min(30_000, 2000 * 2 ** attempt.current++);
      retryTimer.current = setTimeout(() => void flush(), delay);
      return false;
    } finally {
      inFlight.current = false;
    }
  }, [id]);

  const setField = useCallback(<K extends keyof ConsultationContent>(key: K, value: ConsultationContent[K]) => {
    if (!enabledRef.current) return;
    const next = { ...contentRef.current, [key]: value };
    contentRef.current = next;
    setContent(next);
    dirty.current.add(key);
    setUnsaved(dirty.current.size);
    draftStore.write(mirrorKey(id), { content: next, at: Date.now() }); // every change is mirrored locally
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => void flush(), DEBOUNCE_MS);
  }, [id, flush]);

  useEffect(() => {
    const online = () => { setStatus((s) => (s === 'offline' ? 'idle' : s)); void flush(); };
    const offline = () => setStatus('offline');
    const beforeUnload = (e: BeforeUnloadEvent) => { if (dirty.current.size > 0) { void flush(); e.preventDefault(); } };
    window.addEventListener('online', online); window.addEventListener('offline', offline); window.addEventListener('beforeunload', beforeUnload);
    return () => {
      window.removeEventListener('online', online); window.removeEventListener('offline', offline); window.removeEventListener('beforeunload', beforeUnload);
      void flush(); // immediately before navigating away
      clearTimers();
    };
  }, [flush]);

  const setVersion = (v: number) => { versionRef.current = v; };
  const acceptRecovery = () => {
    if (!recovery) return;
    contentRef.current = recovery.content; setContent(recovery.content);
    (Object.keys(recovery.content) as (keyof ConsultationContent)[]).forEach((k) => dirty.current.add(k));
    setUnsaved(dirty.current.size); setRecovery(null); void flush();
  };
  const discardRecovery = () => { draftStore.clear(mirrorKey(id)); setRecovery(null); };
  const keepMine = () => { if (conflict) { versionRef.current = conflict.version; setConflict(null); setStatus('idle'); void flush(); } };
  const useTheirs = () => {
    if (!conflict) return;
    const theirs = pickContent(conflict);
    contentRef.current = theirs; setContent(theirs); dirty.current.clear(); setUnsaved(0);
    versionRef.current = conflict.version; draftStore.clear(mirrorKey(id)); setConflict(null); setStatus('idle');
  };

  /** Completion is blocked while changes cannot reach the server, and the reason is stated. */
  const blockReason =
    unsaved > 0 && status === 'offline' ? 'You are offline. Your changes are saved on this device and will sync when the connection returns.'
    : unsaved > 0 && status === 'error' ? 'The latest changes could not be saved to the server yet. Retrying automatically.'
    : status === 'conflict' ? 'Another session changed this consultation. Resolve the conflict first.' : null;

  return { content, setField, status, savedAt, unsaved, flush, setVersion, conflict, keepMine, useTheirs, recovery, acceptRecovery, discardRecovery, blockReason };
}
