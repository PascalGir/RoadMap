import { createTimeScale, fitToRange, autoSnap, PX_PER_DAY } from '../../../src/view/timescale';

it('aller-retour date ↔ x', () => {
  const ts = createTimeScale('2027-01-01', 'day', 1);
  expect(ts.dateToX('2027-01-03')).toBe(80);
  expect(ts.xToDate(80)).toBe('2027-01-03');
  expect(ts.xToDate(119.9)).toBe('2027-01-03');
  expect(ts.xToDate(-1)).toBe('2026-12-31');
  expect(ts.widthOf('2027-01-01', '2027-01-01')).toBe(40);
  expect(createTimeScale('2027-01-01', 'week', 2).pxPerDay).toBe(PX_PER_DAY.week * 2);
});

it('xToDate is exact across DST', () => {
  const ts = createTimeScale('2027-03-20', 'week', 1.3);
  for (const d of ['2027-03-27', '2027-03-28', '2027-03-29', '2027-10-31', '2027-11-01']) {
    expect(ts.xToDate(ts.dateToX(d) + 0.5)).toBe(d);
  }
});

it('graduations semaine', () => {
  const t = createTimeScale('2027-03-29', 'week', 1).ticks('2027-03-29', '2027-04-18');
  expect(t.minor.map(x => x.label)).toEqual(['S13', 'S14', 'S15']);
  expect(t.major[0].label).toBe('mars 2027');
  expect(t.major.map(x => x.label)).toEqual(['mars 2027', 'avril 2027']);
});

it('graduations mois, trimestre, jour', () => {
  expect(createTimeScale('2027-01-01', 'month', 1).ticks('2027-01-01', '2027-03-31').minor.map(x => x.label)).toEqual(['janv.', 'févr.', 'mars']);
  expect(createTimeScale('2027-01-01', 'quarter', 1).ticks('2027-01-01', '2027-12-31').minor.map(x => x.label)).toEqual(['T1', 'T2', 'T3', 'T4']);
  expect(createTimeScale('2027-04-05', 'day', 1).ticks('2027-04-05', '2027-04-06').minor.map(x => x.label)).toEqual(['lu 5', 'ma 6']);
});

it('ajustement à la plage et calage automatique', () => {
  const r = fitToRange('2027-01-01', '2027-05-31', 1200);
  expect(r.scale).toBe('week');
  expect(r.zoom).toBeGreaterThanOrEqual(0.25);
  expect(r.zoom).toBeLessThanOrEqual(4);
  expect(r.origin < '2027-01-01').toBe(true);
  expect(autoSnap('week')).toBe('day');
  expect(autoSnap('month')).toBe('week');
  expect(autoSnap('year')).toBe('month');
});
