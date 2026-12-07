import { render, screen } from '@testing-library/react';
import { SceneSvg } from '../../../src/view/render/SceneSvg';
import { corporateTheme } from '../../../src/view/themes/corporate';
import type { Scene } from '../../../src/view/scene';

const scene: Scene = { width: 400, height: 100, headerHeight: 0, shapes: [
  { kind: 'bar', id: 'a', x: 10, y: 10, w: 100, h: 20, label: 'Tests', color: '#1f3a5f', estimated: true, summary: false, warning: null, handles: ['move-x', 'resize-start', 'resize-end'] },
  { kind: 'milestone', id: 'm', x: 200, y: 50, size: 14, label: 'MEP', color: '#c0392b', shape: 'diamond', estimated: false, warning: 'tombe sur un jour non ouvré', handles: ['move-x'] },
] };

it('dessine barres, jalons et poignées selon le mode', () => {
  const { container, rerender } = render(<SceneSvg scene={scene} theme={corporateTheme} selection={['a']} interactive />);
  expect(container.querySelector('[data-id="a"][data-kind="bar"]')).not.toBeNull();
  expect(container.querySelectorAll('[data-handle]')).toHaveLength(2);
  expect(screen.getByText('MEP')).toBeInTheDocument();
  expect(container.querySelector('title')?.textContent).toBe('tombe sur un jour non ouvré');
  expect(container.querySelector('[data-id="a"] [fill="url(#rs-estimated)"]')).not.toBeNull();
  rerender(<SceneSvg scene={scene} theme={corporateTheme} selection={[]} interactive={false} />);
  expect(container.querySelectorAll('[data-handle]')).toHaveLength(0);
});

it('signale le pointeur sur la forme et la poignée', () => {
  const calls: [string, string][] = [];
  const { container } = render(<SceneSvg scene={scene} theme={corporateTheme} selection={['a']} interactive onPointerDownShape={(_e, id, h) => calls.push([id, h])} />);
  container.querySelector('[data-handle="resize-end"]')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  container.querySelector('[data-id="m"]')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
  expect(calls).toEqual([['a', 'resize-end'], ['m', 'body']]);
});

it('dessine les formes de la Chronologie et de l’Exécutive', () => {
  const s: Scene = { width: 600, height: 300, headerHeight: 0, shapes: [
    { kind: 'band', x: 0, w: 300, y: 0, h: 300, label: 'Janvier 2027', alt: true },
    { kind: 'axis', y: 150, x1: 0, x2: 600 },
    { kind: 'segment', id: 's', x: 10, w: 200, y: 170, h: 22, label: 'Migration', color: '#1f3a5f', estimated: false, handles: ['move-x'] },
    { kind: 'event', id: 'e', x: 300, y: 100, w: 160, axisY: 150, label: 'MEP', dateLabel: '31.05.2027', color: '#b3541e', isMilestone: true, highlight: true, estimated: false, handles: ['move-x'] },
    { kind: 'phaseBand', id: 'g', x: 20, w: 200, y: 200, h: 80, label: 'Recette', dates: 'avril', color: '#2f6fb3', handles: ['move-x'] },
    { kind: 'text', x: 10, y: 20, label: 'Titre', size: 20, weight: 700 },
  ] };
  const { container } = render(<SceneSvg scene={s} theme={corporateTheme} selection={[]} interactive />);
  for (const t of ['Janvier 2027', 'Migration', 'MEP', '31.05.2027', 'Recette', 'Titre']) expect(screen.getByText(t)).toBeInTheDocument();
  expect(container.querySelector('[data-id="e"][data-kind="event"]')).not.toBeNull();
  expect(container.querySelector('[data-id="g"][data-kind="phaseBand"]')).not.toBeNull();
  expect(container.querySelector('[data-kind="segment"][data-id="s"]')).not.toBeNull();
});
