import { findTemporal, uncertaintyIn, type TemporalHit } from '../../../src/analysis/temporal';

const cases: [string, Partial<TemporalHit>][] = [
  ['le 15.04.2027', { from: '2027-04-15', to: '2027-04-15', precision: 'day', yearExplicit: true }],
  ['15/04/2027', { from: '2027-04-15', precision: 'day' }],
  ['2027-04-15', { from: '2027-04-15', precision: 'day' }],
  ['15 avril 2027', { from: '2027-04-15', precision: 'day', yearExplicit: true }],
  ['le 15 avril', { from: '2027-04-15', precision: 'day', yearExplicit: false }],
  ['le 3.5', { from: '2027-05-03', precision: 'day', yearExplicit: false }],
  ['du 3 au 14 mai 2027', { from: '2027-05-03', to: '2027-05-14', precision: 'day' }],
  ['en avril 2027', { from: '2027-04-01', to: '2027-04-30', precision: 'month', yearExplicit: true }],
  ['en février et mars', { from: '2027-02-01', to: '2027-03-31', precision: 'month', yearExplicit: false }],
  ['de février à mars', { from: '2027-02-01', to: '2027-03-31', precision: 'month' }],
  ['entre février et avril', { from: '2027-02-01', to: '2027-04-30', precision: 'month' }],
  ['durant le mois de janvier', { from: '2027-01-01', to: '2027-01-31', precision: 'month' }],
  ['courant mai', { from: '2027-05-01', to: '2027-05-31', precision: 'month' }],
  ['fin avril', { from: '2027-04-21', to: '2027-04-30', precision: 'month_part', floating: true }],
  ['début mai', { from: '2027-05-01', to: '2027-05-10', precision: 'month_part' }],
  ['mi-juin', { from: '2027-06-11', to: '2027-06-20', precision: 'month_part' }],
  ['T2 2027', { from: '2027-04-01', to: '2027-06-30', precision: 'quarter' }],
  ['Q2 2027', { from: '2027-04-01', to: '2027-06-30', precision: 'quarter' }],
  ['2e trimestre 2027', { from: '2027-04-01', to: '2027-06-30', precision: 'quarter' }],
  ['S1 2027', { from: '2027-01-01', to: '2027-06-30', precision: 'semester' }],
  ['premier semestre 2027', { from: '2027-01-01', to: '2027-06-30', precision: 'semester' }],
  ['en 2027', { from: '2027-01-01', to: '2027-12-31', precision: 'year' }],
  ['semaine 14', { from: '2027-04-05', to: '2027-04-11', precision: 'week' }],
  ['S14', { from: '2027-04-05', to: '2027-04-11', precision: 'week' }],
  ['KW14', { from: '2027-04-05', precision: 'week' }],
  ['sem. 14', { from: '2027-04-05', precision: 'week' }],
  ['pendant deux semaines', { from: null, relative: { workingDays: 10, label: '2 semaines' } }],
  ['pendant 5 jours', { relative: { workingDays: 5, label: '5 jours' } }],
  ['sur 3 mois', { relative: { workingDays: 65, label: '3 mois' } }],
];

it.each(cases)('%s', (txt, exp) => expect(findTemporal(txt, 2027)[0]).toMatchObject(exp));

it("« SAGA 25.4 » n'est pas une date", () => expect(findTemporal('Le projet SAGA 25.4', 2027)).toEqual([]));
it('sans année disponible : dates vides', () =>
  expect(findTemporal('en avril', null)[0]).toMatchObject({ from: null, to: null, precision: 'month', yearExplicit: false }));
it("une année explicite l'emporte sur le contexte", () =>
  expect(findTemporal('en mai 2028', 2027)[0]).toMatchObject({ from: '2028-05-01', year: 2028 }));
it('plusieurs repères dans une phrase, dans l’ordre', () =>
  expect(findTemporal('du 01.03.2027 jusqu’à fin avril', null).map(h => h.precision)).toEqual(['day', 'month_part']));
it('incertitude', () => {
  expect(uncertaintyIn('date à confirmer')).toBe(true);
  expect(uncertaintyIn('Livraison TBD')).toBe(true);
  expect(uncertaintyIn('vers le 15 mai')).toBe(true);
  expect(uncertaintyIn('est prévue en mai')).toBe(false);
  expect(uncertaintyIn('est planifiée')).toBe(false);
  expect(uncertaintyIn('la conversion des données')).toBe(false);
});
it('positions', () => {
  const s = 'Les tests auront lieu en avril 2027.';
  const h = findTemporal(s, null)[0];
  expect(s.slice(h.start, h.end)).toBe('en avril 2027');
});
