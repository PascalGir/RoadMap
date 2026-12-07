import { newProject, newActivity, defaultViewSettings } from '../../../src/domain/model';
import { repo, ConflictError } from '../../../src/persistence/db';

beforeEach(async () => {
  for (const p of await repo.listProjects()) await repo.deleteProject(p.id);
});

it('enregistre, liste et relit', async () => {
  const p = newProject('A'); p.items.push(newActivity({ name: 'x' }));
  await repo.saveProject(p, null);
  const list = await repo.listProjects();
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({ id: p.id, name: 'A', itemCount: 1, archived: false });
  expect(await repo.getProject(p.id)).toEqual(p);
  expect(await repo.getProject('nope')).toBeNull();
});

it('rejects stale save', async () => {
  const p = newProject('X'); await repo.saveProject(p, null);
  const a = { ...p, updatedAt: '2027-01-01T10:00:00Z' }; await repo.saveProject(a, p.updatedAt);
  await expect(repo.saveProject({ ...p, name: 'vieux' }, p.updatedAt)).rejects.toBeInstanceOf(ConflictError);
  expect((await repo.getProject(p.id))!.updatedAt).toBe('2027-01-01T10:00:00Z');
});

it('ne garde que 10 snapshots et supprime tout avec le projet', async () => {
  const p = newProject('X'); await repo.saveProject(p, null);
  for (let i = 0; i < 12; i++) await repo.saveSnapshot(p);
  const snaps = await repo.listSnapshots(p.id);
  expect(snaps).toHaveLength(10);
  expect(await repo.getSnapshot(snaps[0].id)).toEqual(p);
  await repo.setViewSettings(p.id, p.roadmaps[0].id, 'gantt', { ...defaultViewSettings(), scale: 'month' });
  expect((await repo.getViewSettings(p.id, p.roadmaps[0].id, 'gantt')).scale).toBe('month');
  await repo.deleteProject(p.id);
  expect(await repo.listSnapshots(p.id)).toHaveLength(0);
  expect((await repo.getViewSettings(p.id, p.roadmaps[0].id, 'gantt')).scale).toBe('week');
});
