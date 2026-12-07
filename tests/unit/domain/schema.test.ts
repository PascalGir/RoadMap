import { newProject, newActivity, newMilestone, newGroup, firmDay, isSafeUrl, defaultViewSettings } from '../../../src/domain/model';
import { checkIntegrity, parseProject } from '../../../src/domain/schema';

it('newProject a les valeurs par défaut du spec', () => {
  const p = newProject('SAGA 25.4');
  expect(p.schemaVersion).toBe(1);
  expect(p.calendar).toEqual({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
  expect(p.roadmaps).toHaveLength(1);
  expect(p.roadmaps[0]).toMatchObject({ name: 'Globale', activeView: 'gantt' });
  expect(p.archived).toBe(false);
  expect(newMilestone({ name: 'M' }).major).toBe(false);
  expect(defaultViewSettings()).toMatchObject({ theme: 'corporate', scale: 'week', zoom: 1, groupBy: 'phase', snap: 'auto' });
});

it('refuse les liens non http(s)', () => {
  expect(isSafeUrl('https://jira.example.ch/browse/SAGA-1')).toBe(true);
  expect(isSafeUrl('http://intra/x')).toBe(true);
  expect(isSafeUrl('javascript:alert(1)')).toBe(false);
  expect(isSafeUrl('file:///C:/x')).toBe(false);
  expect(isSafeUrl('pas une url')).toBe(false);
});

it('checkIntegrity signale fin avant début et références orphelines', () => {
  const p = newProject('X');
  p.items.push(newActivity({ name: 'A', start: firmDay('2027-04-10'), end: firmDay('2027-04-01') }));
  p.items.push(newActivity({ name: 'B', phaseId: 'inexistant' }));
  const errs = checkIntegrity(p);
  expect(errs.some(e => e.includes('fin avant le début'))).toBe(true);
  expect(errs.some(e => e.includes('phase inexistante'))).toBe(true);
});

it('checkIntegrity accepte un projet sain', () => {
  const p = newProject('X');
  const g = newGroup('phase', 'Préparation', 0);
  p.groups.push(g);
  const a = newActivity({ name: 'A', phaseId: g.id, start: firmDay('2027-04-01'), end: firmDay('2027-04-09') });
  p.items.push(a, newActivity({ name: 'A1', parentId: a.id }));
  expect(checkIntegrity(p)).toEqual([]);
});

it('parseProject refuse un objet invalide sans lever', () => {
  expect(parseProject({ foo: 1 }).ok).toBe(false);
  const p = newProject('X');
  const r = parseProject(JSON.parse(JSON.stringify(p)));
  expect(r.ok && r.project).toEqual(p);
});
