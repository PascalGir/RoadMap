import { createWorkCalendar } from '../../../src/domain/calendar';
import { newProject, newActivity, newMilestone, newGroup, firmDay, defaultViewSettings } from '../../../src/domain/model';
import { getTheme } from '../../../src/view/themes';
import { layoutFor } from '../../../src/view/viewLayout';
import { sceneToSvgString, GANTT_LABEL_WIDTH } from '../../../src/export/exportSvg';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
function proj() {
  const p = newProject('R&D <pilote> "2027"');
  const g = newGroup('phase', 'Phase <1>', 0);
  p.groups.push(g);
  p.items.push(newActivity({ name: 'R&D <pilote> "test" 🚀', phaseId: g.id, start: firmDay('2027-02-01'), end: firmDay('2027-03-31') }));
  p.items.push(newMilestone({ name: 'MEP & bascule', major: true, date: firmDay('2027-05-31') }));
  return p;
}

it('SVG valide, complet et sans poignées (trois vues, deux thèmes)', () => {
  for (const view of ['gantt', 'timeline', 'executive'] as const) {
    for (const t of ['corporate', 'modern'] as const) {
      const theme = getTheme(t);
      const l = layoutFor(view, { project: proj(), settings: { ...defaultViewSettings(), theme: t }, cal, theme, today: '2027-01-10' });
      const svg = sceneToSvgString(l.scene, theme, '#ffffff', view === 'gantt' ? { rows: l.rows } : undefined);
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
      expect(svg.startsWith('<?xml')).toBe(true);
      expect(svg).not.toContain('data-handle');
      expect(svg).toContain('R&amp;D &lt;pilote&gt;');
      const root = doc.documentElement;
      const expectedW = l.scene.width + (view === 'gantt' ? GANTT_LABEL_WIDTH : 0);
      expect(Number(root.getAttribute('width'))).toBe(expectedW);
    }
  }
});

it('fond transparent : pas de rectangle de fond plein', () => {
  const theme = getTheme('corporate');
  const l = layoutFor('timeline', { project: proj(), settings: defaultViewSettings(), cal, theme, today: '2027-01-10' });
  const opaque = sceneToSvgString(l.scene, theme, '#ffffff');
  const clear = sceneToSvgString(l.scene, theme, 'transparent');
  expect(opaque).toContain('data-export-background');
  expect(clear).not.toContain('data-export-background');
});

it('Gantt : la colonne des libellés est incluse', () => {
  const theme = getTheme('corporate');
  const l = layoutFor('gantt', { project: proj(), settings: defaultViewSettings(), cal, theme, today: '2027-01-10' });
  const svg = sceneToSvgString(l.scene, theme, '#ffffff', { rows: l.rows });
  expect(svg).toContain('Phase &lt;1&gt;');
});
