import type { WorkCalendar } from '../../domain/calendar';
import { addDays, type ISODate } from '../../domain/dates';
import { violatedDependencies } from '../../domain/dependencies';
import { activitySpan, milestoneDate, nonWorkingWarning } from '../../domain/edit';
import type { Activity, Group, ID, Item, Project, ViewSettings } from '../../domain/model';
import type { Handle, Scene, Shape } from '../scene';
import { milestoneIcon } from '../themes';
import type { ThemeTokens } from '../themes/tokens';
import type { TimeScale } from '../timescale';

export interface GanttRow {
  y: number; h: number;
  kind: 'group' | 'item';
  groupId: ID | null;
  itemId?: ID;
  depth: number;
  label: string;
}

export interface GanttLayout { scene: Scene; rows: GanttRow[]; unplanned: ID[] }

export const HEADER_ROW = 22;

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;

function isPlanned(it: Item, childrenOf: Map<ID, Activity[]>): boolean {
  if (it.kind === 'milestone') return milestoneDate(it) !== null;
  if (activitySpan(it)) return true;
  return (childrenOf.get(it.id) ?? []).some(c => activitySpan(c) !== null);
}

function summarySpan(a: Activity, children: Activity[]): { start: ISODate; end: ISODate } | null {
  const spans = [activitySpan(a), ...children.map(activitySpan)].filter((x): x is { start: ISODate; end: ISODate } => !!x);
  if (!spans.length) return null;
  return {
    start: spans.reduce((m, s) => (s.start < m ? s.start : m), spans[0].start),
    end: spans.reduce((m, s) => (s.end > m ? s.end : m), spans[0].end),
  };
}

