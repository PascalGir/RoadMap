/** Vue Chronologie (spec §8.2) : frise horizontale, événements alternés, activités longues en segments. */
import type { WorkCalendar } from '../../domain/calendar';
import { addDays, addUnits, diffDays, formatFr, parts, startOfUnit, type ISODate } from '../../domain/dates';
import { activitySpan, durationOf, milestoneDate } from '../../domain/edit';
import { type Group, type Item, type Project, type ViewSettings } from '../../domain/model';
import type { Scene, Shape } from '../scene';
import { milestoneIcon } from '../themes';
import type { ThemeTokens } from '../themes/tokens';
import type { TimeScale } from '../timescale';

export const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const LEVEL_H = 46;
const BOX_H = 36;
const SEG_H = 22;
const SEG_GAP = 6;
const BAND_LABEL_H = 26;

export function itemColor(p: Project, it: Item, theme: ThemeTokens): string {
  if (it.color) return it.color;
  const phases = p.groups.filter(g => g.axis === 'phase').sort((a, b) => a.order - b.order);
  const g: Group | undefined = p.groups.find(x => x.id === it.phaseId) ?? p.groups.find(x => x.id === it.lotId);
  if (g?.color) return g.color;
  const idx = phases.findIndex(x => x.id === it.phaseId);
  if (theme.colorByPhase && idx >= 0) return theme.phasePalette[idx % theme.phasePalette.length];
  return it.kind === 'milestone' ? theme.colors.milestone : theme.colors.bar;
}

export function boxWidth(label: string, dateLabel: string, fontSize: number): number {
  return Math.max(label.length, dateLabel.length) * fontSize * 0.6 + 20;
}

function dateLabelOf(it: Item, span: { start: ISODate; end: ISODate }): string {
  const dv = it.kind === 'milestone' ? it.date : it.start;
  const est = dv?.certainty === 'estimated' ? ' (estimé)' : '';
  if (it.kind === 'milestone' && it.date && it.date.precision !== 'day' && it.date.rangeEnd) {
    return `${formatFr(it.date.date)} – ${formatFr(it.date.rangeEnd)}${est}`;
  }
  if (span.start === span.end) return formatFr(span.start) + est;
  return `${formatFr(span.start).slice(0, 5)} – ${formatFr(span.end)}${est}`;
}

/** Bandes de périodes : mois si la plage tient en 9 mois, sinon trimestres. */
export function periodBands(start: ISODate, end: ISODate): { from: ISODate; to: ISODate; label: string }[] {
  const unit = diffDays(start, end) <= 275 ? 'month' : 'quarter';
  const out: { from: ISODate; to: ISODate; label: string }[] = [];
  let cur = startOfUnit(start, unit);
  let lastYear = -1;
  for (let guard = 0; cur <= end && guard < 400; guard++) {
    const next = addUnits(cur, unit, 1);
    const { y, m } = parts(cur);
    const base = unit === 'month' ? MONTHS_FR[m - 1] : `T${Math.floor((m - 1) / 3) + 1}`;
    out.push({ from: cur, to: addDays(next, -1), label: y !== lastYear ? `${base} ${y}` : base });
    lastYear = y;
    cur = next;
  }
  return out;
}

