import { newProject, newActivity, firmDay } from '../../../src/domain/model';
import { exportProjectJson, importProjectJson } from '../../../src/persistence/exchange';

it('aller-retour JSON identique', () => {
  const p = newProject('SAGA');
  p.items.push(newActivity({ name: 'A', start: firmDay('2027-04-01'), end: firmDay('2027-04-09'), links: [{ id: 'l', url: 'https://confluence.example.ch/x' }] }));
  const r = importProjectJson(exportProjectJson(p, {}), new Set());
  expect(r.ok && r.project).toEqual(p);
  expect(r.ok && r.renamedAsCopy).toBe(false);
});

it('refuses future schema', () => {
  const raw = JSON.parse(exportProjectJson(newProject('X'), {}));
  raw.schemaVersion = 2; raw.project.schemaVersion = 2;
  const r = importProjectJson(JSON.stringify(raw), new Set());
  expect(r.ok).toBe(false);
  expect(!r.ok && r.errors[0]).toContain('version plus récente');
});

it('refuse un JSON étranger ou cassé', () => {
  expect(importProjectJson('{"a":1}', new Set()).ok).toBe(false);
  expect(importProjectJson('pas du json', new Set()).ok).toBe(false);
  const bad = JSON.parse(exportProjectJson(newProject('X'), {}));
  bad.project.items.push({ kind: 'activity', id: 'z', name: 'Z', start: null, end: null, links: [{ id: 'l', url: 'javascript:alert(1)' }], comments: [], order: 0 });
  const r = importProjectJson(JSON.stringify(bad), new Set());
  expect(r.ok).toBe(false);
});

it("import d'un id existant → copie", () => {
  const p = newProject('X');
  const r = importProjectJson(exportProjectJson(p, {}), new Set([p.id]));
  expect(r.ok && r.project.id).not.toBe(p.id);
  expect(r.ok && r.project.name).toBe('X (copie)');
  expect(r.ok && r.renamedAsCopy).toBe(true);
});
