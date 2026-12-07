import { easterSunday, holidaysFor, createWorkCalendar } from '../../../src/domain/calendar';

it('Pâques', () => {
  expect(easterSunday(2026)).toBe('2026-04-05');
  expect(easterSunday(2027)).toBe('2027-03-28');
  expect(easterSunday(2028)).toBe('2028-04-16');
  expect(easterSunday(2029)).toBe('2029-04-01');
  expect(easterSunday(2030)).toBe('2030-04-21');
});

it('fériés vaudois 2027', () => {
  expect(holidaysFor(2027, 'vd').map(h => h.date)).toEqual([
    '2027-01-01', '2027-01-02', '2027-03-26', '2027-03-29', '2027-05-06',
    '2027-05-17', '2027-08-01', '2027-09-20', '2027-12-25',
  ]);
  expect(holidaysFor(2027, 'none')).toEqual([]);
});

it('jours ouvrés', () => {
  const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
  expect(cal.workingDaysBetween('2027-03-22', '2027-04-02')).toBe(8);
  expect(cal.workingDaysBetween('2027-04-02', '2027-03-22')).toBe(0);
  expect(cal.endForDuration('2027-03-22', 10)).toBe('2027-04-06');
  expect(cal.nextWorkingDay('2027-03-26')).toBe('2027-03-30');
  expect(cal.prevWorkingDay('2027-03-29')).toBe('2027-03-25');
  expect(cal.nearestWorkingDay('2027-03-27')).toBe('2027-03-25');
  expect(cal.nonWorkingLabel('2027-09-20')).toBe('Lundi du Jeûne fédéral');
  expect(cal.nonWorkingLabel('2027-03-27')).toBe('Week-end');
  expect(cal.nonWorkingLabel('2027-03-30')).toBeNull();
  const cal2 = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'none', extraNonWorkingDays: [{ date: '2027-04-01', label: 'Gel MEP' }] });
  expect(cal2.workingDaysBetween('2027-03-22', '2027-04-02')).toBe(9);
  expect(cal2.nonWorkingLabel('2027-04-01')).toBe('Gel MEP');
});
