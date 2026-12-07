import { useState } from 'react';
import { createId, type Item, type Project } from '../../domain/model';
import { cmd, type Command } from '../../state/commands';

export interface DependenciesSectionProps { project: Project; item: Item; run(c: Command): string | null }

/** Dépendances fin → début (spec §4 : seul type proposé dans l'interface en phase 1). */
export function DependenciesSection({ project, item, run }: DependenciesSectionProps) {
  const [error, setError] = useState<string | null>(null);
  const byId = new Map(project.items.map(i => [i.id, i]));
  const succ = project.dependencies.filter(d => d.fromId === item.id);
  const pred = project.dependencies.filter(d => d.toId === item.id);
  const candidates = project.items.filter(i => i.id !== item.id && !succ.some(d => d.toId === i.id));

  const add = (toId: string) => {
    if (!toId) return;
    setError(run(cmd.addDependency({ id: createId(), fromId: item.id, toId, type: 'FS', origin: 'user' })));
  };

  const line = (depId: string, otherId: string) => {
    const name = byId.get(otherId)?.name ?? '?';
    return (
      <li key={depId}>
        <span>{name}</span>{' '}
        <button className="link" aria-label={`Retirer la dépendance avec ${name}`} onClick={() => setError(run(cmd.deleteDependency(depId)))}>✕</button>
      </li>
    );
  };

  return (
    <section className="panel-section">
      <h4>Dépendances</h4>
      {pred.length > 0 && (<><span className="muted small">Suit (fin → début) :</span><ul className="plain">{pred.map(d => line(d.id, d.fromId))}</ul></>)}
      {succ.length > 0 && (<><span className="muted small">Précède (fin → début) :</span><ul className="plain">{succ.map(d => line(d.id, d.toId))}</ul></>)}
      <label className="field">Ajouter un successeur
        <select value="" onChange={e => add(e.target.value)}>
          <option value="">Choisir un élément…</option>
          {candidates.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
      </label>
      {error && <span className="error" role="alert">{error}</span>}
    </section>
  );
}
