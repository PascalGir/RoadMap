/**
 * Manipulation directe sur le diagramme (spec §5.4) :
 * aperçu pendant le glisser, une seule commande au relâchement.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import type { WorkCalendar } from '../../../domain/calendar';
import { addDays, diffDays, formatFr } from '../../../domain/dates';
import {
  activitySpan, durationOf, milestoneDate, moveActivity, moveMilestone, nonWorkingWarning, resizeActivity, type SnapUnit,
} from '../../../domain/edit';
import type { ID, Item, ViewSettings } from '../../../domain/model';
import { cmd, type Command } from '../../../state/commands';
import { rowAtY, type GanttLayout } from '../../../view/gantt/layoutGantt';
import type { Handle } from '../../../view/scene';
import type { TimeScale } from '../../../view/timescale';

export type DragKind = 'move' | 'resize-start' | 'resize-end';

export interface DragPreview {
  id: ID;
  /** Élément déplacé (null pour une bande de phase). */
  item: Item | null;
  /** Éléments déplacés ensemble (bande de phase). */
  items?: Item[];
  /** undefined : pas de changement de groupe ; null : groupe implicite (« Sans phase »). */
  targetGroupId?: ID | null;
  tooltip: string;
  x: number;
  y: number;
}

export interface DragControllerOptions {
  getScale(): TimeScale;
  getLayout(): GanttLayout;
  getItem(id: ID): Item | undefined;
  /** Éléments d'un groupe (bande de phase de la vue Exécutive), ou undefined si l'id n'est pas un groupe. */
  getGroupItems?(id: ID): Item[] | undefined;
  cal: WorkCalendar;
  snap: SnapUnit;
  groupBy: ViewSettings['groupBy'];
  onCommit(c: Command, meta?: { groupCount: number }): void;
  onSelect(id: ID): void;
  onPreview(p: DragPreview | null): void;
}

export const DRAG_THRESHOLD = 3;

function tooltipFor(item: Item, cal: WorkCalendar): string {
  const warn = nonWorkingWarning(item, cal);
  let base: string;
  if (item.kind === 'milestone') {
    const d = milestoneDate(item);
    base = d ? formatFr(d) : '';
  } else {
    const s = activitySpan(item);
    base = s ? `${formatFr(s.start)} → ${formatFr(s.end)} · ${durationOf(item, cal)} j. ouvrés` : '';
  }
  return warn ? `${base} · ⚠ ${warn}` : base;
}

