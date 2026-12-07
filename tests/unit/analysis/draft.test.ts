import { localRuleAnalyzer } from '../../../src/analysis/localAnalyzer';
import { toDraft, draftSummary, acceptInferredDates, setRowKind, mergeRows, removeRow, addRow, updateRow } from '../../../src/analysis/draft';
import { A1, CTX } from './fixtures';

const draftA1 = async () => toDraft(await localRuleAnalyzer.analyze(A1, CTX));

it("brouillon de l'exemple A.1 : lignes et résumé", async () => {
  const d = await draftA1();
  expect(d.projectName).toBe('Migration');
  expect(d.projectStart?.date).toBe('2027-01-01');
  expect(d.rows.map(r => [r.kind, r.name])).toEqual([
    ['phase', 'Préparation'], ['activity', 'Préparation'], ['activity', 'Migration technique'], ['activity', 'Tests de non-régression'],
    ['milestone', 'Validation métier'], ['milestone', 'Mise en production'], ['activity', 'Suivi post-production'],
  ]);
  expect(d.rows[1].phaseKey).toBe(d.rows[0].key);
  expect(d.rows[6]).toMatchObject({ durationHint: 10, notes: ['Durée : 2 semaines (10 j. ouvrés)'] });
  expect(draftSummary(d)).toEqual({ elements: 6, inferred: 4, contradictions: 0, missing: 1, duplicates: 0 });
  expect(draftSummary(acceptInferredDates(d)).inferred).toBe(0);
});

it('setRowKind : activité ↔ jalon', async () => {
  const d = await draftA1();
  const tests = d.rows[3];
  const asMs = setRowKind(d, tests.key, 'milestone').rows[3];
  expect(asMs).toMatchObject({ kind: 'milestone', start: null, end: null, date: { date: '2027-04-01', rangeEnd: '2027-04-30' } });
  const mep = d.rows[5];
  const asAct = setRowKind(d, mep.key, 'activity').rows[5];
  expect(asAct).toMatchObject({ kind: 'activity', date: null, start: { date: '2027-05-01' }, end: { rangeEnd: '2027-05-31' } });
});

it('mergeRows complète les champs vides et retire la ligne fusionnée', async () => {
  let d = await draftA1();
  d = updateRow(d, d.rows[2].key, { owner: 'Alice' });
  d = updateRow(d, d.rows[3].key, { owner: 'Bob', links: [{ id: 'l', url: 'https://x.ch' }], status: 'todo' });
  const keep = d.rows[2].key;
  const m = mergeRows(d, keep, d.rows[3].key);
  expect(m.rows).toHaveLength(6);
  expect(m.rows.find(r => r.key === keep)).toMatchObject({ owner: 'Alice', status: 'todo', links: [{ url: 'https://x.ch' }] });
});

it('removeRow détache les éléments d’un groupe supprimé ; addRow ajoute une ligne', async () => {
  const d = await draftA1();
  const r = removeRow(d, d.rows[0].key);
  expect(r.rows[0]).toMatchObject({ name: 'Préparation', kind: 'activity', phaseKey: null });
  const a = addRow(d, 'activity');
  expect(a.rows.at(-1)).toMatchObject({ kind: 'activity', name: 'Nouvelle activité', start: null });
});
