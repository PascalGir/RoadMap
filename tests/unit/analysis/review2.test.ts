import { findTemporal } from '../../../src/analysis/temporal';
import { segment, normalizeText } from '../../../src/analysis/segment';
import { analyzeText } from '../../../src/analysis/localAnalyzer';
import { toDraft, updateRow } from '../../../src/analysis/draft';
import { applyAnalysis } from '../../../src/analysis/apply';
import { checkIntegrity } from '../../../src/domain/schema';
import { newProject, newActivity, firmDay, type Activity } from '../../../src/domain/model';
import { CTX } from './fixtures';

const kinds = (r: ReturnType<typeof analyzeText>, i = 0) => r.issues.filter(x => x.itemIndex === i).map(x => x.kind);
const act = (r: ReturnType<typeof analyzeText>, i = 0) => r.items[i].value as Activity;

it('C1 : plages à cheval sur deux années', () => {
  expect(findTemporal('du 20 décembre au 5 janvier 2028', null)[0]).toMatchObject({ from: '2027-12-20', to: '2028-01-05' });
  expect(findTemporal('de novembre 2027 à février', null)[0]).toMatchObject({ from: '2027-11-01', to: '2028-02-29' });
});

it('C2 : une fin avant le début est une contradiction, jamais une plage inversée', () => {
  const r = analyzeText('La recette prévue en mai 2027 est avancée à mars 2027.', CTX);
  const a = act(r);
  expect(a.start!.date).toBe('2027-05-01');
  expect(a.end!.rangeEnd ?? a.end!.date).toBe('2027-05-31');
  expect(kinds(r)).toContain('contradiction');
  const p = applyAnalysis(newProject('P'), toDraft(r), 'x', 'local-rules', 'now');
  expect(checkIntegrity(p)).toEqual([]);
});

it('C2 : applyAnalysis ne crée jamais de plage inversée', () => {
  const r = analyzeText('Tests en avril 2027.', CTX);
  let d = toDraft(r);
  d = updateRow(d, d.rows[0].key, { end: { date: '2027-01-05', precision: 'day', certainty: 'firm', origin: 'user' } });
  expect(checkIntegrity(applyAnalysis(newProject('P'), d, 'x', 'local-rules', 'now'))).toEqual([]);
});

it('I1 : une année déduite pour la fin est signalée', () => {
  expect(kinds(analyzeText('Tests le 3 mai 2027, fin prévue le 14 juin.', CTX))).toContain('inferred_year');
});

it('I2 : une année écrite plus loin dans la phrase prime sur le contexte', () => {
  const r = analyzeText('Tests en janvier 2026. Entre le 3 mai et le 4 juin 2028 aura lieu la recette.', CTX);
  expect(act(r, 1).start!.date).toBe('2028-05-03');
});

it('I3 : plages avec tiret ou « et »', () => {
  expect(findTemporal('3-14 mai 2027', null)[0]).toMatchObject({ from: '2027-05-03', to: '2027-05-14', precision: 'day' });
  expect(findTemporal(normalizeText('3–14 mai 2027'), null)[0]).toMatchObject({ from: '2027-05-03', to: '2027-05-14' });
  expect(findTemporal('janvier-février 2027', null)[0]).toMatchObject({ from: '2027-01-01', to: '2027-02-28' });
  expect(findTemporal('les 3 et 4 mai 2027', null)[0]).toMatchObject({ from: '2027-05-03', to: '2027-05-04' });
});

it('I4 : mois abrégés avec un point', () => {
  expect(segment('Livraison prévue le 3 janv. 2027.').map(s => s.text)).toEqual(['Livraison prévue le 3 janv. 2027']);
  expect(act(analyzeText('Les tests en sept. 2027 sont importants.', CTX)).start?.date).toBe('2027-09-01');
});

it('I5 : la réanalyse ne supprime jamais une date de fin existante', () => {
  const p = newProject('P', { endDate: '2026-12-31' });
  const r = analyzeText('Le projet de migration débute en janvier 2027.', CTX);
  const out = applyAnalysis(p, toDraft(r, p), 'x', 'local-rules', 'now');
  expect(out.endDate).toBe('2026-12-31');
  expect(checkIntegrity(out)).toEqual([]);
});

it('I6 : la fusion garde une trace des valeurs différentes du texte', () => {
  const p = newProject('P');
  p.items.push(newActivity({ name: 'Recette', owner: 'Alice', start: firmDay('2027-03-01'), end: firmDay('2027-03-12') }));
  const r = analyzeText('La recette aura lieu en avril 2027, piloté par Bob.', CTX);
  const d = toDraft(r, p);
  const out = applyAnalysis(p, updateRow(d, d.rows[0].key, { mergeMode: 'merge' }), 'x', 'local-rules', 'now');
  expect(out.items[0]).toMatchObject({ owner: 'Alice', start: { date: '2027-03-01' } });
  expect(out.items[0].notes).toContain('Bob');
  expect(out.items[0].notes).toContain('avril 2027');
});

it('I7 : pas d’explosion sur une entrée hostile', () => {
  for (const t of ['http://' + '.'.repeat(50_000), 'a.'.repeat(25_000), 'après '.repeat(9_000)]) {
    const t0 = performance.now();
    analyzeText(t, CTX);
    expect(performance.now() - t0).toBeLessThan(1000);
  }
});

it('I8 : lots et phases numérotés', () => {
  const r = analyzeText('Lot 1 : Migration en mars 2027.', CTX);
  expect(r.groups.map(g => [g.value.axis, g.value.name])).toEqual([['lot', 'Lot 1']]);
  expect(act(r)).toMatchObject({ name: 'Migration', lotId: r.groups[0].value.id });
  const r2 = analyzeText('Phase 1 - Cadrage (janvier 2027)', CTX);
  expect(r2.groups.map(g => g.value.name)).toEqual(['Phase 1']);
  expect(act(r2)).toMatchObject({ name: 'Cadrage', phaseId: r2.groups[0].value.id });
});

it('I9 : un titre suivi d’une liste devient une phase', () => {
  const r = analyzeText('Phase 2 - Réalisation\n- Développements de février à avril 2027\n- Tests en mai 2027\nPréparation :\n- Inventaire en janvier 2027', CTX);
  const g = Object.fromEntries(r.groups.map(x => [x.value.name, x.value.id]));
  const byName = Object.fromEntries(r.items.map(x => [x.value.name, x.value]));
  expect(byName['Développements'].phaseId).toBe(g['Phase 2']);
  expect(byName['Tests'].phaseId).toBe(g['Phase 2']);
  expect(byName['Inventaire'].phaseId).toBe(g['Préparation']);
});

it('I10 : les identifiants ne sont pas des dates', () => {
  expect(findTemporal('La migration vers AWS S3 aura lieu en mars 2027', 2027).map(h => h.precision)).toEqual(['month']);
  expect(findTemporal('Le serveur T2 sera livré en mai 2027', 2027).map(h => h.precision)).toEqual(['month']);
  expect(findTemporal('Tests : S14', 2027)[0]).toMatchObject({ precision: 'week' });
  expect(findTemporal('livraison en T3', 2027)[0]).toMatchObject({ precision: 'quarter' });
});

it('sauts de ligne exotiques', () => {
  expect(segment(normalizeText('Tests en avril 2027 MEP en mai 2027')).map(s => s.text)).toEqual(['Tests en avril 2027', 'MEP en mai 2027']);
});
