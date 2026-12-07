import { render } from '@testing-library/react';
import { getTheme, contrastRatio, readableTextOn, milestoneIcon } from '../../../src/view/themes';
import { createWorkCalendar } from '../../../src/domain/calendar';
import { newProject, newActivity, newGroup, newMilestone, firmDay, defaultViewSettings, type Project } from '../../../src/domain/model';
import { createTimeScale } from '../../../src/view/timescale';
import { layoutGantt } from '../../../src/view/gantt/layoutGantt';
import { SceneSvg } from '../../../src/view/render/SceneSvg';
import type { Shape } from '../../../src/view/scene';

const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const ts = createTimeScale('2027-01-01', 'week', 1);
function proj(): Project {
  const p = newProject('P');
  const g1 = newGroup('phase', 'P1', 0), g2 = newGroup('phase', 'P2', 1);
  p.groups.push(g1, g2);
  p.items.push(newActivity({ id: 'A', name: 'A', phaseId: g2.id, start: firmDay('2027-04-01'), end: firmDay('2027-04-09') }));
  p.items.push(newMilestone({ id: 'M', name: 'Livraison', category: 'livraison', phaseId: g1.id, date: firmDay('2027-04-15') }));
  return p;
}
const lay = (theme: 'corporate' | 'modern') =>
  layoutGantt(proj(), defaultViewSettings(), ts, cal, getTheme(theme), { start: '2027-01-01', end: '2027-12-31' }, '2027-01-04');
const bar = (l: ReturnType<typeof lay>) => l.scene.shapes.find(s => s.kind === 'bar' && s.id === 'A') as Extract<Shape, { kind: 'bar' }>;

it('contraste AA du texte sur les palettes des deux thèmes', () => {
  for (const t of [getTheme('corporate'), getTheme('modern')]) {
    for (const c of [...t.phasePalette, t.colors.bar, t.colors.milestone]) {
      expect(contrastRatio(readableTextOn(c), c)).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 0);
});

it('changer de thème ne change pas la géométrie temporelle', () => {
  const c = bar(lay('corporate')), m = bar(lay('modern'));
  expect([c.x, c.w]).toEqual([m.x, m.w]);
  expect(m.h).toBeGreaterThan(c.h);
});

it('couleur : unie en Corporate, par phase en Moderne', () => {
  expect(bar(lay('corporate')).color).toBe(getTheme('corporate').colors.bar);
  expect(bar(lay('modern')).color).toBe(getTheme('modern').phasePalette[1]);
});

it('carte de jalon et pictogramme en Moderne seulement', () => {
  const { container: m } = render(<SceneSvg scene={lay('modern').scene} theme={getTheme('modern')} selection={[]} interactive={false} />);
  expect(m.querySelector('.ms-card')).not.toBeNull();
  expect(m.textContent).toContain(milestoneIcon('Livraison', 'livraison'));
  const { container: c } = render(<SceneSvg scene={lay('corporate').scene} theme={getTheme('corporate')} selection={[]} interactive={false} />);
  expect(c.querySelector('.ms-card')).toBeNull();
});

it('pictogrammes par catégorie ou mot-clé', () => {
  expect(milestoneIcon('Mise en production', undefined)).toBe(milestoneIcon('MEP', 'mep'));
  expect(milestoneIcon('Validation métier', undefined)).not.toBe(milestoneIcon('Mise en production', undefined));
});
