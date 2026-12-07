import { createWorkCalendar } from '../../../src/domain/calendar';
import { newActivity, newMilestone, firmDay, type DateValue } from '../../../src/domain/model';
import { moveActivity, resizeActivity, setDuration, placeUndated, moveMilestone, milestoneDate, durationOf, snapDate, activitySpan, nonWorkingWarning } from '../../../src/domain/edit';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const fromText = (date: string, precision: DateValue['precision'], rangeEnd?: string, certainty: DateValue['certainty'] = 'firm'): DateValue =>
  ({ date, rangeEnd, precision, certainty, origin: 'text', sourceRef: { sourceId: 's', start: 0, end: 5, excerpt: 'avril' } });

it('déplacement au jour : conserve la durée ouvrée par-dessus Pâques', () => {
  const a = newActivity({ name: 'Tests', start: firmDay('2027-03-15'), end: firmDay('2027-03-25') });
  expect(durationOf(a, cal)).toBe(9);
  const moved = moveActivity(a, '2027-03-22', cal, 'day');
  expect(moved.start!.date).toBe('2027-03-22');
  expect(moved.end!.date).toBe('2027-04-05');
  expect(durationOf(moved, cal)).toBe(9);
});

it('estimation déplacée reste estimation, précision mois conservée par calage mois', () => {
  const a = newActivity({ name: 'Tests', start: fromText('2027-04-01', 'month', '2027-04-30', 'estimated'), end: fromText('2027-04-01', 'month', '2027-04-30', 'estimated') });
  const m = moveActivity(a, '2027-05-01', cal, 'month');
  expect(m.start).toMatchObject({ date: '2027-05-01', precision: 'month', certainty: 'estimated', origin: 'user' });
  expect(m.end).toMatchObject({ date: '2027-05-01', rangeEnd: '2027-05-31', precision: 'month' });
  expect(m.start!.sourceRef?.excerpt).toBe('avril');
});

it('déplacement hors unité : précision jour, durée ouvrée conservée', () => {
  const a = newActivity({ name: 'X', start: fromText('2027-04-01', 'month', '2027-04-30'), end: fromText('2027-04-01', 'month', '2027-04-30') });
  const m = moveActivity(a, '2027-04-12', cal, 'day');
  expect(m.start).toMatchObject({ date: '2027-04-12', precision: 'day' });
  expect(m.start!.rangeEnd).toBeUndefined();
  expect(m.end!.rangeEnd).toBeUndefined();
  expect(durationOf(m, cal)).toBe(cal.workingDaysBetween('2027-04-01', '2027-04-30'));
});

it('calage : début sur samedi → lundi ; fin sur lundi de Pâques → jeudi précédent', () => {
  expect(snapDate('2027-04-03', 'day', 'start', cal)).toBe('2027-04-05');
  expect(snapDate('2027-03-29', 'day', 'end', cal)).toBe('2027-03-25');
  expect(snapDate('2027-03-29', 'off', 'end', cal)).toBe('2027-03-29');
  expect(snapDate('2027-04-14', 'week', 'start', cal)).toBe('2027-04-12');
  expect(snapDate('2027-04-14', 'month', 'end', cal)).toBe('2027-03-31');
  expect(snapDate('2027-04-20', 'month', 'end', cal)).toBe('2027-04-30');
});

it('redimensionnement refusé sous 1 jour ouvré', () => {
  const a = newActivity({ name: 'A', start: firmDay('2027-04-05'), end: firmDay('2027-04-09') });
  expect(resizeActivity(a, 'end', '2027-04-02', cal, 'day')).toBe(a);
  expect(resizeActivity(a, 'end', '2027-04-07', cal, 'day').end!.date).toBe('2027-04-07');
  expect(resizeActivity(a, 'start', '2027-04-06', cal, 'day').start!.date).toBe('2027-04-06');
});

it('setDuration et placeUndated en jours ouvrés', () => {
  const a = newActivity({ name: 'A', start: firmDay('2027-03-22'), end: firmDay('2027-03-22') });
  expect(setDuration(a, 10, cal).end!.date).toBe('2027-04-06');
  const u = placeUndated(newActivity({ name: 'Suivi' }), '2027-06-01', 10, cal);
  expect(u.start!.date).toBe('2027-06-01');
  expect(u.end!.date).toBe('2027-06-14');
});

it('jalon calé sur le jour ouvré le plus proche', () => {
  const m = newMilestone({ name: 'MEP', date: firmDay('2027-05-03') });
  expect(milestoneDate(moveMilestone(m, '2027-05-17', cal, 'day'))).toBe('2027-05-18');
  expect(milestoneDate(moveMilestone(m, '2027-05-17', cal, 'off'))).toBe('2027-05-17');
});

it('étendue, demi-datation et avertissement non ouvré', () => {
  expect(activitySpan(newActivity({ name: 'A', start: firmDay('2027-04-01'), end: null }))).toBeNull();
  const w = newActivity({ name: 'W', start: firmDay('2027-04-03'), end: firmDay('2027-04-09') });
  expect(nonWorkingWarning(w, cal)).toBe('tombe sur un jour non ouvré');
  expect(nonWorkingWarning(newActivity({ name: 'OK', start: firmDay('2027-04-05'), end: firmDay('2027-04-09') }), cal)).toBeNull();
});