export function layoutGantt(
  p: Project, s: ViewSettings, ts: TimeScale, cal: WorkCalendar, theme: ThemeTokens,
  range: { start: ISODate; end: ISODate }, today: ISODate,
): GanttLayout {
  const headerHeight = 2 * HEADER_ROW;
  const rowH = theme.rowHeight;
  const width = Math.max(ts.dateToX(range.end) + ts.pxPerDay, 1);
  const shapes: Shape[] = [];
  const rows: GanttRow[] = [];
  const unplanned: ID[] = [];

  const childrenOf = new Map<ID, Activity[]>();
  for (const it of p.items) {
    if (it.kind === 'activity' && it.parentId) childrenOf.set(it.parentId, [...(childrenOf.get(it.parentId) ?? []), it]);
  }
  for (const list of childrenOf.values()) list.sort(byOrder);

  for (const it of p.items) if (!isPlanned(it, childrenOf)) unplanned.push(it.id);
  const unplannedSet = new Set(unplanned);

  const key = s.groupBy === 'lot' ? 'lotId' : 'phaseId';
  const axisGroups: Group[] = s.groupBy === 'none' ? [] : p.groups.filter(g => g.axis === s.groupBy).sort(byOrder);
  const groupById = new Map(p.groups.map(g => [g.id, g]));
  const topLevel = p.items.filter(i => !(i.kind === 'activity' && i.parentId)).map((it, idx) => ({ it, idx }));
  const sortedTop = (list: { it: Item; idx: number }[]) =>
    list.sort((a, b) => a.it.order - b.it.order || a.idx - b.idx).map(x => x.it);

  let y = headerHeight;
  const itemRow = new Map<ID, GanttRow>();
  const pushItem = (it: Item, groupId: ID | null, depth: number) => {
    if (unplannedSet.has(it.id)) return;
    const r: GanttRow = { y, h: rowH, kind: 'item', groupId, itemId: it.id, depth, label: it.name };
    rows.push(r);
    itemRow.set(it.id, r);
    y += rowH;
    if (it.kind === 'activity') for (const c of childrenOf.get(it.id) ?? []) pushItem(c, groupId, depth + 1);
  };

  if (s.groupBy === 'none') {
    for (const it of sortedTop(topLevel)) pushItem(it, null, 0);
  } else {
    const known = new Set(axisGroups.map(g => g.id));
    const sections: { id: ID | null; label: string; items: Item[] }[] = axisGroups.map(g => ({
      id: g.id, label: g.name, items: sortedTop(topLevel.filter(x => x.it[key] === g.id)),
    }));
    const orphans = sortedTop(topLevel.filter(x => !x.it[key] || !known.has(x.it[key]!)));
    if (orphans.some(o => !unplannedSet.has(o.id))) {
      sections.push({ id: null, label: s.groupBy === 'lot' ? 'Sans lot' : 'Sans phase', items: orphans });
    }
    for (const sec of sections) {
      rows.push({ y, h: rowH, kind: 'group', groupId: sec.id, depth: 0, label: sec.label });
      y += rowH;
      for (const it of sec.items) pushItem(it, sec.id, 0);
    }
  }
  const height = Math.max(y, headerHeight + rowH);

  // Fonds de lignes.
  for (const r of rows) {
    shapes.push({ kind: 'lane', id: r.itemId ?? `group-${r.groupId ?? 'none'}`, y: r.y, h: r.h, label: r.label, groupId: r.groupId, depth: r.depth, isGroup: r.kind === 'group' });
  }

  // Jours non ouvrés (échelles fines uniquement).
  if (s.scale === 'day' || s.scale === 'week') {
    for (let d = range.start; d <= range.end; d = addDays(d, 1)) {
      const label = cal.nonWorkingLabel(d);
      if (label) shapes.push({ kind: 'nonWorking', x: ts.dateToX(d), w: ts.pxPerDay, label });
    }
  }

  // Graduations et en-têtes.
  const { major, minor } = ts.ticks(range.start, range.end);
  const headerTicks = (ticks: typeof major, level: 0 | 1) =>
    ticks.forEach((t, i) => {
      const nextX = i + 1 < ticks.length ? ticks[i + 1].x : width;
      const x = Math.max(0, t.x);
      shapes.push({ kind: 'header', x, y: level === 0 ? 0 : HEADER_ROW, w: nextX - x, label: t.label, level });
    });
  for (const t of minor) shapes.push({ kind: 'gridLine', x: t.x, major: false });
  for (const t of major) shapes.push({ kind: 'gridLine', x: t.x, major: true });
  headerTicks(major, 0);
  headerTicks(minor, 1);

  if (today >= range.start && today <= range.end) shapes.push({ kind: 'todayLine', x: ts.dateToX(today) + ts.pxPerDay / 2 });

  // Éléments.
  const phaseIndex = new Map(p.groups.filter(g => g.axis === 'phase').sort(byOrder).map((g, i) => [g.id, i]));
  const colorOf = (it: Item, fallback: string) => {
    if (it.color) return it.color;
    const gid = it[key] ?? it.phaseId ?? it.lotId;
    const g = gid ? groupById.get(gid) : undefined;
    if (g?.color) return g.color;
    if (theme.colorByPhase && it.phaseId && phaseIndex.has(it.phaseId)) return theme.phasePalette[phaseIndex.get(it.phaseId)! % theme.phasePalette.length];
    return fallback;
  };
  const anchors = new Map<ID, { x0: number; x1: number; y: number }>();
  for (const it of p.items) {
    const r = itemRow.get(it.id);
    if (!r) continue;
    if (it.kind === 'milestone') {
      const dv = it.date!;
      const d = milestoneDate(it)!;
      const x = ts.dateToX(d) + ts.pxPerDay / 2;
      const handles: Handle[] = s.groupBy === 'none' ? ['move-x'] : ['move-x', 'move-y'];
      shapes.push({
        kind: 'milestone', id: it.id, x, y: r.y + r.h / 2, size: theme.milestoneSize, label: it.name,
        color: colorOf(it, theme.colors.milestone), shape: it.shape ?? 'diamond', estimated: dv.certainty === 'estimated',
        rangeX: dv.precision !== 'day' && dv.rangeEnd ? [ts.dateToX(dv.date), ts.dateToX(dv.rangeEnd) + ts.pxPerDay] : undefined,
        warning: nonWorkingWarning(it, cal), handles,
        ...(theme.milestoneStyle === 'card' ? { icon: milestoneIcon(it.name, it.category) } : {}),
      });
      anchors.set(it.id, { x0: x, x1: x, y: r.y + r.h / 2 });
    } else {
      const children = childrenOf.get(it.id) ?? [];
      const isSummary = children.some(c => activitySpan(c) !== null);
      const span = isSummary ? summarySpan(it, children) : activitySpan(it);
      if (!span) continue;
      const x = ts.dateToX(span.start);
      const w = ts.widthOf(span.start, span.end);
      const handles: Handle[] = isSummary ? [] : s.groupBy === 'none' || it.parentId ? ['move-x', 'resize-start', 'resize-end'] : ['move-x', 'move-y', 'resize-start', 'resize-end'];
      shapes.push({
        kind: 'bar', id: it.id, x, y: r.y + (r.h - theme.barHeight) / 2, w, h: theme.barHeight, label: it.name,
        color: colorOf(it, theme.colors.bar),
        estimated: !isSummary && (it.start?.certainty === 'estimated' || it.end?.certainty === 'estimated'),
        summary: isSummary, warning: isSummary ? null : nonWorkingWarning(it, cal), handles,
      });
      anchors.set(it.id, { x0: x, x1: x + w, y: r.y + r.h / 2 });
    }
  }

  // Dépendances.
  const violated = new Set(violatedDependencies(p));
  for (const d of p.dependencies) {
    const a = anchors.get(d.fromId);
    const b = anchors.get(d.toId);
    if (!a || !b) continue;
    const fromX = d.type === 'FS' || d.type === 'FF' ? a.x1 : a.x0;
    const toX = d.type === 'FS' || d.type === 'SS' ? b.x0 : b.x1;
    const out = fromX + (d.type === 'SS' || d.type === 'SF' ? -8 : 8);
    shapes.push({ kind: 'dependencyArrow', id: d.id, violated: violated.has(d.id), points: [[fromX, a.y], [out, a.y], [out, b.y], [toX, b.y]] });
  }

  return { scene: { width, height, headerHeight, shapes }, rows, unplanned };
}

export function rowAtY(layout: GanttLayout, y: number): GanttRow | null {
  return layout.rows.find(r => y >= r.y && y < r.y + r.h) ?? null;
}
