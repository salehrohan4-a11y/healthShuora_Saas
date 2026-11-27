import { useState } from 'react';
import { X } from 'lucide-react';
import { Input } from '@/components/ui/Input';
import { SYMPTOM_MAX } from '../validation';

interface Props { symptoms: string[]; onChange: (s: string[]) => void; suggestions: string[]; readOnly: boolean }

export function SymptomChips({ symptoms, onChange, suggestions, readOnly }: Props) {
  const [text, setText] = useState('');
  const [focus, setFocus] = useState(false);
  const add = (raw: string) => {
    const v = raw.trim();
    if (!v || v.length > 80 || symptoms.length >= SYMPTOM_MAX || symptoms.some((s) => s.toLowerCase() === v.toLowerCase())) return;
    onChange([...symptoms, v]); setText('');
  };
  const matches = suggestions.filter((s) => !symptoms.includes(s) && s.toLowerCase().startsWith(text.trim().toLowerCase())).slice(0, 6);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5">
        {symptoms.map((s) => (
          <span key={s} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-ink">
            {s}{!readOnly && <button type="button" aria-label={`Remove ${s}`} onClick={() => onChange(symptoms.filter((x) => x !== s))}><X className="size-3" /></button>}
          </span>
        ))}
        {symptoms.length === 0 && readOnly && <span className="text-sm text-ink-muted">None recorded</span>}
      </div>
      {!readOnly && (
        <div className="relative mt-2">
          <Input aria-label="Add symptom" placeholder={symptoms.length >= SYMPTOM_MAX ? 'Maximum 20 symptoms' : 'Type a symptom, press Enter'} value={text} disabled={symptoms.length >= SYMPTOM_MAX} maxLength={80}
            onChange={(e) => setText(e.target.value.replace(',', ''))} onFocus={() => setFocus(true)} onBlur={() => { setTimeout(() => setFocus(false), 150); add(text); }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); } }} />
          {focus && matches.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Suggestions from your recent use">
              {matches.map((s) => <button key={s} type="button" onMouseDown={(e) => { e.preventDefault(); add(s); }} className="rounded-full border border-border px-2.5 py-1 text-xs hover:border-accent">+ {s}</button>)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