export function createDragController(o: DragControllerOptions) {
  let session: {
    id: ID; handle: Handle | 'body'; x0: number; y0: number; original: Item | null; group: Item[] | null; dragging: boolean; preview: DragPreview | null;
  } | null = null;

  const shift = (it: Item, dd: number, snap: SnapUnit): Item => {
    if (dd === 0) return it;
    if (it.kind === 'milestone') {
      const d = milestoneDate(it);
      return d ? moveMilestone(it, addDays(d, dd), o.cal, snap) : it;
    }
    const span = activitySpan(it);
    return span ? moveActivity(it, addDays(span.start, dd), o.cal, snap) : it;
  };

  const key = o.groupBy === 'lot' ? 'lotId' : 'phaseId';

  const compute = (x: number, y: number, alt: boolean): DragPreview | null => {
    if (!session) return null;
    const ts = o.getScale();
    const snap: SnapUnit = alt ? 'off' : o.snap;
    const dd = diffDays(ts.xToDate(session.x0), ts.xToDate(x));
    if (session.group) {
      const items = session.group.map(i => shift(i, dd, snap));
      const sign = dd > 0 ? '+' : '';
      return { id: session.id, item: null, items, tooltip: `Décalage de la phase : ${sign}${dd} j (${items.length} élément${items.length > 1 ? 's' : ''})`, x, y };
    }
    const it = session.original!;
    let item: Item = it;
    if (it.kind === 'milestone') {
      const d = milestoneDate(it);
      if (d && dd !== 0) item = moveMilestone(it, addDays(d, dd), o.cal, snap);
    } else {
      const span = activitySpan(it);
      if (span && dd !== 0) {
        if (session.handle === 'resize-start') item = resizeActivity(it, 'start', addDays(span.start, dd), o.cal, snap);
        else if (session.handle === 'resize-end') item = resizeActivity(it, 'end', addDays(span.end, dd), o.cal, snap);
        else item = moveActivity(it, addDays(span.start, dd), o.cal, snap);
      }
    }
    let targetGroupId: ID | null | undefined;
    const canMoveY = session.handle === 'body' && o.groupBy !== 'none' && !(it.kind === 'activity' && it.parentId);
    const layout = o.getLayout();
    if (canMoveY) {
      const rowH = layout.rows[0]?.h ?? 32;
      if (Math.abs(y - session.y0) >= rowH / 2) {
        const row = rowAtY(layout, y);
        if (row && (row.groupId ?? null) !== (it[key] ?? null)) targetGroupId = row.groupId;
      }
    }
    return { id: it.id, item, targetGroupId, tooltip: tooltipFor(item, o.cal), x, y };
  };

  return {
    pointerDown(id: ID, handle: Handle | 'body', x: number, y: number) {
      const original = o.getItem(id);
      const group = original ? null : o.getGroupItems?.(id) ?? null;
      if (!original && !group) return;
      session = { id, handle, x0: x, y0: y, original: original ?? null, group, dragging: false, preview: null };
    },
    pointerMove(x: number, y: number, alt: boolean) {
      if (!session) return;
      if (!session.dragging) {
        if (Math.abs(x - session.x0) < DRAG_THRESHOLD && Math.abs(y - session.y0) < DRAG_THRESHOLD) return;
        session.dragging = true;
      }
      session.preview = compute(x, y, alt);
      o.onPreview(session.preview);
    },
    pointerUp() {
      const s = session;
      session = null;
      if (!s) return;
      if (!s.dragging) {
        o.onSelect(s.id);
        return;
      }
      o.onPreview(null);
      const pr = s.preview;
      if (!pr) return;
      if (s.group && pr.items) {
        const changed = pr.items.filter((it, i) => JSON.stringify(it) !== JSON.stringify(s.group![i]));
        if (!changed.length) { o.onSelect(s.id); return; }
        o.onCommit(cmd.batch('Décaler la phase', changed.map(it => cmd.replaceItem(it))), { groupCount: changed.length });
        o.onSelect(s.id);
        return;
      }
      if (!pr.item) return;
      let next: Item = pr.item;
      if (pr.targetGroupId !== undefined) {
        const maxOrder = Math.max(-1, ...o.getLayout().rows.filter(r => r.kind === 'item' && r.groupId === pr.targetGroupId)
          .map(r => o.getItem(r.itemId!)?.order ?? 0));
        next = { ...next, order: maxOrder + 1 } as Item;
        if (pr.targetGroupId === null) {
          const copy = { ...next } as Record<string, unknown>;
          delete copy[key];
          next = copy as unknown as Item;
        } else {
          next = { ...next, [key]: pr.targetGroupId } as Item;
        }
      }
      if (JSON.stringify(next) === JSON.stringify(s.original!)) {
        o.onSelect(s.id);
        return;
      }
      o.onCommit(cmd.replaceItem(next));
      o.onSelect(s.id);
    },
    cancel() {
      if (session) o.onPreview(null);
      session = null;
    },
    isActive: () => session !== null,
  };
}

export type DragController = ReturnType<typeof createDragController>;

/**
 * Branche le contrôleur sur les événements du navigateur.
 * toScene convertit des coordonnées client en coordonnées de la scène SVG.
 */
export function useDragController(
  opts: Omit<DragControllerOptions, 'onPreview'>,
  toScene: (clientX: number, clientY: number) => { x: number; y: number },
) {
  const [preview, setPreview] = useState<DragPreview | null>(null);
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const toSceneRef = useRef(toScene);
  toSceneRef.current = toScene;

  const ctl = useMemo(
    () =>
      createDragController({
        getScale: () => optsRef.current.getScale(),
        getLayout: () => optsRef.current.getLayout(),
        getItem: id => optsRef.current.getItem(id),
        getGroupItems: id => optsRef.current.getGroupItems?.(id),
        get cal() { return optsRef.current.cal; },
        get snap() { return optsRef.current.snap; },
        get groupBy() { return optsRef.current.groupBy; },
        onCommit: (c, meta) => optsRef.current.onCommit(c, meta),
        onSelect: id => optsRef.current.onSelect(id),
        onPreview: setPreview,
      }),
    [],
  );

  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!ctl.isActive()) return;
      const p = toSceneRef.current(e.clientX, e.clientY);
      ctl.pointerMove(p.x, p.y, e.altKey);
    };
    const up = () => ctl.pointerUp();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && ctl.isActive()) { e.stopPropagation(); ctl.cancel(); } };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('keydown', key, true);
    };
  }, [ctl]);

  const onPointerDown = (e: React.PointerEvent, id: ID, handle: Handle | 'body') => {
    if (e.button !== 0) return;
    e.preventDefault();
    const p = toSceneRef.current(e.clientX, e.clientY);
    ctl.pointerDown(id, handle, p.x, p.y);
  };

  return { preview, onPointerDown, controller: ctl };
}