export function layoutTimeline(
  p: Project, _s: ViewSettings, ts: TimeScale, cal: WorkCalendar, theme: ThemeTokens,
  range: { start: ISODate; end: ISODate }, today: ISODate,
): { scene: Scene; empty: boolean } {
  const width = Math.max(ts.dateToX(range.end) + ts.pxPerDay, 1);
  const fs = theme.fontSize;

  type Ev = { it: Item; x: number; w: number; label: string; dateLabel: string; date: ISODate };
  const events: Ev[] = [];
  const segs: { it: Item; x: number; w: number }[] = [];
  for (const it of p.items) {
    if (it.kind === 'milestone') {
      const d = milestoneDate(it);
      if (!d) continue;
      events.push({ it, x: ts.dateToX(d) + ts.pxPerDay / 2, w: 0, label: it.name, dateLabel: dateLabelOf(it, { start: d, end: d }), date: d });
    } else {
      if (p.items.some(c => c.kind === 'activity' && c.parentId === it.id)) continue; // les sous-activités suffisent
      const span = activitySpan(it);
      if (!span) continue;
      const wd = durationOf(it, cal) ?? 0;
      if (wd > 10) {
        segs.push({ it, x: ts.dateToX(span.start), w: ts.widthOf(span.start, span.end) });
      } else {
        const mid = addDays(span.start, Math.floor(diffDays(span.start, span.end) / 2));
        events.push({ it, x: ts.dateToX(mid) + ts.pxPerDay / 2, w: 0, label: it.name, dateLabel: dateLabelOf(it, span), date: span.end });
      }
    }
  }
  for (const e of events) e.w = Math.min(boxWidth((theme.milestoneStyle === 'card' ? '   ' : '') + e.label, e.dateLabel, fs), width);
  events.sort((a, b) => a.x - b.x);
  segs.sort((a, b) => a.x - b.x);

  // Niveaux par côté : un événement descend d'un niveau tant que sa boîte chevauche une boîte déjà placée.
  const sides: { x0: number; x1: number }[][][] = [[], []];
  const placed = events.map((e, i) => {
    const side = i % 2; // 0 = au-dessus, 1 = au-dessous
    const bx = Math.max(e.w / 2, Math.min(width - e.w / 2, e.x));
    const x0 = bx - e.w / 2 - 4, x1 = bx + e.w / 2 + 4;
    let level = 0;
    while ((sides[side][level] ?? []).some(b => x0 < b.x1 && b.x0 < x1)) level++;
    (sides[side][level] ??= []).push({ x0, x1 });
    return { e, side, level, bx };
  });
  const aboveLevels = sides[0].length;
  const belowLevels = sides[1].length;

  // Segments empilés sans chevauchement, juste sous l'axe.
  const lanes: number[] = [];
  const segLane = segs.map(sg => {
    let lane = lanes.findIndex(end => end <= sg.x - 2);
    if (lane < 0) { lane = lanes.length; lanes.push(0); }
    lanes[lane] = sg.x + sg.w;
    return lane;
  });

  const axisY = BAND_LABEL_H + 16 + aboveLevels * LEVEL_H + 8;
  const segTop = axisY + 18;
  const belowStart = segTop + lanes.length * (SEG_H + SEG_GAP) + 14;
  const height = Math.max(axisY + 60, belowStart + belowLevels * LEVEL_H + 10);

  const shapes: Shape[] = [];
  periodBands(range.start, range.end).forEach((b, i) => {
    const x = Math.max(0, ts.dateToX(b.from));
    shapes.push({ kind: 'band', x, w: ts.dateToX(b.to) + ts.pxPerDay - x, y: 0, h: height, label: b.label, alt: i % 2 === 0 });
  });
  shapes.push({ kind: 'axis', y: axisY, x1: 0, x2: width });
  if (today >= range.start && today <= range.end) shapes.push({ kind: 'todayLine', x: ts.dateToX(today) + ts.pxPerDay / 2 });

  segs.forEach((sg, i) => {
    const it = sg.it as Extract<Item, { kind: 'activity' }>;
    shapes.push({
      kind: 'segment', id: it.id, x: sg.x, w: sg.w, y: segTop + segLane[i] * (SEG_H + SEG_GAP), h: SEG_H, label: it.name,
      color: itemColor(p, it, theme), estimated: it.start?.certainty === 'estimated' || it.end?.certainty === 'estimated', handles: ['move-x'],
    });
  });

  const soon = addDays(today, 30);
  for (const { e, side, level, bx } of placed) {
    const y = side === 0 ? axisY - 30 - level * LEVEL_H : belowStart + BOX_H / 2 + level * LEVEL_H;
    const dv = e.it.kind === 'milestone' ? e.it.date : e.it.start;
    shapes.push({
      kind: 'event', id: e.it.id, x: e.x, ...(bx !== e.x ? { boxX: bx } : {}), y, w: e.w, axisY, label: e.label, dateLabel: e.dateLabel,
      color: itemColor(p, e.it, theme), isMilestone: e.it.kind === 'milestone',
      highlight: e.date > today && e.date <= soon, estimated: dv?.certainty === 'estimated', handles: ['move-x'],
      ...(theme.milestoneStyle === 'card' && e.it.kind === 'milestone' ? { icon: milestoneIcon(e.it.name, e.it.category) } : {}),
    });
  }

  const empty = events.length === 0 && segs.length === 0;
  return { scene: { width, height, headerHeight: 0, shapes }, empty };
}

