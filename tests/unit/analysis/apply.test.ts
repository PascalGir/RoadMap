import { localRuleAnalyzer } from '../../../src/analysis/localAnalyzer';
import { toDraft, updateRow } from '../../../src/analysis/draft';
import { applyAnalysis } from '../../../src/analysis/apply';
import { checkIntegrity } from '../../../src/domain/schema';
import { newProject, newActivity, firmDay } from '../../../src/domain/model';
import { A1, CTX } from './fixtures';

it('génère un projet neuf conforme', async () => {
  const p0 = newProject('');
  const p = applyAnalysis(p0, toDraft(await localRuleAnalyzer.analyze(A1, CTX)), A1, 'local-rules', '2026-12-07T09:00:00Z');
  expect(checkIntegrity(p)).toEqual([]);
  expect(p.name).toBe('Migration');
  expect(p.sources).toHaveLength(1);
  expect(p.sources[0]).toMatchObject({ text: A1, analyzerId: 'local-rules' });
  expect(p.groups.map(g => g.name)).toEqual(['Préparation']);
  expect(p.items).toHaveLength(6);
  expect(p.startDate).toBe('2027-01-01');
  expect(p.updatedAt).toBe('2026-12-07T09:00:00Z');
  expect(JSON.stringify(p)).not.toContain('"pending"');
  expect(p.items.every(i => !i.sourceRef || i.sourceRef.sourceId === p.sources[0].id)).toBe(true);
  expect(p.items.find(i => i.name === 'Suivi post-production')).toMatchObject({ durationHint: 10, notes: 'Durée : 2 semaines (10 j. ouvrés)' });
  expect(p0.items).toHaveLength(0); // fonction pure
});

it('un nom saisi par l’utilisateur n’est pas remplacé', async () => {
  const p = applyAnalysis(newProject('Mon projet'), toDraft(await localRuleAnalyzer.analyze(A1, CTX)), A1, 'local-rules', 'now');
  expect(p.name).toBe('Mon projet');
});

it('fusion ne remplace que les champs vides', async () => {
  const p = newProject('P');
  p.items.push(newActivity({ name: 'Tests de non-régression', owner: 'Alice', start: firmDay('2027-04-05'), end: firmDay('2027-04-09') }));
  const text = 'Les tests de non-régression auront lieu en avril 2027, piloté par Bob, voir https://jira.example.ch/x.';
  const d = toDraft(await localRuleAnalyzer.analyze(text, CTX), p);
  expect(d.rows[0].duplicateOf).toBe(p.items[0].id);
  expect(d.rows[0].issues.map(i => i.kind)).toContain('possible_duplicate');
  const merged = applyAnalysis(p, updateRow(d, d.rows[0].key, { mergeMode: 'merge' }), text, 'local-rules', 'now');
  expect(merged.items).toHaveLength(1);
  expect(merged.items[0]).toMatchObject({ owner: 'Alice', start: { date: '2027-04-05' } });
  expect(merged.items[0].links.map(l => l.url)).toEqual(['https://jira.example.ch/x']);
  expect(checkIntegrity(merged)).toEqual([]);
  const added = applyAnalysis(p, d, text, 'local-rules', 'now');
  expect(added.items).toHaveLength(2);
});

it('réutilise une phase existante de même nom et crée les dépendances', async () => {
  const p = newProject('P');
  const first = applyAnalysis(p, toDraft(await localRuleAnalyzer.analyze(A1, CTX)), A1, 'local-rules', 'now');
  const t2 = 'La phase de préparation se déroule durant le mois de janvier 2027. La migration est prévue le 01.03.2027. Les tests auront lieu après la migration, en avril 2027.';
  const second = applyAnalysis(first, toDraft(await localRuleAnalyzer.analyze(t2, CTX), first), t2, 'local-rules', 'now');
  expect(second.groups).toHaveLength(1);
  expect(second.dependencies).toHaveLength(1);
  expect(second.sources).toHaveLength(2);
  expect(checkIntegrity(second)).toEqual([]);
});
