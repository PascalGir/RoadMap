import { useState, type ReactNode } from 'react';
import { MAX_DURATION_DAYS, type WorkCalendar } from '../../domain/calendar';
import { formatFr, parseFr } from '../../domain/dates';
import { itemBounds, violatedDependencies } from '../../domain/dependencies';
import { durationOf, nonWorkingWarning, setDuration } from '../../domain/edit';
import {
  createId, isSafeUrl, lastDay, PRIORITY_LABELS, STATUS_LABELS,
  type Activity, type DateValue, type Group, type ID, type Item, type Milestone, type Priority, type Project, type Status,
} from '../../domain/model';
import { cmd, type Command } from '../../state/commands';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CommitField } from './fields';

export interface PropertiesPanelProps {
  project: Project;
  selection: ID[];
  cal: WorkCalendar;
  /** Envoie une commande ; renvoie le message d'erreur éventuel. */
  run(c: Command): string | null;
  onRequestDelete(ids: ID[]): void;
  extraItemSections?: (item: Item) => ReactNode;
  onClose(): void;
}

const PRECISION_LABEL: Record<DateValue['precision'], string> = {
  day: 'Jour', week: 'Semaine', month_part: 'Partie de mois', month: 'Mois', quarter: 'Trimestre', semester: 'Semestre', year: 'Année',
};
const ORIGIN_LABEL: Record<DateValue['origin'], string> = { user: 'saisie', text: 'lue dans le texte', inferred: 'déduite du texte' };

export function describeDate(dv: DateValue | null): string {
  if (!dv) return '';
  return `${PRECISION_LABEL[dv.precision]} · ${dv.certainty === 'firm' ? 'ferme' : 'estimée'} · ${ORIGIN_LABEL[dv.origin]}`;
}

function userDay(prev: DateValue | null, date: string): DateValue {
  const dv: DateValue = { date, precision: 'day', certainty: prev?.certainty ?? 'firm', origin: 'user' };
  if (prev?.sourceRef) dv.sourceRef = prev.sourceRef;
  return dv;
}

