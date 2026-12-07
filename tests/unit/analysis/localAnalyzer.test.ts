import { localRuleAnalyzer } from '../../../src/analysis/localAnalyzer';
import type { AnalysisResult } from '../../../src/analysis/types';
import type { Activity, DateValue } from '../../../src/domain/model';
import { A1, A2, CTX } from './fixtures';

const dv = (d: DateValue | null) => (d ? [d.date, d.rangeEnd ?? d.date, d.precision, d.certainty, d.origin] : null);
function project(r: AnalysisResult) {
  return r.items.map((x, i) => {
    const v = x.value;
    const issues = r.issues.filter(is => is.itemIndex === i).map(is => is.kind).sort();
    if (v.kind === 'milestone') return ['milestone', v.name, dv(v.date), v.major, issues];
    return ['activity', v.name, dv(v.start), v.end ? (v.end.rangeEnd ?? v.end.date) : null, v.phaseId ? 'phase' : null, issues];
  });
}

it('Annexe A.1 (migration)', async () => {
  const r = await localRuleAnalyzer.analyze(A1, CTX);
  expect(r.projectName).toMatchObject({ value: 'Migration', confidence: 'medium' });
  expect(dv(r.projectStart!.value)).toEqual(['2027-01-01', '2027-01-31', 'month', 'firm', 'text']);
  expect(r.groups.map(g => [g.value.axis, g.value.name])).toEqual([['phase', 'Préparation']]);
  expect(project(r)).toEqual([
    ['activity', 'Préparation', ['2027-01-01', '2027-01-31', 'month', 'firm', 'inferred'], '2027-01-31', 'phase', ['inferred_year']],
    ['activity', 'Migration technique', ['2027-02-01', '2027-03-31', 'month', 'firm', 'inferred'], '2027-03-31', null, ['inferred_year']],
    ['activity', 'Tests de non-régression', ['2027-04-01', '2027-04-30', 'month', 'firm', 'inferred'], '2027-04-30', null, ['inferred_year']],
    ['milestone', 'Validation métier', ['2027-04-21', '2027-04-30', 'month_part', 'estimated', 'inferred'], true, ['inferred_year']],
    ['milestone', 'Mise en production', ['2027-05-01', '2027-05-31', 'month', 'firm', 'text'], true, ['imprecise_date']],
    ['activity', 'Suivi post-production', null, null, null, ['missing_date']],
  ]);
  const suivi = r.items[5];
  expect((suivi.value as Activity).durationHint).toBe(10);
  expect(suivi.notes).toEqual(['Durée : 2 semaines (10 j. ouvrés)']);
  expect(r.dependencies).toEqual([]);
  for (const it of r.items) expect(A1.slice(it.sourceRef.start, it.sourceRef.end)).toBe(it.sourceRef.excerpt);
});

it('Annexe A.2 (SAGA 25.4)', async () => {
  const r = await localRuleAnalyzer.analyze(A2, CTX);
  expect(r.projectName).toMatchObject({ value: 'SAGA 25.4', confidence: 'high' });
  expect(r.projectStart).toBeUndefined();
  expect(project(r)).toEqual([
    ['activity', 'Préparation', ['2027-01-01', '2027-01-31', 'month', 'firm', 'text'], '2027-01-31', 'phase', []],
    ['activity', 'Développements PIC', ['2027-02-01', '2027-03-31', 'month', 'firm', 'inferred'], '2027-03-31', null, ['inferred_year']],
    ['activity', 'Tests de non-régression', ['2027-04-01', '2027-04-30', 'month', 'firm', 'inferred'], '2027-04-30', null, ['inferred_year']],
    ['milestone', 'Validation métier', ['2027-04-21', '2027-04-30', 'month_part', 'estimated', 'inferred'], true, ['inferred_year']],
    ['milestone', 'Mise en production', ['2027-05-01', '2027-05-31', 'month', 'firm', 'text'], true, ['imprecise_date']],
  ]);
  expect(JSON.stringify(r)).not.toContain('2027-04-25');
});

it('contradiction', async () => {
  const r = await localRuleAnalyzer.analyze('Les tests auront lieu en avril 2027. Les tests auront lieu en mai 2027.', CTX);
  expect(r.items).toHaveLength(1);
  expect(r.issues.map(i => i.kind)).toContain('contradiction');
  expect(r.items[0].notes?.join(' ')).toContain('mai 2027');
});

it('répétition identique : une seule ligne, sans alerte', async () => {
  const r = await localRuleAnalyzer.analyze('Tests en avril 2027. Tests en avril 2027.', CTX);
  expect(r.items).toHaveLength(1);
  expect(r.issues).toEqual([]);
});

it('dépendance explicite résolue, ambiguë signalée', async () => {
  const r = await localRuleAnalyzer.analyze('La migration technique est prévue le 01.03.2027. Les tests auront lieu après la migration technique, en avril 2027.', CTX);
  expect(r.dependencies).toHaveLength(1);
  expect(r.dependencies[0].value).toMatchObject({ fromId: r.items[0].value.id, toId: r.items[1].value.id, type: 'FS', origin: 'text' });
  const r2 = await localRuleAnalyzer.analyze('Les tests auront lieu après le chantier, en avril 2027.', CTX);
  expect(r2.issues.map(i => i.kind)).toContain('unresolved_reference');
});

it('durée relative ancrée sur une date précise (jours ouvrés VD)', async () => {
  const r = await localRuleAnalyzer.analyze('La mise en production est prévue le 03.05.2027. Le suivi aura lieu après la mise en production pendant deux semaines.', CTX);
  const suivi = r.items.find(i => i.value.name === 'Suivi')!.value as Activity;
  expect([suivi.start?.date, suivi.end?.date, suivi.start?.origin, suivi.start?.certainty]).toEqual(['2027-05-04', '2027-05-19', 'inferred', 'estimated']);
});

it("sans aucune année : rien n'est inventé", async () => {
  const r = await localRuleAnalyzer.analyze('Les tests auront lieu en avril.', CTX);
  expect((r.items[0].value as Activity).start).toBeNull();
  expect(r.issues.map(i => i.kind)).toContain('missing_date');
});

it("l'année du projet sert de contexte", async () => {
  const r = await localRuleAnalyzer.analyze('Les tests auront lieu en avril.', { ...CTX, projectStart: '2028-01-01' });
  expect((r.items[0].value as Activity).start).toMatchObject({ date: '2028-04-01', origin: 'inferred' });
});

it('responsable, liens, hors bornes', async () => {
  const r = await localRuleAnalyzer.analyze('Migration des données en juin 2027, piloté par Marie Dupont, voir https://confluence.example.ch/x.', { ...CTX, projectEnd: '2027-05-31' });
  expect(r.items[0].value).toMatchObject({ owner: 'Marie Dupont' });
  expect(r.items[0].value.links.map(l => l.url)).toEqual(['https://confluence.example.ch/x']);
  expect(r.issues.map(i => i.kind)).toContain('contradiction');
});

it('textes limites', async () => {
  for (const t of ['', '   ', 'Bonjour à tous.', 'x'.repeat(50_000), 'Tests en avril 2027. '.repeat(2_000)]) {
    const t0 = performance.now();
    await expect(localRuleAnalyzer.analyze(t, CTX)).resolves.toBeDefined();
    expect(performance.now() - t0).toBeLessThan(1000);
  }
});
