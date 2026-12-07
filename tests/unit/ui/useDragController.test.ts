import { createWorkCalendar } from '../../../src/domain/calendar';
import { newProject, newActivity, newGroup, firmDay, defaultViewSettings, type Item, type Project } from '../../../src/domain/model';
import { durationOf } from '../../../src/domain/edit';
import { createTimeScale } from '../../../src/view/timescale';
import { corporateTheme } from '../../../src/view/themes/corporate';
import { layoutGantt } from '../../../src/view/gantt/layoutGantt';
import { createDragController, type DragPreview } from '../../../src/ui/editor/interaction/useDragController';
import { useProjectStore } from '../../../src/state/store';
import type { Command } from '../../../src/state/commands';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const ts = createTimeScale('2027-03-01', 'day', 1);

function setup(p: Project, groupBy: 'phase' | 'none' = 'none') {
  const settings = { ...defaultViewSettings(), scale: 'day' as const, groupBy };
  const layout = layoutGantt(p, settings, ts, cal, corporateTheme, { start: '2027-03-01', end: '2027-06-30' }, '2027-03-01');
  const commits: Command[] = [];
  const selected: string[] = [];
  useProjectStore.getState().load(structuredClone(p));
  const store = () => useProjectStore.getState();
  let preview: DragPreview | null = null;
  const ctl = createDragController({
    getScale: () => ts, getLayout: () => layout, getItem: id => store().project!.items.find(i => i.id === id),
    cal, snap: 'day', groupBy,
    onCommit: c => { commits.push(c); store().dispatch(c); }, onSelect: id => selected.push(id), onPreview: pr => { preview = pr; },
  });
  const apply = () => store().project!;
  return { ctl, commits, selected, preview: () => preview, layout, apply };
}

const A = () => newActivity({ id: 'A', name: 'A', start: firmDay('2027-03-15'), end: firmDay('2027-03-19') });

it('un glisser = une commande, durée ouvrée conservée', () => {
  const p = newProject('P'); p.items.push(A());
  const { ctl, commits, apply } = setup(p);
  const x0 = ts.dateToX('2027-03-15') + 5;
  ctl.pointerDown('A', 'body', x0, 100);
  ctl.pointerMove(x0 + 100, 100, false);
  ctl.pointerMove(x0 + 280, 100, false);
  ctl.pointerUp();
  expect(commits).toHaveLength(1);
  const a = apply().items[0] as Extract<Item, { kind: 'activity' }>;
  expect(a.start!.date).toBe('2027-03-22');
  expect(a.end!.date).toBe('2027-03-30');
  expect(durationOf(a, cal)).toBe(5);
});

it('Alt désactive le calage', () => {
  const p = newProject('P'); p.items.push(A());
  const x0 = ts.dateToX('2027-03-15') + 5;
  const s1 = setup(p);
  s1.ctl.pointerDown('A', 'body', x0, 100); s1.ctl.pointerMove(x0 + 200, 100, false);
  expect((s1.preview()!.item as any).start.date).toBe('2027-03-22');
  s1.ctl.pointerMove(x0 + 200, 100, true);
  expect((s1.preview()!.item as any).start.date).toBe('2027-03-20');
  expect(s1.preview()!.tooltip).toContain('jour non ouvré');
});

it('Escape annule sans commande', () => {
  const p = newProject('P'); p.items.push(A());
  const { ctl, commits, preview } = setup(p);
  const x0 = ts.dateToX('2027-03-15') + 5;
  ctl.pointerDown('A', 'body', x0, 100); ctl.pointerMove(x0 + 80, 100, false);
  ctl.cancel(); ctl.pointerUp();
  expect(commits).toHaveLength(0);
  expect(preview()).toBeNull();
});

it('mouvement < 3 px = clic', () => {
  const p = newProject('P'); p.items.push(A());
  const { ctl, commits, selected } = setup(p);
  ctl.pointerDown('A', 'body', 50, 100); ctl.pointerMove(52, 101, false); ctl.pointerUp();
  expect(commits).toHaveLength(0);
  expect(selected).toEqual(['A']);
});

it('redimensionnement de la fin et glisser vertical vers une autre phase', () => {
  const p = newProject('P');
  const g1 = newGroup('phase', 'Préparation', 0), g2 = newGroup('phase', 'Recette', 1);
  p.groups.push(g1, g2);
  p.items.push({ ...A(), phaseId: g1.id });
  const s = setup(p, 'phase');
  const xEnd = ts.dateToX('2027-03-19') + ts.pxPerDay - 2;
  s.ctl.pointerDown('A', 'resize-end', xEnd, 60); s.ctl.pointerMove(xEnd + 120, 60, false); s.ctl.pointerUp();
  const recette = s.layout.rows.find(r => r.label === 'Recette')!;
  const x0 = ts.dateToX('2027-03-15') + 5;
  s.ctl.pointerDown('A', 'body', x0, 60); s.ctl.pointerMove(x0, recette.y + 5, false); s.ctl.pointerUp();
  expect(s.commits).toHaveLength(2);
  const a = s.apply().items[0] as Extract<Item, { kind: 'activity' }>;
  expect(a.end!.date).toBe('2027-03-22');
  expect(a.phaseId).toBe(g2.id);
});
