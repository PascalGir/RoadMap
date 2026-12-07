/**
 * Toute modification des données passe par une commande (spec §5.5).
 * Une commande = une fonction qui modifie un brouillon immer ; le store
 * en tire les patches pour Annuler/Rétablir.
 */
import { current, isDraft } from 'immer';
import type { CalendarConfig } from '../domain/calendar';
import { wouldCreateCycle } from '../domain/dependencies';
import type { Activity, Dependency, Group, ID, Item, Milestone, Project } from '../domain/model';

export interface Command {
  label: string;
  apply(draft: Project): void;
}

export class CommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommandError';
  }
}

function findItem(draft: Project, id: ID): Item {
  const it = draft.items.find(i => i.id === id);
  if (!it) throw new CommandError('Élément introuvable');
  return it;
}

function groupKey(axis: 'phase' | 'lot'): 'phaseId' | 'lotId' {
  return axis === 'phase' ? 'phaseId' : 'lotId';
}

function setOptional<T extends object, K extends keyof T>(obj: T, key: K, value: T[K] | undefined | null) {
  if (value === undefined || value === null || value === '') delete obj[key];
  else obj[key] = value;
}

export const cmd = {
  renameProject(name: string): Command {
    return { label: 'Renommer le projet', apply: d => { d.name = name; } };
  },

  updateProjectMeta(changes: Partial<Pick<Project, 'description' | 'startDate' | 'endDate'>>): Command {
    return {
      label: 'Modifier le projet',
      apply: d => {
        for (const k of Object.keys(changes) as (keyof typeof changes)[]) setOptional(d, k, changes[k]);
      },
    };
  },

  addItem(item: Item): Command {
    return { label: item.kind === 'milestone' ? 'Ajouter un jalon' : 'Ajouter une activité', apply: d => { d.items.push(item); } };
  },

  /** Les valeurs undefined/null/'' suppriment le champ facultatif correspondant. */
  updateItem(id: ID, changes: Partial<Activity> | Partial<Milestone>): Command {
    return {
      label: 'Modifier un élément',
      apply: d => {
        const it = findItem(d, id) as unknown as Record<string, unknown>;
        for (const [k, v] of Object.entries(changes)) {
          if (k === 'id' || k === 'kind') continue;
          if (v === undefined || v === '' || (v === null && k !== 'start' && k !== 'end' && k !== 'date')) delete it[k];
          else it[k] = v;
        }
      },
    };
  },

  replaceItem(item: Item): Command {
    return {
      label: 'Déplacer un élément',
      apply: d => {
        const i = d.items.findIndex(x => x.id === item.id);
        if (i < 0) throw new CommandError('Élément introuvable');
        d.items[i] = item;
      },
    };
  },

  deleteItems(ids: ID[]): Command {
    return {
      label: ids.length > 1 ? 'Supprimer des éléments' : 'Supprimer un élément',
      apply: d => {
        const gone = new Set(ids);
        for (const it of d.items) if (it.kind === 'activity' && it.parentId && gone.has(it.parentId)) gone.add(it.id);
        d.items = d.items.filter(i => !gone.has(i.id));
        d.dependencies = d.dependencies.filter(x => !gone.has(x.fromId) && !gone.has(x.toId));
      },
    };
  },

  duplicateItem(id: ID, newId: ID): Command {
    return {
      label: 'Dupliquer un élément',
      apply: d => {
        const src = findItem(d, id);
        const plain = isDraft(src) ? current(src) : src;
        const copy = { ...structuredClone(plain), id: newId, name: `${src.name} (copie)`, order: src.order + 1 } as Item;
        for (const it of d.items) if (it.order > src.order) it.order += 1;
        d.items.splice(d.items.indexOf(src) + 1, 0, copy);
      },
    };
  },

  reorderItem(id: ID, groupAxis: 'phase' | 'lot' | 'none', targetGroupId: ID | null, index: number): Command {
    return {
      label: 'Réorganiser',
      apply: d => {
        const it = findItem(d, id);
        if (groupAxis !== 'none') setOptional(it, groupKey(groupAxis), targetGroupId);
        const sameGroup = (x: Item) =>
          groupAxis === 'none' ? true : (x[groupKey(groupAxis)] ?? null) === (targetGroupId ?? null);
        const siblings = d.items
          .filter(x => x.id !== id && sameGroup(x))
          .sort((a, b) => a.order - b.order);
        siblings.splice(Math.max(0, Math.min(index, siblings.length)), 0, it);
        siblings.forEach((x, i) => { x.order = i; });
      },
    };
  },

  addGroup(group: Group): Command {
    return { label: group.axis === 'phase' ? 'Ajouter une phase' : 'Ajouter un lot', apply: d => { d.groups.push(group); } };
  },

  updateGroup(id: ID, changes: Partial<Omit<Group, 'id' | 'axis'>>): Command {
    return {
      label: 'Modifier un groupe',
      apply: d => {
        const g = d.groups.find(x => x.id === id);
        if (!g) throw new CommandError('Groupe introuvable');
        for (const k of Object.keys(changes) as (keyof typeof changes)[]) setOptional(g, k, changes[k] as never);
      },
    };
  },

  deleteGroup(id: ID, moveItemsTo: ID | null): Command {
    return {
      label: 'Supprimer un groupe',
      apply: d => {
        const g = d.groups.find(x => x.id === id);
        if (!g) throw new CommandError('Groupe introuvable');
        const key = groupKey(g.axis);
        for (const it of d.items) if (it[key] === id) setOptional(it, key, moveItemsTo);
        d.groups = d.groups.filter(x => x.id !== id);
      },
    };
  },

  addDependency(dep: Dependency): Command {
    return {
      label: 'Ajouter une dépendance',
      apply: d => {
        if (wouldCreateCycle(d.dependencies, dep.fromId, dep.toId)) throw new CommandError('Cette dépendance créerait une boucle');
        if (d.dependencies.some(x => x.fromId === dep.fromId && x.toId === dep.toId)) throw new CommandError('Cette dépendance existe déjà');
        d.dependencies.push(dep);
      },
    };
  },

  deleteDependency(id: ID): Command {
    return { label: 'Supprimer une dépendance', apply: d => { d.dependencies = d.dependencies.filter(x => x.id !== id); } };
  },

  updateCalendar(cfg: CalendarConfig): Command {
    return { label: 'Modifier le calendrier', apply: d => { d.calendar = structuredClone(cfg); } };
  },

  /** Plusieurs commandes en une seule entrée d'historique. */
  batch(label: string, commands: Command[]): Command {
    return { label, apply: d => { for (const c of commands) c.apply(d); } };
  },
};
