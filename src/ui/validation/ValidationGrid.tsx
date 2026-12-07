import { useEffect, useState } from 'react';
import { addRow, mergeRows, removeRow, setRowKind, updateRow, userDate } from '../../analysis/draft';
import type { AnalysisDraft, DraftRow } from '../../analysis/types';
import { formatFr, parseFr } from '../../domain/dates';
import { lastDay, STATUS_LABELS, type DateValue, type Project, type Status } from '../../domain/model';

const KIND_LABEL: Record<DraftRow['kind'], string> = { phase: 'Phase', lot: 'Lot', activity: 'Activité', milestone: 'Jalon' };
const PRECISION_LABEL: Record<DateValue['precision'], string> = {
  day: 'Jour', week: 'Semaine', month_part: 'Partie de mois', month: 'Mois', quarter: 'Trimestre', semester: 'Semestre', year: 'Année',
};
const ISSUE_ICON: Record<string, string> = {
  missing_date: '∅', imprecise_date: '≈', inferred_year: '⟳', ambiguous: '?', contradiction: '≠', unresolved_reference: '↗', possible_duplicate: '⧉',
};

function DateCell({ label, value, onCommit, end, accept }: { label: string; value: DateValue | null; onCommit(d: DateValue | null): void; end?: boolean; accept?: (d: string) => boolean }) {
  const shown = value ? formatFr(end ? lastDay(value) : value.date) : '';
  const [local, setLocal] = useState(shown);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => { setLocal(shown); setInvalid(false); }, [shown]);
  const commit = () => {
    if (local === shown) return;
    if (!local.trim()) { setInvalid(false); onCommit(null); return; }
    const d = parseFr(local);
    if (!d || (accept && !accept(d))) { setInvalid(true); return; }
    setInvalid(false);
    onCommit(userDate(value, d));
  };
  return (
    <input aria-label={label} className="cell-date" value={local} placeholder="jj.mm.aaaa" aria-invalid={invalid || undefined}
      onChange={e => setLocal(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
  );
}

function TextCell({ label, value, onCommit }: { label: string; value: string; onCommit(v: string): void }) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  const commit = () => { if (local !== value) onCommit(local); };
  return (
    <input aria-label={label} value={local} onChange={e => setLocal(e.target.value)} onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
  );
}

export interface ValidationGridProps {
  draft: AnalysisDraft;
  onChange(d: AnalysisDraft): void;
  existing?: Project;
  onHover(key: string | null): void;
  hovered: string | null;
}

