import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Editor from '../../../src/ui/editor/Editor';
import { repo } from '../../../src/persistence/db';
import { newProject } from '../../../src/domain/model';
import { applyAnalysis } from '../../../src/analysis/apply';
import { toDraft } from '../../../src/analysis/draft';
import { analyzeText } from '../../../src/analysis/localAnalyzer';
import { A1, CTX } from '../analysis/fixtures';

beforeEach(async () => { for (const x of await repo.listProjects()) await repo.deleteProject(x.id); });

it('onglets et comparaison', async () => {
  const p = applyAnalysis(newProject(''), toDraft(analyzeText(A1, CTX)), A1, 'local-rules', new Date().toISOString());
  await repo.saveProject(p, null);
  const { container } = render(<MemoryRouter initialEntries={[`/projet/${p.id}`]}><Routes><Route path="/projet/:id" element={<Editor />} /></Routes></MemoryRouter>);
  await screen.findByRole('toolbar');
  await userEvent.click(screen.getByRole('tab', { name: 'Chronologie' }));
  await waitFor(() => expect(container.querySelector('.view-canvas [data-kind="event"]')).not.toBeNull());
  expect(screen.getByText(/élément sans date/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Comparer les vues' }));
  const dialog = screen.getByRole('dialog', { name: 'Comparer les vues' });
  expect(within(dialog).getAllByRole('button', { name: /·/ })).toHaveLength(6);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Exécutive · Moderne' }));
  expect(screen.getByRole('tab', { name: 'Exécutive' })).toHaveAttribute('aria-selected', 'true');
  await waitFor(async () => expect((await repo.getViewSettings(p.id, p.roadmaps[0].id, 'gantt')).theme).toBe('modern'));
  expect(container.querySelector('.view-canvas [data-kind="phaseBand"]')).not.toBeNull();
});

it('ouvre la comparaison après génération (?choisir=1)', async () => {
  const p = applyAnalysis(newProject(''), toDraft(analyzeText(A1, CTX)), A1, 'local-rules', new Date().toISOString());
  await repo.saveProject(p, null);
  render(<MemoryRouter initialEntries={[`/projet/${p.id}?choisir=1`]}><Routes><Route path="/projet/:id" element={<Editor />} /></Routes></MemoryRouter>);
  expect(await screen.findByRole('dialog', { name: 'Comparer les vues' })).toBeInTheDocument();
});
