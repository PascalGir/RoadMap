import { newProject, newActivity, firmDay, type Dependency } from '../../../src/domain/model';
import { wouldCreateCycle, violatedDependencies } from '../../../src/domain/dependencies';

const d = (f: string, t: string): Dependency => ({ id: f + t, fromId: f, toId: t, type: 'FS', origin: 'user' });

it('détecte un cycle', () => {
  expect(wouldCreateCycle([d('a', 'b'), d('b', 'c')], 'c', 'a')).toBe(true);
  expect(wouldCreateCycle([d('a', 'b')], 'a', 'c')).toBe(false);
  expect(wouldCreateCycle([], 'a', 'a')).toBe(true);
});

it('signale une FS non respectée', () => {
  const p = newProject('X');
  const a = newActivity({ name: 'A', start: firmDay('2027-04-01'), end: firmDay('2027-04-09') });
  const b = newActivity({ name: 'B', start: firmDay('2027-04-08'), end: firmDay('2027-04-15') });
  const c = newActivity({ name: 'C', start: firmDay('2027-04-12'), end: firmDay('2027-04-15') });
  p.items.push(a, b, c);
  p.dependencies.push({ id: 'd1', fromId: a.id, toId: b.id, type: 'FS', origin: 'user' });
  p.dependencies.push({ id: 'd2', fromId: a.id, toId: c.id, type: 'FS', origin: 'user' });
  expect(violatedDependencies(p)).toEqual(['d1']);
});
