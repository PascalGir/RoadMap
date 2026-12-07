import { lastDay, type Dependency, type ID, type Item, type Project } from './model';
import type { ISODate } from './dates';

/** Vrai si ajouter fromId → toId fermerait une boucle (y compris fromId === toId). */
export function wouldCreateCycle(deps: Dependency[], fromId: ID, toId: ID): boolean {
  if (fromId === toId) return true;
  const next = new Map<ID, ID[]>();
  for (const d of deps) next.set(d.fromId, [...(next.get(d.fromId) ?? []), d.toId]);
  const seen = new Set<ID>();
  const stack = [toId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === fromId) return true;
    if (seen.has(cur)) continue;
    seen.add(cur);
    stack.push(...(next.get(cur) ?? []));
  }
  return false;
}

/** Bornes effectives d'un élément daté, ou null. */
export function itemBounds(item: Item): { start: ISODate; end: ISODate } | null {
  if (item.kind === 'milestone') {
    if (!item.date) return null;
    const d = lastDay(item.date);
    return { start: d, end: d };
  }
  if (!item.start || !item.end) return null;
  return { start: item.start.date, end: lastDay(item.end) };
}

/** Ids des dépendances dont la contrainte n'est pas respectée par les dates actuelles. */
export function violatedDependencies(p: Project): ID[] {
  const byId = new Map(p.items.map(i => [i.id, i]));
  const out: ID[] = [];
  for (const d of p.dependencies) {
    const a = byId.get(d.fromId);
    const b = byId.get(d.toId);
    if (!a || !b) continue;
    const A = itemBounds(a);
    const B = itemBounds(b);
    if (!A || !B) continue;
    const ok =
      d.type === 'FS' ? (a.kind === 'milestone' ? B.start >= A.end : B.start > A.end)
      : d.type === 'SS' ? B.start >= A.start
      : d.type === 'FF' ? B.end >= A.end
      : B.end >= A.start;
    if (!ok) out.push(d.id);
  }
  return out;
}
