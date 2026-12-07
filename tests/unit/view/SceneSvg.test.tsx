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
