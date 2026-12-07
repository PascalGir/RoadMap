import { createWorkCalendar } from '../../../src/domain/calendar';
import { newProject, newActivity, newMilestone, newGroup, firmDay, defaultViewSettings, type Project } from '../../../src/domain/model';
import { getTheme } from '../../../src/view/themes';
import { layoutExecutive } from '../../../src/view/executive/layoutExecutive';
import { layoutFor } from '../../../src/view/viewLayout';
import type { Shape } from '../../../src/view/scene';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const run = (p: Project) => layoutExecutive(p, defaultViewSettings(), cal, getTheme('corporate'), '2026-12-07');
const of = <K extends Shape['kind']>(l: { scene: { shapes: Shape[] } }, k: K) => l.scene.shapes.filter((x): x is Extract<Shape, { kind: K }> => x.kind === k);

function proj() {
  const p = newProject('Migration');
  const p1 = newGroup('phase', 'P1', 0), p2 = newGroup('phase', 'P2', 1);
  p.groups.push(p1, p2);
  p.items.push(newActivity({ name: 'A', phaseId: p1.id, start: firmDay('2027-02-01'), end: firmDay('2027-03-31') }));
  p.items.push(newActivity({ name: 'B', phaseId: p2.id, start: firmDay('2027-04-01'), end: firmDay('2027-05-14') }));
  p.items.push(newMilestone({ id: 'MEP', name: 'MEP', phaseId: p2.id, major: true, date: firmDay('2027-05-31') }));
  p.items.push(newMilestone({ id: 'mineur', name: 'Point', major: false, date: firmDay('2027-03-01') }));
  return { p, p1, p2 };
}

it('bandes par phase et jalons majeurs seulement', () => {
  const { p, p1, p2 } = proj();
  const l = run(p);
  expect(l.empty).toBe(false);
  const bands = of(l, 'phaseBand');
  expect(bands.map(b => [b.id, b.label, b.dates])).toEqual([[p1.id, 'P1', '01.02 – 31.03.2027'], [p2.id, 'P2', '01.04 – 31.05.2027']]);
  expect(bands[0].handles).toEqual(['move-x']);
  const ms = of(l, 'event');
  expect(ms.map(m => m.id)).toEqual(['MEP']);
  expect(of(l, 'text').some(t => t.label === 'Migration')).toBe(true);
  expect(l.scene.width).toBe(1600);
  expect(l.scene.height).toBeGreaterThanOrEqual(900);
});

it('repli : lots puis « Projet »', () => {
  const p = newProject('P');
  const lot = newGroup('lot', 'Infra', 0);
  p.groups.push(lot);
  p.items.push(newActivity({ name: 'A', lotId: lot.id, start: firmDay('2027-02-01'), end: firmDay('2027-03-31') }));
  expect(of(run(p), 'phaseBand').map(b => b.label)).toEqual(['Infra']);
  const q = newProject('Q');
  q.items.push(newActivity({ name: 'A', start: firmDay('2027-02-01'), end: firmDay('2027-03-31') }));
  const band = of(run(q), 'phaseBand');
  expect(band.map(b => [b.id, b.label, b.handles])).toEqual([['__project__', 'Projet', []]]);
});

it('projet sans date', () => {
  const p = newProject('P'); p.items.push(newActivity({ name: 'A' }));
  expect(run(p).empty).toBe(true);
});

it('plage longue', () => {
  const p = newProject('P');
  p.items.push(newActivity({ name: 'A', start: firmDay('2027-01-01'), end: firmDay('2029-12-31') }));
  const l = run(p);
  expect(l.scene.width).toBeLessThanOrEqual(1600);
  const labels = of(l, 'text').map(t => t.label);
  expect(labels.some(t => /^(T\d|20\d\d)/.test(t))).toBe(true);
  for (const b of of(l, 'phaseBand')) expect(b.x + b.w).toBeLessThanOrEqual(1600);
});

it('layoutFor choisit la vue', () => {
  const { p } = proj();
  const args = { project: p, settings: defaultViewSettings(), cal, theme: getTheme('modern'), today: '2026-12-07', width: 1200 };
  expect(layoutFor('gantt', args).scene.shapes.some(s => s.kind === 'bar')).toBe(true);
  expect(layoutFor('timeline', args).scene.shapes.some(s => s.kind === 'axis')).toBe(true);
  expect(layoutFor('executive', args).scene.shapes.some(s => s.kind === 'phaseBand')).toBe(true);
});
