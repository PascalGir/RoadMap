import { createWorkCalendar } from '../../../src/domain/calendar';
import { newProject, newActivity, newMilestone, newGroup, firmDay, defaultViewSettings, type Project, type ViewSettings } from '../../../src/domain/model';
import { createTimeScale } from '../../../src/view/timescale';
import { corporateTheme } from '../../../src/view/themes/corporate';
import { layoutGantt, rowAtY } from '../../../src/view/gantt/layoutGantt';
import type { Shape } from '../../../src/view/scene';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const ts = createTimeScale('2027-01-01', 'week', 1);
const layout = (p: Project, s: Partial<ViewSettings> = {}) =>
  layoutGantt(p, { ...defaultViewSettings(), ...s }, s.scale ? createTimeScale('2027-01-01', s.scale, 1) : ts, cal, corporateTheme, { start: '2027-01-01', end: '2027-12-31' }, '2027-02-01');
const of = <K extends Shape['kind']>(l: ReturnType<typeof layout>, k: K) => l.scene.shapes.filter((x): x is Extract<Shape, { kind: K }> => x.kind === k);

it('undated and half-dated items go to tray', () => {
  const p = newProject('X');
  const a = newActivity({ name: 'Suivi' });
  const b = newActivity({ name: 'Demi', start: firmDay('2027-04-01'), end: null });
  const m = newMilestone({ name: 'Go', date: null });
  p.items.push(a, b, m);
  const l = layout(p);
  expect(l.unplanned).toEqual([a.id, b.id, m.id]);
  expect([...of(l, 'bar'), ...of(l, 'milestone')]).toHaveLength(0);
});

it('groupes, sous-activités et barre récapitulative', () => {
  const p = newProject('X');
  const g = newGroup('phase', 'Préparation', 0);
  const empty = newGroup('phase', 'Recette', 1);
  p.groups.push(empty, g);
  const a = newActivity({ name: 'A', phaseId: g.id, start: firmDay('2027-04-01'), end: firmDay('2027-04-09') });
  const a1 = newActivity({ name: 'A1', phaseId: g.id, parentId: a.id, start: firmDay('2027-04-05'), end: firmDay('2027-04-14') });
  const b = newActivity({ name: 'B', start: firmDay('2027-04-01'), end: firmDay('2027-04-02') });
  p.items.push(b, a1, a);
  const l = layout(p);
  expect(l.rows.map(r => r.label)).toEqual(['Préparation', 'A', 'A1', 'Recette', 'Sans phase', 'B']);
  const summary = of(l, 'bar').find(x => x.id === a.id)!;
  expect(summary.summary).toBe(true);
  expect(summary.handles).toEqual([]);
  expect(summary.x).toBe(ts.dateToX('2027-04-01'));
  expect(summary.w).toBe(ts.widthOf('2027-04-01', '2027-04-14'));
  expect(of(l, 'bar').find(x => x.id === b.id)!.handles).toEqual(['move-x', 'move-y', 'resize-start', 'resize-end']);
  expect(layout(p, { groupBy: 'none' }).rows.map(r => r.label)).toEqual(['B', 'A', 'A1']);
  expect(of(layout(p, { groupBy: 'none' }), 'bar').find(x => x.id === b.id)!.handles).toEqual(['move-x', 'resize-start', 'resize-end']);
  const row = l.rows.find(r => r.label === 'Recette')!;
  expect(rowAtY(l, row.y + 2)!.groupId).toBe(empty.id);
  expect(rowAtY(l, -5)).toBeNull();
});

it('jalon imprécis : placé à la fin de sa période avec plage', () => {
  const p = newProject('X');
  p.items.push(newMilestone({ name: 'MEP', date: { date: '2027-05-01', rangeEnd: '2027-05-31', precision: 'month', certainty: 'firm', origin: 'text' } }));
  const [m] = of(layout(p), 'milestone');
  expect(m.x).toBe(ts.dateToX('2027-05-31') + ts.pxPerDay / 2);
  expect(m.rangeX).toEqual([ts.dateToX('2027-05-01'), ts.dateToX('2027-05-31') + ts.pxPerDay]);
});

it('jours non ouvrés, aujourd’hui et dépendance violée', () => {
  const p = newProject('X');
  const a = newActivity({ name: 'A', start: firmDay('2027-04-01'), end: firmDay('2027-04-09') });
  const b = newActivity({ name: 'B', start: firmDay('2027-04-08'), end: firmDay('2027-04-15') });
  p.items.push(a, b);
  p.dependencies.push({ id: 'd1', fromId: a.id, toId: b.id, type: 'FS', origin: 'user' });
  const l = layout(p);
  expect(of(l, 'nonWorking').find(n => n.x === ts.dateToX('2027-03-29'))!.label).toBe('Lundi de Pâques');
  expect(of(layout(p, { scale: 'month' }), 'nonWorking')).toHaveLength(0);
  expect(of(l, 'dependencyArrow')[0]).toMatchObject({ id: 'd1', violated: true });
  expect(of(l, 'todayLine')[0].x).toBe(ts.dateToX('2027-02-01') + ts.pxPerDay / 2);
  expect(of(l, 'header').length).toBeGreaterThan(0);
});
