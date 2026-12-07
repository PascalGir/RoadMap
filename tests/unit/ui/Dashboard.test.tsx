import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Dashboard from '../../../src/ui/dashboard/Dashboard';
import NewProject from '../../../src/ui/newproject/NewProject';
import { repo } from '../../../src/persistence/db';
import { newProject } from '../../../src/domain/model';

beforeEach(async () => {
  for (const p of await repo.listProjects()) await repo.deleteProject(p.id);
});

it('crée, liste, duplique, archive et supprime', async () => {
  await repo.saveProject(newProject('Migration'), null);
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  expect(await screen.findByText('Migration')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Dupliquer Migration' }));
  expect(await screen.findByText('Migration (copie)')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Archiver Migration' }));
  await waitFor(() => expect(screen.queryByText(/^Migration$/)).toBeNull());
  await userEvent.click(screen.getByRole('button', { name: 'Supprimer Migration (copie)' }));
  await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));
  await waitFor(async () => expect(await repo.listProjects()).toHaveLength(1));
  await userEvent.click(screen.getByRole('tab', { name: 'Archivés' }));
  expect(await screen.findByText('Migration')).toBeInTheDocument();
});

it("affiche les erreurs d'import", async () => {
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  const input = await screen.findByLabelText('Importer un fichier JSON');
  await userEvent.upload(input, new File(['{"a":1}'], 'x.json', { type: 'application/json' }));
  expect(await screen.findByText("Ce fichier n'est pas un export RoadMap Studio.")).toBeInTheDocument();
  expect(await repo.listProjects()).toHaveLength(0);
});

it('crée un projet vide et ouvre l’éditeur', async () => {
  render(
    <MemoryRouter initialEntries={['/nouveau']}>
      <Routes>
        <Route path="/nouveau" element={<NewProject />} />
        <Route path="/projet/:id" element={<p>éditeur ouvert</p>} />
      </Routes>
    </MemoryRouter>,
  );
  await userEvent.type(screen.getByLabelText('Nom du projet'), 'SAGA 25.4');
  await userEvent.type(screen.getByLabelText('Début (jj.mm.aaaa)'), '01.05.2027');
  await userEvent.type(screen.getByLabelText('Fin (jj.mm.aaaa)'), '01.01.2027');
  await userEvent.click(screen.getByRole('button', { name: 'Créer un projet vide' }));
  expect(screen.getByText('La fin doit être après le début.')).toBeInTheDocument();
  await userEvent.clear(screen.getByLabelText('Fin (jj.mm.aaaa)'));
  await userEvent.type(screen.getByLabelText('Fin (jj.mm.aaaa)'), '31.12.2027');
  await userEvent.click(screen.getByRole('button', { name: 'Créer un projet vide' }));
  expect(await screen.findByText('éditeur ouvert')).toBeInTheDocument();
  const [p] = await repo.listProjects();
  expect(p).toMatchObject({ name: 'SAGA 25.4', startDate: '2027-05-01', endDate: '2027-12-31' });
});
