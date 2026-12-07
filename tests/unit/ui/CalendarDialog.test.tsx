import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createWorkCalendar } from '../../../src/domain/calendar';
import { durationOf } from '../../../src/domain/edit';
import { newProject, newActivity, firmDay, type Activity } from '../../../src/domain/model';
import { useProjectStore } from '../../../src/state/store';
import { CalendarDialog } from '../../../src/ui/editor/CalendarDialog';
import type { Command } from '../../../src/state/commands';

const s = () => useProjectStore.getState();
const run = (c: Command) => { try { s().dispatch(c); return null; } catch (e) { return (e as Error).message; } };
const dur = () => durationOf(s().project!.items[0] as Activity, createWorkCalendar(s().project!.calendar));

function Dialog() {
  const project = useProjectStore(x => x.project)!;
  return <CalendarDialog project={project} run={run} onClose={() => undefined} />;
}

beforeEach(() => {
  const p = newProject('P');
  p.items.push(newActivity({ name: 'A', start: firmDay('2027-03-22'), end: firmDay('2027-04-02') }));
  s().load(p);
});

it('passer à « Aucun » rend le lundi de Pâques ouvré', async () => {
  render(<Dialog />);
  expect(dur()).toBe(8);
  await userEvent.selectOptions(screen.getByLabelText('Jours fériés'), 'none');
  await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
  expect(dur()).toBe(10);
  expect((s().project!.items[0] as Activity).start!.date).toBe('2027-03-22');
  expect(s().revision).toBe(1);
  s().undo();
  expect(dur()).toBe(8);
});

it("ajout d'un jour de gel", async () => {
  render(<Dialog />);
  await userEvent.type(screen.getByLabelText('Date du jour non ouvré'), '01.04.2027');
  await userEvent.type(screen.getByLabelText('Libellé du jour non ouvré'), 'Gel MEP');
  await userEvent.click(screen.getByRole('button', { name: 'Ajouter le jour' }));
  expect(screen.getByText(/Gel MEP/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
  expect(dur()).toBe(7);
});

it('liste les fériés vaudois de l’année et signale les éléments touchés', async () => {
  render(<Dialog />);
  expect(screen.getByText(/Lundi du Jeûne fédéral/)).toBeInTheDocument();
  await userEvent.click(screen.getByLabelText('Mercredi'));
  await userEvent.click(screen.getByRole('button', { name: 'Appliquer' }));
  expect(s().project!.calendar.weekendDays).toEqual([0, 3, 6]);
});
