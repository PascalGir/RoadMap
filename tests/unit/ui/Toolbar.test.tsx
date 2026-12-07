import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Editor from '../../../src/ui/editor/Editor';
import { repo } from '../../../src/persistence/db';
import { newProject, newActivity, firmDay } from '../../../src/domain/model';
import { useProjectStore } from '../../../src/state/store';
import { fitToRange } from '../../../src/view/timescale';

async function open() {
  const p = newProject('P');
  p.items.push(newActivity({ id: 'A', name: 'A', start: firmDay('2027-01-04'), end: firmDay('2027-01-08') }));
  p.items.push(newActivity({ id: 'B', name: 'B', start: firmDay('2027-05-03'), end: firmDay('2027-05-31') }));
  await repo.saveProject(p, null);
  render(<MemoryRouter initialEntries={[`/projet/${p.id}`]}><Routes><Route path="/projet/:id" element={<Editor />} /></Routes></MemoryRouter>);
  await screen.findByRole('toolbar');
  return p;
}

beforeEach(async () => { for (const x of await repo.listProjects()) await repo.deleteProject(x.id); });

it('Ctrl+Z désactivé dans un champ texte, actif ailleurs', async () => {
  await open();
  await userEvent.click(screen.getByRole('button', { name: '+ Activité' }));
  expect(useProjectStore.getState().project!.items).toHaveLength(3);
  screen.getByLabelText('Nom').focus();
  await userEvent.keyboard('{Control>}z{/Control}');
  expect(useProjectStore.getState().project!.items).toHaveLength(3);
  (document.activeElement as HTMLElement).blur();
  await userEvent.keyboard('{Control>}z{/Control}');
  expect(useProjectStore.getState().project!.items).toHaveLength(2);
});

it('Ajuster au projet utilise l’étendue des éléments datés', async () => {
  const p = await open();
  await userEvent.click(screen.getByRole('button', { name: 'Ajuster au projet' }));
  const expected = fitToRange('2027-01-04', '2027-05-31', 400);
  await waitFor(async () => {
    const vs = await repo.getViewSettings(p.id, p.roadmaps[0].id, 'gantt');
    expect(vs.scale).toBe(expected.scale);
  });
  expect((screen.getByLabelText('Échelle') as HTMLSelectElement).value).toBe(expected.scale);
});

it('Zoom avant / arrière bornés', async () => {
  await open();
  for (let i = 0; i < 12; i++) await userEvent.click(screen.getByRole('button', { name: 'Zoom avant' }));
  expect(screen.getByRole('button', { name: 'Zoom avant' })).toBeDisabled();
  expect(screen.getByText(/zoom 400 %/)).toBeInTheDocument();
});
