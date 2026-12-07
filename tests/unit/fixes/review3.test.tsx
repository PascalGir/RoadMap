import { render, screen } from '@testing-library/react';
import { createWorkCalendar } from '../../../src/domain/calendar';
import { shiftItems } from '../../../src/domain/edit';
import { newProject, newActivity, newMilestone, firmDay, defaultViewSettings, type Activity, type Milestone } from '../../../src/domain/model';
import { layoutExecutive } from '../../../src/view/executive/layoutExecutive';
import { layoutFor } from '../../../src/view/viewLayout';
import { getTheme } from '../../../src/view/themes';
import { pngScaleFor } from '../../../src/export/exportPng';
import { Toolbar } from '../../../src/ui/editor/Toolbar';
import type { Shape } from '../../../src/view/scene';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });

it('C1 : une bande décale tous ses éléments du même nombre de jours (calage mois)', () => {
  const A = newActivity({ id: 'A', name: 'A', start: firmDay('2027-04-12'), end: firmDay('2027-04-16') });
  const B = newActivity({ id: 'B', name: 'B', start: firmDay('2027-04-19'), end: firmDay('2027-04-23') });
  const M = newMilestone({ id: 'M', name: 'M', date: firmDay('2027-04-30') });
  const [a, b, m] = shiftItems([A, B, M], 28, cal, 'month') as [Activity, Activity, Milestone];
  expect([a.start!.date, b.start!.date, m.date!.date]).toEqual(['2027-05-12', '2027-05-19', '2027-05-31']);
  expect(a.end!.date).toBe('2027-05-19'); // 17.05.2027 = lundi de Pentecôte
});

it('I2 : un décalage d’un mois exact garde la précision mois, même calage jour', () => {
  const A = newActivity({ id: 'A', name: 'A',
    start: { date: '2027-04-01', rangeEnd: '2027-04-30', precision: 'month', certainty: 'estimated', origin: 'text' },
    end: { date: '2027-04-01', rangeEnd: '2027-04-30', precision: 'month', certainty: 'estimated', origin: 'text' } });
  const [a] = shiftItems([A], 30, cal, 'day') as [Activity];
  expect(a.start).toMatchObject({ date: '2027-05-01', precision: 'month' });
  expect(a.end).toMatchObject({ rangeEnd: '2027-05-31' });
  const [b] = shiftItems([A], 3, cal, 'day') as [Activity];
  expect(b.start!.precision).toBe('day');
});

it('I3 : le repère d’un jalon de l’Exécutive reste à sa vraie date près des bords', () => {
  const p = newProject('P');
  p.items.push(newActivity({ name: 'X', start: firmDay('2027-01-04'), end: firmDay('2027-06-30') }));
  p.items.push(newMilestone({ id: 'L', name: 'Lancement officiel du programme', major: true, date: firmDay('2027-01-04') }));
  const l = layoutExecutive(p, defaultViewSettings(), cal, getTheme('corporate'), '2026-12-07');
  const ev = l.scene.shapes.find((s): s is Extract<Shape, { kind: 'event' }> => s.kind === 'event')!;
  expect(ev.x).toBeCloseTo(l.scale.dateToX('2027-01-04') + l.scale.pxPerDay / 2, 3);
  expect(ev.boxX! - ev.w / 2).toBeGreaterThanOrEqual(0);
});

it('I4 : la Chronologie reste lisible à une échelle grossière', () => {
  const p = newProject('P');
  p.items.push(newMilestone({ name: 'Un jalon au libellé vraiment très long', date: firmDay('2027-01-04') }));
  p.items.push(newMilestone({ name: 'Mise en production générale', date: firmDay('2027-06-30') }));
  const theme = getTheme('corporate');
  const l = layoutFor('timeline', { project: p, settings: { ...defaultViewSettings(), scale: 'year', zoom: 0.25 }, cal, theme, today: '2026-12-07' });
  expect(l.scene.width).toBeGreaterThanOrEqual(600);
  for (const s of l.scene.shapes) if (s.kind === 'event') {
    const cx = s.boxX ?? s.x;
    expect(cx - s.w / 2).toBeGreaterThanOrEqual(0);
    expect(cx + s.w / 2).toBeLessThanOrEqual(l.scene.width);
  }
});

it('I6 : la résolution PNG est réduite sous les limites du navigateur', () => {
  expect(pngScaleFor(1000, 800, 2)).toBe(2);
  const s = pngScaleFor(15604, 9836, 2);
  expect(s).toBeLessThan(2);
  expect(15604 * 9836 * s * s).toBeLessThanOrEqual(16_000_000);
  expect(15604 * s).toBeLessThanOrEqual(16384);
  expect(pngScaleFor(43840, 9836, 3) * 43840).toBeLessThanOrEqual(16384);
});

it('I7 : échelle et zoom désactivés dans la vue Exécutive', () => {
  const noop = () => undefined;
  render(<Toolbar settings={defaultViewSettings()} onSettings={noop} canUndo={false} canRedo={false} undoLabel={null} redoLabel={null}
    onUndo={noop} onRedo={noop} onAddActivity={noop} onAddMilestone={noop} onAddPhase={noop} onAddLot={noop} onFit={noop} onGoTo={noop}
    onToday={noop} onCalendar={noop} onExport={noop} onPrint={noop} onAnalyze={noop} timeControls={false} />);
  expect(screen.getByLabelText('Échelle')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Zoom avant' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Ajuster au projet' })).toBeDisabled();
});
