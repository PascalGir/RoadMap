import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import NewProject from '../../../src/ui/newproject/NewProject';
import { repo } from '../../../src/persistence/db';
import { A2 } from '../analysis/fixtures';

beforeEach(async () => { for (const p of await repo.listProjects()) await repo.deleteProject(p.id); });

const renderNew = () => render(
  <MemoryRouter initialEntries={['/nouveau']}>
    <Routes>
      <Route path="/nouveau" element={<NewProject />} />
      <Route path="/projet/:id" element={<p>éditeur ouvert</p>} />
    </Routes>
  </MemoryRouter>,
);

it('nouveau projet : analyser, valider, générer', async () => {
  renderNew();
  await userEvent.click(screen.getByLabelText('Texte du projet'));
  await userEvent.paste(A2);
  await userEvent.click(screen.getByRole('button', { name: 'Analyser mon projet' }));
  expect(await screen.findByTestId('draft-summary')).toHaveTextContent('5 éléments');
  expect(screen.getByLabelText('Nom du projet')).toHaveValue('SAGA 25.4');
  await userEvent.click(screen.getByRole('button', { name: 'Générer les RoadMaps' }));
  expect(await screen.findByText('éditeur ouvert')).toBeInTheDocument();
  const [s] = await repo.listProjects();
  const p = (await repo.getProject(s.id))!;
  expect(p.name).toBe('SAGA 25.4');
  expect(p.items).toHaveLength(5);
  expect(p.groups.map(g => g.name)).toEqual(['Préparation']);
  expect(p.sources).toHaveLength(1);
});

it('texte vide : Analyser désactivé', () => {
  renderNew();
  expect(screen.getByRole('button', { name: 'Analyser mon projet' })).toBeDisabled();
});

it('un nom saisi n’est pas remplacé par l’analyse', async () => {
  renderNew();
  await userEvent.type(screen.getByLabelText('Nom du projet'), 'Mon nom');
  await userEvent.click(screen.getByLabelText('Texte du projet'));
  await userEvent.paste(A2);
  await userEvent.click(screen.getByRole('button', { name: 'Analyser mon projet' }));
  await screen.findByTestId('draft-summary');
  expect(screen.getByLabelText('Nom du projet')).toHaveValue('Mon nom');
});