export function ValidationGrid({ draft, onChange, existing, onHover, hovered }: ValidationGridProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const phases = [
    ...draft.rows.filter(r => r.kind === 'phase').map(r => ({ key: r.key, name: r.name })),
  ];
  const lots = draft.rows.filter(r => r.kind === 'lot').map(r => ({ key: r.key, name: r.name }));
  const existingPhases = existing?.groups.filter(g => g.axis === 'phase' && !phases.some(p => p.name === g.name)) ?? [];
  const existingLots = existing?.groups.filter(g => g.axis === 'lot' && !lots.some(p => p.name === g.name)) ?? [];

  const toggle = (key: string) => setSelected(s => (s.includes(key) ? s.filter(x => x !== key) : [...s, key]));
  const sel = draft.rows.filter(r => selected.includes(r.key));
  const canMerge = sel.length === 2 && sel[0].kind === sel[1].kind;

  /** Un groupe existant choisi dans la grille devient une ligne de groupe portant son nom (réutilisé à l'application). */
  const pickGroup = (row: DraftRow, axis: 'phase' | 'lot', value: string) => {
    const field = axis === 'phase' ? 'phaseKey' : 'lotKey';
    if (!value) return onChange(updateRow(draft, row.key, { [field]: null }));
    if (value.startsWith('existing:')) {
      const g = existing?.groups.find(x => x.id === value.slice(9));
      if (!g) return;
      let d2 = addRow(draft, axis);
      const added = d2.rows[d2.rows.length - 1];
      d2 = updateRow(d2, added.key, { name: g.name });
      return onChange(updateRow(d2, row.key, { [field]: added.key }));
    }
    onChange(updateRow(draft, row.key, { [field]: value }));
  };

  return (
    <div className="vgrid">
      <div className="vgrid-actions">
        <button onClick={() => onChange(addRow(draft, 'activity'))}>+ Ligne</button>
        <button disabled={!canMerge} onClick={() => { onChange(mergeRows(draft, sel[0].key, sel[1].key)); setSelected([]); }}
          title="Sélectionnez exactement deux lignes du même type">Fusionner la sélection</button>
      </div>
      {draft.rows.length === 0 ? (
        <p className="empty">Aucun élément reconnu. Ajoutez des lignes ou modifiez le texte.</p>
      ) : (
        <div className="vgrid-scroll">
          <table>
            <thead>
              <tr>
                <th aria-label="Sélection" /><th>Type</th><th>Nom</th><th>Début / Date</th><th>Fin</th><th>Précision</th><th>Certitude</th>
                <th>Phase</th><th>Lot</th><th>Responsable</th><th>Statut</th><th>Liens</th><th>Alertes</th><th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {draft.rows.map(r => {
                const isGroup = r.kind === 'phase' || r.kind === 'lot';
                const dv = r.kind === 'milestone' ? r.date : r.start;
                const setCertainty = (c: DateValue['certainty']) => {
                  if (r.kind === 'milestone') return r.date && onChange(updateRow(draft, r.key, { date: { ...r.date, certainty: c } }));
                  onChange(updateRow(draft, r.key, { start: r.start ? { ...r.start, certainty: c } : null, end: r.end ? { ...r.end, certainty: c } : null }));
                };
                return (
                  <tr key={r.key} className={`${hovered === r.key ? 'is-hover' : ''} ${isGroup ? 'is-group' : ''}`}
                    onMouseEnter={() => onHover(r.key)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(r.key)}>
                    <td><input type="checkbox" aria-label="Sélectionner" checked={selected.includes(r.key)} onChange={() => toggle(r.key)} /></td>
                    <td>
                      <select aria-label="Type" value={r.kind} onChange={e => onChange(setRowKind(draft, r.key, e.target.value as DraftRow['kind']))}>
                        {(Object.keys(KIND_LABEL) as DraftRow['kind'][]).map(k => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                      </select>
                    </td>
                    <td><TextCell label="Nom" value={r.name} onCommit={v => onChange(updateRow(draft, r.key, { name: v }))} /></td>
                    <td>
                      {!isGroup && (r.kind === 'milestone'
                        ? <DateCell label="Date" value={r.date} end onCommit={d => onChange(updateRow(draft, r.key, { date: d }))} />
                        : <DateCell label="Début" value={r.start} accept={d => !r.end || d <= lastDay(r.end)} onCommit={d => onChange(updateRow(draft, r.key, { start: d }))} />)}
                    </td>
                    <td>
                      {r.kind === 'activity' && <DateCell label="Fin" value={r.end} end accept={d => !r.start || d >= r.start.date} onCommit={d => onChange(updateRow(draft, r.key, { end: d }))} />}
                    </td>
                    <td className="muted small">{dv ? PRECISION_LABEL[dv.precision] : ''}</td>
                    <td>
                      {dv && (
                        <select aria-label="Certitude" value={dv.certainty} onChange={e => setCertainty(e.target.value as DateValue['certainty'])}>
                          <option value="firm">ferme</option><option value="estimated">estimée</option>
                        </select>
                      )}
                    </td>
                    <td>
                      {!isGroup && (
                        <select aria-label="Phase" value={r.phaseKey ?? ''} onChange={e => pickGroup(r, 'phase', e.target.value)}>
                          <option value="">—</option>
                          {phases.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
                          {existingPhases.map(g => <option key={g.id} value={`existing:${g.id}`}>{g.name} (projet)</option>)}
                        </select>
                      )}
                    </td>
                    <td>
                      {!isGroup && (
                        <select aria-label="Lot" value={r.lotKey ?? ''} onChange={e => pickGroup(r, 'lot', e.target.value)}>
                          <option value="">—</option>
                          {lots.map(p => <option key={p.key} value={p.key}>{p.name}</option>)}
                          {existingLots.map(g => <option key={g.id} value={`existing:${g.id}`}>{g.name} (projet)</option>)}
                        </select>
                      )}
                    </td>
                    <td>{!isGroup && <TextCell label="Responsable" value={r.owner ?? ''} onCommit={v => onChange(updateRow(draft, r.key, { owner: v.trim() || undefined }))} />}</td>
                    <td>
                      {!isGroup && (
                        <select aria-label="Statut" value={r.status ?? ''} onChange={e => onChange(updateRow(draft, r.key, { status: (e.target.value || undefined) as Status | undefined }))}>
                          <option value="">—</option>
                          {(Object.keys(STATUS_LABELS) as Status[]).map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                        </select>
                      )}
                    </td>
                    <td title={r.links.map(l => l.url).join('\n')}>{r.links.length || ''}</td>
                    <td className="issues">
                      {r.issues.map((i, n) => <span key={n} className={`issue issue-${i.kind}`} title={i.message}>{ISSUE_ICON[i.kind] ?? '!'} {i.message}</span>)}
                      {r.notes.map((n, k) => <span key={`n${k}`} className="note">{n}</span>)}
                      {r.duplicateOf && (
                        <label className="inline">Doublon
                          <select aria-label="Doublon" value={r.mergeMode} onChange={e => onChange(updateRow(draft, r.key, { mergeMode: e.target.value as DraftRow['mergeMode'] }))}>
                            <option value="add">Ajouter quand même</option>
                            <option value="merge">Fusionner avec l'existant</option>
                          </select>
                        </label>
                      )}
                    </td>
                    <td><button className="link" aria-label="Supprimer la ligne" onClick={() => { onChange(removeRow(draft, r.key)); setSelected(s => s.filter(x => x !== r.key)); }}>✕</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
