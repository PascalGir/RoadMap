import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createWorkCalendar } from '../../../src/domain/calendar';
import { newProject, newActivity, firmDay } from '../../../src/domain/model';
import { useProjectStore } from '../../../src/state/store';
import { PropertiesPanel } from '../../../src/ui/editor/PropertiesPanel';
import type { Command } from '../../../src/state/commands';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const s = () => useProjectStore.getState();
const run = (c: Command) => { try { s().dispatch(c); return null; } catch (e) { return (e as Error).message; } };

function Panel() {
  const project = useProjectStore(x => x.project)!;
  const selection = useProjectStore(x => x.selection);
  return <PropertiesPanel project={project} selection={selection} cal={cal} run={run} onRequestDelete={() => undefined} onClose={() => undefined} />;
}

function setup() {
  const p = newProject('P');
  const a = newActivity({ id: 'A', name: 'A', start: firmDay('2027-03-22'), end: firmDay('2027-03-22') });
  p.items.push(a);
  s().load(p);
  s().select(['A']);
  render(<Panel />);
}

it('modifier la durée déplace la fin en jours ouvrés (une entrée d’historique)', async () => {
  setup();
  const d = screen.getByLabelText('Durée (j. ouvrés)');
  await userEvent.clear(d);
  await userEvent.type(d, '10{Enter}');
  expect(screen.getByLabelText('Fin')).toHaveValue('06.04.2027');
  expect(s().revision).toBe(1);
});

it('refuse une URL javascript:', async () => {
  setup();
  await userEvent.type(screen.getByLabelText('Adresse du lien'), 'javascript:alert(1)');
  await userEvent.click(screen.getByRole('button', { name: 'Ajouter le lien' }));
  expect(screen.getByText('Seuls les liens http et https sont acceptés.')).toBeInTheDocument();
  expect(s().project!.items[0].links).toEqual([]);
  await userEvent.clear(screen.getByLabelText('Adresse du lien'));
  await userEvent.type(screen.getByLabelText('Adresse du lien'), 'https://jira.example.ch/browse/SAGA-1');
  await userEvent.click(screen.getByRole('button', { name: 'Ajouter le lien' }));
  expect(screen.getByRole('link', { name: 'https://jira.example.ch/browse/SAGA-1' })).toHaveAttribute('rel', 'noopener noreferrer');
});

it('date invalide → pas de commande', async () => {
  setup();
  const f = screen.getByLabelText('Début');
  await userEvent.clear(f);
  await userEvent.type(f, '31.02.2027{Enter}');
  expect(screen.getByText('Date invalide (format jj.mm.aaaa).')).toBeInTheDocument();
  expect(s().revision).toBe(0);
});

it('fin avant début refusée', async () => {
  setup();
  const f = screen.getByLabelText('Fin');
  await userEvent.clear(f);
  await userEvent.type(f, '01.03.2027{Enter}');
  expect(screen.getByText('La fin doit être après le début.')).toBeInTheDocument();
  expect(s().revision).toBe(0);
});

it('sans sélection : panneau du projet', async () => {
  setup();
  s().select([]);
  expect(await screen.findByLabelText('Nom du projet')).toHaveValue('P');
});
