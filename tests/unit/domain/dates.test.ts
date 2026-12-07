import { addDays, diffDays, formatFr, parseFr, isoWeek, startOfUnit, endOfUnit, addUnits, compareISO, dayOfWeek } from '../../../src/domain/dates';

it("arithmétique UTC stable au changement d'heure", () => {
  expect(addDays('2027-03-27', 1)).toBe('2027-03-28');
  expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
  expect(addDays('2027-10-31', -1)).toBe('2027-10-30');
  expect(diffDays('2027-03-01', '2027-04-01')).toBe(31);
});

it('format et unités', () => {
  expect(formatFr('2027-04-30')).toBe('30.04.2027');
  expect(parseFr('6.4.2027')).toBe('2027-04-06');
  expect(parseFr('31.02.2027')).toBeNull();
  expect(parseFr('n’importe quoi')).toBeNull();
  expect(isoWeek('2027-01-01')).toBe(53);
  expect(isoWeek('2027-03-29')).toBe(13);
  expect(startOfUnit('2027-05-17', 'week')).toBe('2027-05-17');
  expect(startOfUnit('2027-05-19', 'week')).toBe('2027-05-17');
  expect(endOfUnit('2027-02-10', 'quarter')).toBe('2027-03-31');
  expect(endOfUnit('2027-08-10', 'semester')).toBe('2027-12-31');
  expect(endOfUnit('2028-02-03', 'month')).toBe('2028-02-29');
  expect(addUnits('2027-01-31', 'month', 1)).toBe('2027-02-28');
  expect(compareISO('2027-01-02', '2027-01-01')).toBe(1);
  expect(dayOfWeek('2027-01-03')).toBe(0);
});
