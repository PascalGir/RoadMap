import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { newProject, newActivity, firmDay } from '../../../src/domain/model';
import { useProjectStore } from '../../../src/state/store';
import { DependenciesSection } from '../../../src/ui/editor/DependenciesSection';
import type { Command } from '../../../src/state/commands';

const s = () => useProjectStore.getState();
const run = (c: Command) => { try { s().dispatch(c); return null; } catch (e) { return (e as Error).message; } };

function Section({ id }: { id: string }) {
  const project = useProjectStore(x => x.project)!;
  return <DependenciesSection project={project} item={project.items.find(i => i.id === id)!} run={run} />;
}

beforeEach(() => {
  const p = newProject('P');
  p.items.push(newActivity({ id: 'A', name: 'Dév', start: firmDay('2027-04-01'), end: firmDay('2027-04-09') }));
  p.items.push(newActivity({ id: 'B', name: 'Tests', start: firmDay('2027-04-12'), end: firmDay('2027-04-16') }));
  s().load(p);
});

it("dépendance : ajout, boucle refusée, suppression", async () => {
  const { unmount } = render(<Section id="A" />);
  await userEvent.selectOptions(screen.getByLabelText('Ajouter un successeur'), 'B');
  expect(s().project!.dependencies).toMatchObject([{ fromId: 'A', toId: 'B', type: 'FS', origin: 'user' }]);
  expect(screen.getByText(/Précède/)).toBeInTheDocument();
  expect(screen.getByText('Tests')).toBeInTheDocument();
  unmount();
  render(<Section id="B" />);
  expect(screen.getByRole('listitem')).toHaveTextContent('Dév');
  await userEvent.selectOptions(screen.getByLabelText('Ajouter un successeur'), 'A');
  expect(screen.getByText('Cette dépendance créerait une boucle')).toBeInTheDocument();
  expect(s().project!.dependencies).toHaveLength(1);
  await userEvent.click(screen.getByRole('button', { name: 'Retirer la dépendance avec Dév' }));
  expect(s().project!.dependencies).toHaveLength(0);
});
