import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createWorkCalendar } from '../../../src/domain/calendar';
import { snapDate, moveActivity, moveMilestone, milestoneDate } from '../../../src/domain/edit';
import { newProject, newActivity, newMilestone, firmDay, defaultViewSettings } from '../../../src/domain/model';
import { createAutosaver } from '../../../src/persistence/autosave';
import { repo } from '../../../src/persistence/db';
import { exportProjectJson, importProjectJson } from '../../../src/persistence/exchange';
import { useProjectStore } from '../../../src/state/store';
import { ErrorBoundary } from '../../../src/ui/common/ErrorBoundary';
import { CommitField } from '../../../src/ui/editor/fields';
import { PropertiesPanel } from '../../../src/ui/editor/PropertiesPanel';
import Editor from '../../../src/ui/editor/Editor';
import type { Command } from '../../../src/state/commands';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const s = () => useProjectStore.getState();

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

it('review#1 : le bouton de secours exporte encore après le démontage de l’éditeur', async () => {
  s().load(newProject('Secours'));
  const created = vi.fn(() => 'blob:x');
  (URL as any).createObjectURL = created;
  (URL as any).revokeObjectURL = () => undefined;
  function Closer() { useEffect(() => () => s().close(), []); return null; }
  function Thrower({ crash }: { crash: boolean }) { if (crash) throw new Error('boom'); return null; }
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { rerender } = render(<ErrorBoundary><Closer /><Thrower crash={false} /></ErrorBoundary>);
  rerender(<ErrorBoundary><Closer /><Thrower crash /></ErrorBoundary>);
  expect(s().project).toBeNull();
  await userEvent.click(await screen.findByRole('button', { name: 'Exporter une copie de secours' }));
  expect(created).toHaveBeenCalledTimes(1);
});

it('review#2 : la sauvegarde utilise la valeur au moment de schedule, même si un enregistrement est en cours', async () => {
  const saved: string[] = [];
  let release!: () => void;
  const first = new Promise<void>(r => { release = r; });
  const a = createAutosaver<string>(async v => { saved.push(v); if (saved.length === 1) await first; }, 10);
  a.schedule('v1');
  await new Promise(r => setTimeout(r, 20));
  a.schedule('v2');
  const f = a.flush();
  release();
  await f;
  expect(saved).toEqual(['v1', 'v2']);
  expect(a.state()).toBe('saved');
});

it('review#4 : des réglages d’affichage invalides sont écartés à l’import et à la lecture', async () => {
  const p = newProject('X');
  const raw = JSON.parse(exportProjectJson(p, {}));
  raw.settings = { [`${p.roadmaps[0].id}|gantt`]: { scale: 'decade', zoom: 'x' }, [`${p.roadmaps[0].id}|timeline`]: { ...defaultViewSettings(), scale: 'month' } };
  const r = importProjectJson(JSON.stringify(raw), new Set());
  expect(r.ok && Object.keys(r.settings)).toEqual([`${p.roadmaps[0].id}|timeline`]);
  await repo.saveProject(p, null);
  await repo.putAllViewSettings(p.id, { [`${p.roadmaps[0].id}|gantt`]: { scale: 'decade', zoom: 'x' } as any });
  const vs = await repo.getViewSettings(p.id, p.roadmaps[0].id, 'gantt');
  expect(vs.scale).toBe('week');
  expect(vs.zoom).toBe(1);
  await repo.deleteProject(p.id);
});

it('review#5 : Échap annule la saisie sans la valider', async () => {
  const onCommit = vi.fn(() => null);
  render(<CommitField label="Nom" value="ancien" onCommit={onCommit} />);
  const f = screen.getByLabelText('Nom');
  await userEvent.clear(f);
  await userEvent.type(f, 'nouveau{Escape}');
  expect(onCommit).not.toHaveBeenCalled();
  expect(f).toHaveValue('ancien');
});

it('review#6 : le calage grossier va à la limite la plus proche', () => {
  expect(snapDate('2027-03-18', 'month', 'start', cal)).toBe('2027-04-01');
  expect(snapDate('2027-03-10', 'month', 'start', cal)).toBe('2027-03-01');
  const a = newActivity({ name: 'A', start: firmDay('2027-03-15'), end: firmDay('2027-03-19') });
  expect(moveActivity(a, '2027-03-18', cal, 'month').start!.date >= '2027-03-15').toBe(true);
  const m = newMilestone({ name: 'MEP', date: { date: '2027-04-01', rangeEnd: '2027-04-30', precision: 'month', certainty: 'firm', origin: 'text' } });
  expect(milestoneDate(moveMilestone(m, '2027-05-01', cal, 'month'))).toBe('2027-04-30');
  expect(milestoneDate(moveMilestone(m, '2027-05-25', cal, 'month'))).toBe('2027-05-31');
});

it('review#11 : une durée démesurée est refusée sans figer l’onglet', async () => {
  const p = newProject('P');
  p.items.push(newActivity({ id: 'A', name: 'A', start: firmDay('2027-03-22'), end: firmDay('2027-03-22') }));
  s().load(p); s().select(['A']);
  const run = (c: Command) => { try { s().dispatch(c); return null; } catch (e) { return (e as Error).message; } };
  function Panel() { const pr = useProjectStore(x => x.project)!; return <PropertiesPanel project={pr} selection={['A']} cal={cal} run={run} onRequestDelete={() => undefined} onClose={() => undefined} />; }
  render(<Panel />);
  const d = screen.getByLabelText('Durée (j. ouvrés)');
  await userEvent.clear(d);
  await userEvent.type(d, '1000000000{Enter}');
  expect(screen.getByText(/au plus 10 000/)).toBeInTheDocument();
  expect(s().revision).toBe(0);
  expect(cal.endForDuration('2027-01-04', 1e9) <= '2066-12-31').toBe(true);
});

it('review#3 : quitter avec une sauvegarde en échec demande confirmation', async () => {
  for (const x of await repo.listProjects()) await repo.deleteProject(x.id);
  const p = newProject('Perte');
  await repo.saveProject(p, null);
  render(
    <MemoryRouter initialEntries={[`/projet/${p.id}`]}>
      <Routes><Route path="/projet/:id" element={<Editor />} /><Route path="/" element={<p>tableau de bord</p>} /></Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('toolbar');
  vi.spyOn(repo, 'saveProject').mockRejectedValue(new Error('quota'));
  await userEvent.click(screen.getByRole('button', { name: '+ Activité' }));
  await waitFor(() => expect(screen.getByTestId('save-state')).toHaveTextContent("Erreur d'enregistrement"), { timeout: 3000 });
  const ev = new Event('beforeunload', { cancelable: true });
  act(() => { window.dispatchEvent(ev); });
  expect(ev.defaultPrevented).toBe(true);
  await userEvent.click(screen.getByRole('link', { name: '← Mes projets' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('pas été enregistrées');
  expect(screen.queryByText('tableau de bord')).toBeNull();
});