export function itemWarnings(p: Project, it: Item, cal: WorkCalendar): string[] {
  const out: string[] = [];
  const nw = nonWorkingWarning(it, cal);
  if (nw) out.push(`Une date ${nw}.`);
  const bad = new Set(violatedDependencies(p));
  const byId = new Map(p.items.map(i => [i.id, i]));
  for (const d of p.dependencies) {
    if (!bad.has(d.id)) continue;
    if (d.toId === it.id) out.push(`Commence avant la fin de « ${byId.get(d.fromId)?.name ?? '?'} ».`);
    if (d.fromId === it.id) out.push(`« ${byId.get(d.toId)?.name ?? '?'} » commence avant la fin de cet élément.`);
  }
  return out;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel-section">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

export function PropertiesPanel(props: PropertiesPanelProps) {
  const { project, selection } = props;
  const sel = selection[0];
  const item = project.items.find(i => i.id === sel);
  const group = project.groups.find(g => g.id === sel);
  return (
    <aside className="panel" aria-label="Propriétés">
      <div className="panel-head">
        <strong>{item ? (item.kind === 'milestone' ? 'Jalon' : 'Activité') : group ? (group.axis === 'phase' ? 'Phase' : 'Lot') : 'Projet'}</strong>
        <button className="link" onClick={props.onClose} aria-label="Replier le panneau">⇥</button>
      </div>
      {item ? <ItemPanel key={item.id} {...props} item={item} /> : group ? <GroupPanel key={group.id} {...props} group={group} /> : <ProjectPanel {...props} />}
    </aside>
  );
}

function ProjectPanel({ project, run }: PropertiesPanelProps) {
  const dateField = (label: string, key: 'startDate' | 'endDate') => (
    <CommitField
      label={label}
      value={project[key] ? formatFr(project[key]!) : ''}
      placeholder="jj.mm.aaaa"
      onCommit={v => {
        if (!v.trim()) return run(cmd.updateProjectMeta({ [key]: undefined }));
        const d = parseFr(v);
        if (!d) return 'Date invalide (format jj.mm.aaaa).';
        const other = key === 'startDate' ? project.endDate : project.startDate;
        if (other && (key === 'startDate' ? d > other : d < other)) return 'La fin doit être après le début.';
        return run(cmd.updateProjectMeta({ [key]: d }));
      }}
    />
  );
  return (
    <div className="panel-body">
      <CommitField label="Nom du projet" value={project.name} onCommit={v => (v.trim() ? run(cmd.renameProject(v.trim())) : 'Le nom est obligatoire.')} />
      <CommitField label="Description" multiline value={project.description ?? ''} onCommit={v => run(cmd.updateProjectMeta({ description: v.trim() || undefined }))} />
      <div className="row">
        {dateField('Début du projet', 'startDate')}
        {dateField('Fin du projet', 'endDate')}
      </div>
      <p className="hint">Sélectionnez un élément du diagramme pour modifier ses propriétés.</p>
    </div>
  );
}

function GroupPanel({ project, group, run }: PropertiesPanelProps & { group: Group }) {
  const [confirm, setConfirm] = useState(false);
  const [target, setTarget] = useState<string>('');
  const siblings = project.groups.filter(g => g.axis === group.axis).sort((a, b) => a.order - b.order);
  const idx = siblings.findIndex(g => g.id === group.id);
  const swap = (j: number) => {
    const other = siblings[j];
    if (!other) return;
    run(cmd.batch('Réordonner', [cmd.updateGroup(group.id, { order: other.order }), cmd.updateGroup(other.id, { order: group.order })]));
  };
  const count = project.items.filter(i => (group.axis === 'phase' ? i.phaseId : i.lotId) === group.id).length;
  return (
    <div className="panel-body">
      <CommitField label="Nom" value={group.name} onCommit={v => (v.trim() ? run(cmd.updateGroup(group.id, { name: v.trim() })) : 'Le nom est obligatoire.')} />
      <label className="field">Couleur
        <span className="row">
          <input type="color" value={group.color ?? '#1f3a5f'} onChange={e => run(cmd.updateGroup(group.id, { color: e.target.value }))} />
          {group.color && <button onClick={() => run(cmd.updateGroup(group.id, { color: undefined }))}>Par défaut</button>}
        </span>
      </label>
      <div className="row">
        <button onClick={() => swap(idx - 1)} disabled={idx <= 0}>↑ Monter</button>
        <button onClick={() => swap(idx + 1)} disabled={idx >= siblings.length - 1}>↓ Descendre</button>
      </div>
      <button className="danger-text" onClick={() => setConfirm(true)}>Supprimer {group.axis === 'phase' ? 'la phase' : 'le lot'}</button>
      {confirm && (
        <div className="modal-backdrop" role="presentation" onClick={() => setConfirm(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Supprimer le groupe" onClick={e => e.stopPropagation()}>
            <h2>Supprimer « {group.name} » ?</h2>
            {count > 0 && (
              <label className="field">Déplacer ses {count} élément{count > 1 ? 's' : ''} vers
                <select value={target} onChange={e => setTarget(e.target.value)}>
                  <option value="">{group.axis === 'phase' ? 'Sans phase' : 'Sans lot'}</option>
                  {siblings.filter(g => g.id !== group.id).map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </label>
            )}
            <div className="modal-actions">
              <button onClick={() => setConfirm(false)}>Annuler</button>
              <button className="danger" onClick={() => { setConfirm(false); run(cmd.deleteGroup(group.id, target || null)); }}>Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ItemPanel(props: PropertiesPanelProps & { item: Item }) {
  const { project, item, run, cal } = props;
  const [convert, setConvert] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkError, setLinkError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const update = (changes: Partial<Activity> | Partial<Milestone>) => run(cmd.updateItem(item.id, changes));
  const phases = project.groups.filter(g => g.axis === 'phase').sort((a, b) => a.order - b.order);
  const lots = project.groups.filter(g => g.axis === 'lot').sort((a, b) => a.order - b.order);
  const hasChildren = project.items.some(i => i.kind === 'activity' && i.parentId === item.id);
  const warnings = itemWarnings(project, item, cal);

  const dateInput = (label: string, dv: DateValue | null, apply: (d: DateValue | null) => string | null) => (
    <CommitField
      label={label}
      placeholder="jj.mm.aaaa"
      value={dv ? formatFr(dv.precision === 'day' ? dv.date : label.startsWith('Fin') ? lastDay(dv) : dv.date) : ''}
      onCommit={v => {
        if (!v.trim()) return apply(null);
        const d = parseFr(v);
        if (!d) return 'Date invalide (format jj.mm.aaaa).';
        return apply(userDay(dv, d));
      }}
    />
  );

  const doConvert = () => {
    setConvert(false);
    const base = { id: item.id, name: item.name, links: item.links, comments: item.comments, order: item.order } as const;
    const extra = { description: item.description, phaseId: item.phaseId, lotId: item.lotId, owner: item.owner, status: item.status, color: item.color, sourceRef: item.sourceRef };
    const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
    let next: Item;
    if (item.kind === 'activity') {
      const date = item.end ? { ...item.end } : item.start ? { ...item.start } : null;
      next = { ...base, ...clean(extra), kind: 'milestone', date, major: false } as Milestone;
    } else {
      next = { ...base, ...clean(extra), kind: 'activity', start: item.date ? { ...item.date } : null, end: item.date ? { ...item.date } : null } as Activity;
    }
    run(cmd.replaceItem(next));
  };

  const addLink = () => {
    const url = linkUrl.trim();
    if (!isSafeUrl(url)) {
      setLinkError('Seuls les liens http et https sont acceptés.');
      return;
    }
    const err = update({ links: [...item.links, { id: createId(), url, ...(linkLabel.trim() ? { label: linkLabel.trim() } : {}) }] });
    setLinkError(err);
    if (!err) { setLinkUrl(''); setLinkLabel(''); }
  };

  const firm = item.kind === 'milestone' ? item.date?.certainty === 'firm' : (item.start ?? item.end)?.certainty === 'firm';
  const setFirm = (on: boolean) => {
    const c: DateValue['certainty'] = on ? 'firm' : 'estimated';
    if (item.kind === 'milestone') return item.date ? update({ date: { ...item.date, certainty: c } }) : null;
    return update({ start: item.start ? { ...item.start, certainty: c } : null, end: item.end ? { ...item.end, certainty: c } : null });
  };

  return (
    <div className="panel-body">
      <CommitField label="Nom" value={item.name} onCommit={v => (v.trim() ? update({ name: v.trim() }) : 'Le nom est obligatoire.')} />
      <CommitField label="Description" multiline value={item.description ?? ''} onCommit={v => update({ description: v.trim() || undefined })} />
      <div className="row">
        <span className="muted">Type : {item.kind === 'milestone' ? 'jalon' : 'activité'}</span>
        <button onClick={() => (hasChildren ? undefined : setConvert(true))} disabled={hasChildren}
          title={hasChildren ? 'Une activité avec des sous-activités ne peut pas devenir un jalon.' : undefined}>
          {item.kind === 'milestone' ? 'Convertir en activité' : 'Convertir en jalon'}
        </button>
      </div>

      <Section title="Dates">
        {item.kind === 'activity' ? (
          <>
            <div className="row">
              {dateInput('Début', item.start, dv => {
                const end = item.end ? lastDay(item.end) : null;
                if (dv && end && end < dv.date) return 'La fin doit être après le début.';
                return update({ start: dv });
              })}
              {dateInput('Fin', item.end, dv => {
                if (dv && item.start && dv.date < item.start.date) return 'La fin doit être après le début.';
                return update({ end: dv });
              })}
            </div>
            <CommitField
              label="Durée (j. ouvrés)"
              inputMode="numeric"
              value={durationOf(item, cal)?.toString() ?? ''}
              onCommit={v => {
                const n = Number(v);
                if (!item.start) return "Saisissez d'abord une date de début.";
                if (!Number.isInteger(n) || n < 1) return 'La durée doit être un nombre entier de jours ouvrés (au moins 1).';
                if (n > MAX_DURATION_DAYS) return 'La durée doit être d’au plus 10 000 jours ouvrés.';
                return run(cmd.replaceItem(setDuration(item, n, cal)));
              }}
            />
            {(item.start || item.end) && <p className="muted small">Début : {describeDate(item.start)}<br />Fin : {describeDate(item.end)}</p>}
            {item.durationHint && <p className="muted small">Durée indiquée dans le texte : {item.durationHint} j. ouvrés</p>}
          </>
        ) : (
          <>
            {dateInput('Date', item.date, dv => update({ date: dv }))}
            {item.date && <p className="muted small">{describeDate(item.date)}{item.date.precision !== 'day' && item.date.rangeEnd ? ` (${formatFr(item.date.date)} – ${formatFr(item.date.rangeEnd)})` : ''}</p>}
          </>
        )}
        {item.notes && <p className="muted small note-text">{item.notes}</p>}
        {(item.kind === 'milestone' ? item.date : item.start || item.end) && (
          <label className="check"><input type="checkbox" checked={!!firm} onChange={e => setFirm(e.target.checked)} /> Date ferme</label>
        )}
      </Section>

      <Section title="Organisation">
        <label className="field">Phase
          <select value={item.phaseId ?? ''} onChange={e => update({ phaseId: e.target.value || undefined })}>
            <option value="">Sans phase</option>
            {phases.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        <label className="field">Lot
          <select value={item.lotId ?? ''} onChange={e => update({ lotId: e.target.value || undefined })}>
            <option value="">Sans lot</option>
            {lots.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </label>
        {item.kind === 'activity' && (
          <label className="field">Activité parente
            <select value={item.parentId ?? ''} disabled={hasChildren} onChange={e => update({ parentId: e.target.value || undefined })}>
              <option value="">Aucune</option>
              {project.items.filter(i => i.kind === 'activity' && !i.parentId && i.id !== item.id).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </label>
        )}
        <CommitField label="Responsable" value={item.owner ?? ''} onCommit={v => update({ owner: v.trim() || undefined })} />
        <label className="field">Statut
          <select value={item.status ?? ''} onChange={e => update({ status: (e.target.value || undefined) as Status | undefined })}>
            <option value="">—</option>
            {(Object.keys(STATUS_LABELS) as Status[]).map(s => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        {item.kind === 'activity' && (
          <label className="field">Priorité
            <select value={item.priority ?? ''} onChange={e => update({ priority: (e.target.value || undefined) as Priority | undefined })}>
              <option value="">—</option>
              {(Object.keys(PRIORITY_LABELS) as Priority[]).map(s => <option key={s} value={s}>{PRIORITY_LABELS[s]}</option>)}
            </select>
          </label>
        )}
        {item.kind === 'milestone' && (
          <>
            <CommitField label="Catégorie" value={item.category ?? ''} onCommit={v => update({ category: v.trim() || undefined })} />
            <label className="check"><input type="checkbox" checked={item.major} onChange={e => update({ major: e.target.checked })} /> Jalon majeur</label>
            <label className="field">Forme
              <select value={item.shape ?? 'diamond'} onChange={e => update({ shape: e.target.value as Milestone['shape'] })}>
                <option value="diamond">Losange</option><option value="flag">Drapeau</option><option value="star">Étoile</option><option value="circle">Cercle</option>
              </select>
            </label>
          </>
        )}
        <label className="field">Couleur
          <span className="row">
            <input type="color" aria-label="Couleur de l'élément" value={item.color ?? '#1f3a5f'} onChange={e => update({ color: e.target.value })} />
            {item.color && <button onClick={() => update({ color: undefined })}>Par défaut</button>}
          </span>
        </label>
      </Section>

      <Section title="Liens">
        <ul className="plain">
          {item.links.map(l => (
            <li key={l.id}>
              <a href={l.url} target="_blank" rel="noopener noreferrer">{l.label || l.url}</a>{' '}
              <button className="link" aria-label={`Retirer le lien ${l.label || l.url}`} onClick={() => update({ links: item.links.filter(x => x.id !== l.id) })}>✕</button>
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={e => { e.preventDefault(); addLink(); }}>
          <input aria-label="Adresse du lien" placeholder="https://…" value={linkUrl} onChange={e => { setLinkUrl(e.target.value); setLinkError(null); }} />
          <input aria-label="Libellé du lien" placeholder="Libellé (facultatif)" value={linkLabel} onChange={e => setLinkLabel(e.target.value)} />
          <button type="submit">Ajouter le lien</button>
          {linkError && <span className="error" role="alert">{linkError}</span>}
        </form>
      </Section>

      <Section title="Commentaires">
        <ul className="plain">
          {item.comments.map(c => (
            <li key={c.id} className="comment">
              <span className="muted small">{new Date(c.createdAt).toLocaleString('fr-CH')}</span>
              <span>{c.text}</span>
              <button className="link" aria-label="Supprimer le commentaire" onClick={() => update({ comments: item.comments.filter(x => x.id !== c.id) })}>✕</button>
            </li>
          ))}
        </ul>
        <form className="stack" onSubmit={e => {
          e.preventDefault();
          if (!comment.trim()) return;
          if (!update({ comments: [...item.comments, { id: createId(), text: comment.trim(), createdAt: new Date().toISOString() }] })) setComment('');
        }}>
          <textarea aria-label="Nouveau commentaire" rows={2} value={comment} onChange={e => setComment(e.target.value)} />
          <button type="submit">Ajouter le commentaire</button>
        </form>
      </Section>

      {props.extraItemSections?.(item)}

      {warnings.length > 0 && (
        <Section title="Avertissements">
          <ul className="plain warn">{warnings.map((w, i) => <li key={i}>⚠ {w}</li>)}</ul>
        </Section>
      )}

      <div className="row">
        <button onClick={() => run(cmd.duplicateItem(item.id, createId()))}>Dupliquer</button>
        <button className="danger-text" onClick={() => props.onRequestDelete([item.id])}>Supprimer</button>
      </div>

      {convert && (
        <ConfirmDialog
          title={item.kind === 'milestone' ? 'Convertir en activité ?' : 'Convertir en jalon ?'}
          message={item.kind === 'milestone'
            ? 'Le jalon devient une activité d’un jour à sa date.'
            : `L’activité devient un jalon placé à sa date de fin${itemBounds(item) ? '' : ' (sans date pour l’instant)'}.`}
          confirmLabel="Convertir"
          onConfirm={doConvert}
          onCancel={() => setConvert(false)}
        />
      )}
    </div>
  );
}
