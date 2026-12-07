import type { ID, Item } from '../../domain/model';
import { ITEM_DRAG_MIME } from './GanttCanvas';

export interface UnplannedTrayProps {
  items: Item[];
  selection: ID[];
  onSelect(id: ID): void;
}

export function UnplannedTray({ items, selection, onSelect }: UnplannedTrayProps) {
  if (items.length === 0) return null;
  return (
    <section className="tray" aria-label="Non planifié">
      <h3>Non planifié <span className="count">{items.length}</span></h3>
      <p className="hint">Glissez un élément sur le calendrier pour lui donner des dates.</p>
      <ul>
        {items.map(it => (
          <li
            key={it.id}
            draggable
            onDragStart={e => { e.dataTransfer.setData(ITEM_DRAG_MIME, it.id); e.dataTransfer.effectAllowed = 'move'; }}
            onClick={() => onSelect(it.id)}
            className={selection.includes(it.id) ? 'is-selected' : ''}
            data-unplanned={it.name}
          >
            <span className="kind">{it.kind === 'milestone' ? '◆' : '▭'}</span> {it.name}
          </li>
        ))}
      </ul>
    </section>
  );
}
