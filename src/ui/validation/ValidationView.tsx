import { useEffect, useRef, useState } from 'react';
import { acceptInferredDates, draftSummary } from '../../analysis/draft';
import type { AnalysisDraft } from '../../analysis/types';
import type { Project } from '../../domain/model';
import { ValidationGrid } from './ValidationGrid';

export interface ValidationViewProps {
  text: string;
  draft: AnalysisDraft;
  onChange(d: AnalysisDraft): void;
  onGenerate(): void;
  generateLabel: string;
  existing?: Project;
  busy?: boolean;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function ValidationView({ text, draft, onChange, onGenerate, generateLabel, existing, busy }: ValidationViewProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const markRef = useRef<HTMLElement>(null);
  const s = draftSummary(draft);
  const row = draft.rows.find(r => r.key === hovered);
  const ref = row && row.sourceRef.end > row.sourceRef.start ? row.sourceRef : null;

  useEffect(() => { markRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [ref?.start]);

  const globalIssues = draft.issues;

  return (
    <section className="validation" aria-label="Validation de l'analyse">
      <div className="validation-head">
        <p data-testid="draft-summary" className="summary">
          {plural(s.elements, 'élément', 'éléments')} · {plural(s.inferred, 'date déduite', 'dates déduites')} · {plural(s.contradictions, 'contradiction', 'contradictions')} · {s.missing} sans date · {plural(s.duplicates, 'doublon possible', 'doublons possibles')}
        </p>
        <div className="actions">
          <button onClick={() => onChange(acceptInferredDates(draft))} disabled={s.inferred === 0}>Accepter toutes les dates déduites</button>
          <button className="primary" onClick={onGenerate} disabled={busy}>{generateLabel}</button>
        </div>
      </div>
      <p className="hint">
        Vérifiez et corrigez les éléments trouvés. Rien n'a été inventé : chaque date vient du texte, les années déduites et les dates imprécises sont signalées.
        Survolez une ligne pour voir le passage correspondant. Les alertes n'empêchent pas de continuer.
      </p>
      {globalIssues.length > 0 && <ul className="plain warn">{globalIssues.map((i, n) => <li key={n}>⚠ {i.message}</li>)}</ul>}
      <div className="validation-body">
        <pre className="source-text" aria-label="Texte analysé">
          {ref ? (
            <>
              {text.slice(0, ref.start)}
              <mark ref={markRef}>{text.slice(ref.start, ref.end)}</mark>
              {text.slice(ref.end)}
            </>
          ) : text}
        </pre>
        <ValidationGrid draft={draft} onChange={onChange} existing={existing} onHover={setHovered} hovered={hovered} />
      </div>
    </section>
  );
}
