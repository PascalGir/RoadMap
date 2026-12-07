import { createWorkCalendar } from '../../../src/domain/calendar';
import { addDays } from '../../../src/domain/dates';
import { newProject, newActivity, newMilestone, firmDay, defaultViewSettings, type Project } from '../../../src/domain/model';
import { createTimeScale } from '../../../src/view/timescale';
import { getTheme } from '../../../src/view/themes';
import { layoutTimeline } from '../../../src/view/timeline/layoutTimeline';
import type { Shape } from '../../../src/view/scene';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const run = (p: Project, range = { start: '2027-01-01', end: '2027-06-30' }, today = '2027-04-20') =>
  layoutTimeline(p, defaultViewSettings(), createTimeScale(range.start, 'month', 1), cal, getTheme('corporate'), range, today);
const of = <K extends Shape['kind']>(l: ReturnType<typeof run>, k: K) => l.scene.shapes.filter((x): x is Extract<Shape, { kind: K }> => x.kind === k);

it('projet sans date', () => {
  const p = newProject('P'); p.items.push(newActivity({ name: 'A' }));
  const l = run(p);
  expect(l.empty).toBe(true);
  expect([...of(l, 'event'), ...of(l, 'segment')]).toHaveLength(0);
});

it('alternance et pas de chevauchement', () => {
  const p = newProject('P');
  for (let i = 0; i < 8; i++) p.items.push(newMilestone({ name: `Jalon numéro ${i} très long`, date: firmDay(addDays('2027-05-03', i % 5)) }));
  const l = run(p);
  const ev = of(l, 'event');
  expect(ev).toHaveLength(8);
  expect(ev.some(e => e.y < e.axisY) && ev.some(e => e.y > e.axisY)).toBe(true);
  for (const a of ev) for (const b of ev) {
    if (a === b || (a.y < a.axisY) !== (b.y < b.axisY)) continue;
    const overlapX = a.x - a.w / 2 < b.x + b.w / 2 && b.x - b.w / 2 < a.x + a.w / 2;
    const overlapY = Math.abs(a.y - b.y) < 20;
    expect(overlapX && overlapY).toBe(false);
  }
});

it('activité longue en segment, courte en événement', () => {
  const p = newProject('P');
  p.items.push(newActivity({ id: 'L', name: 'Longue', start: firmDay('2027-02-01'), end: firmDay('2027-03-31') }));
  p.items.push(newActivity({ id: 'C', name: 'Courte', start: firmDay('2027-04-05'), end: firmDay('2027-04-09') }));
  const l = run(p);
  expect(of(l, 'segment').map(s => s.id)).toEqual(['L']);
  expect(of(l, 'event').map(s => s.id)).toEqual(['C']);
  expect(of(l, 'segment')[0].handles).toEqual(['move-x']);
});

it('échéance proche mise en évidence', () => {
  const p = newProject('P');
  p.items.push(newMilestone({ id: 'near', name: 'Proche', date: firmDay('2027-05-10') }));
  p.items.push(newMilestone({ id: 'far', name: 'Loin', date: firmDay('2027-07-01') }));
  const ev = of(run(p, { start: '2027-01-01', end: '2027-12-31' }), 'event');
  expect(ev.find(e => e.id === 'near')!.highlight).toBe(true);
  expect(ev.find(e => e.id === 'far')!.highlight).toBe(false);
});

it('bandes : mois si ≤ 9 mois, trimestres au-delà', () => {
  const p = newProject('P'); p.items.push(newMilestone({ name: 'M', date: firmDay('2027-03-01') }));
  expect(of(run(p), 'band').map(b => b.label)).toEqual(['Janvier 2027', 'Février', 'Mars', 'Avril', 'Mai', 'Juin']);
  expect(of(run(p, { start: '2027-01-01', end: '2027-12-31' }), 'band').map(b => b.label)).toEqual(['T1 2027', 'T2', 'T3', 'T4']);
});
