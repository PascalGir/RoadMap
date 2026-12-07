import { render, screen, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { localRuleAnalyzer } from '../../../src/analysis/localAnalyzer';
import { toDraft } from '../../../src/analysis/draft';
import type { AnalysisDraft } from '../../../src/analysis/types';
import { ValidationView } from '../../../src/ui/validation/ValidationView';
import { newProject, newActivity, firmDay, type Project } from '../../../src/domain/model';
import { A1, CTX } from '../analysis/fixtures';

let last: AnalysisDraft | null = null;
function Harness({ initial, text, existing }: { initial: AnalysisDraft; text: string; existing?: Project }) {
  const [d, setD] = useState(initial);
  return <ValidationView text={text} draft={d} onChange={x => { last = x; setD(x); }} onGenerate={() => undefined} generateLabel="Générer les RoadMaps" existing={existing} />;
}
const setup = async (text = A1, existing?: Project) => {
  last = null;
  const d = toDraft(await localRuleAnalyzer.analyze(text, CTX), existing);
  render(<Harness initial={d} text={text} existing={existing} />);
  return d;
};
const row = (name: string) => screen.getAllByRole('row').find(r => within(r).queryByDisplayValue(name))!;

it("affiche le résumé et surligne l'extrait au survol", async () => {
  await setup();
  expect(screen.getByTestId('draft-summary')).toHaveTextContent('6 éléments · 4 dates déduites · 0 contradiction · 1 sans date · 0 doublon possible');
  fireEvent.mouseEnter(row('Mise en production'));
  expect(document.querySelector('mark')).toHaveTextContent('La mise en production est planifiée en mai 2027');
});

it('modifier une date dans la grille', async () => {
  await setup();
  const f = within(row('Migration technique')).getByLabelText('Début');
  await userEvent.clear(f);
  await userEvent.type(f, '31.02.2027{Enter}');
  expect(f).toHaveAttribute('aria-invalid', 'true');
  expect(last).toBeNull();
  await userEvent.clear(f);
  await userEvent.type(f, '08.02.2027{Enter}');
  expect(last!.rows.find(r => r.name === 'Migration technique')!.start).toMatchObject({ date: '2027-02-08', precision: 'day', origin: 'user' });
});

it('changer le type, supprimer, fusionner', async () => {
  await setup();
  await userEvent.click(within(row('Migration technique')).getByLabelText('Sélectionner'));
  await userEvent.click(within(row('Tests de non-régression')).getByLabelText('Sélectionner'));
  await userEvent.click(screen.getByRole('button', { name: 'Fusionner la sélection' }));
  expect(last!.rows.some(r => r.name === 'Tests de non-régression')).toBe(false);
  expect(last!.rows.some(r => r.name === 'Migration technique')).toBe(true);
  await userEvent.selectOptions(within(row('Validation métier')).getByLabelText('Type'), 'activity');
  expect(last!.rows.find(r => r.name === 'Validation métier')!.kind).toBe('activity');
  await userEvent.click(within(row('Suivi post-production')).getByRole('button', { name: 'Supprimer la ligne' }));
  expect(last!.rows.some(r => r.name === 'Suivi post-production')).toBe(false);
});

it('accepter les dates déduites', async () => {
  await setup();
  await userEvent.click(screen.getByRole('button', { name: 'Accepter toutes les dates déduites' }));
  expect(screen.getByTestId('draft-summary')).toHaveTextContent('0 date déduite');
});

it('doublon : choisir Fusionner', async () => {
  const p = newProject('P');
  p.items.push(newActivity({ name: 'Tests de non-régression', start: firmDay('2027-04-05'), end: firmDay('2027-04-09') }));
  await setup(A1, p);
  await userEvent.selectOptions(within(row('Tests de non-régression')).getByLabelText('Doublon'), 'merge');
  expect(last!.rows.find(r => r.name === 'Tests de non-régression')!.mergeMode).toBe('merge');
});

it('grille vide', async () => {
  last = null;
  render(<Harness initial={toDraft(await localRuleAnalyzer.analyze('Bonjour à tous.', CTX))} text="Bonjour à tous." />);
  expect(screen.getByText('Aucun élément reconnu. Ajoutez des lignes ou modifiez le texte.')).toBeInTheDocument();
});

it('review C2 : une fin avant le début est refusée dans la grille', async () => {
  await setup();
  const f = within(row('Migration technique')).getByLabelText('Fin');
  await userEvent.clear(f);
  await userEvent.type(f, '15.01.2027{Enter}');
  expect(f).toHaveAttribute('aria-invalid', 'true');
  expect(last).toBeNull();
});
