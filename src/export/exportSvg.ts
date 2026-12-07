/** Export SVG : exactement le rendu de l'écran (même layout, même SceneSvg), sans poignées ni sélection. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { GanttRow } from '../view/gantt/layoutGantt';
import { SceneSvg } from '../view/render/SceneSvg';
import type { Scene } from '../view/scene';
import type { ThemeTokens } from '../view/themes/tokens';

export const GANTT_LABEL_WIDTH = 260;
const FONT_FALLBACK = 'Inter, system-ui, -apple-system, "Segoe UI", Arial, sans-serif';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function sceneToSvgString(scene: Scene, theme: ThemeTokens, background: string, opts?: { rows?: GanttRow[] }): string {
  const t = { ...theme, font: FONT_FALLBACK };
  const inner = renderToStaticMarkup(createElement(SceneSvg, {
    scene, theme: t, selection: [], interactive: false, background: 'transparent', x: opts?.rows ? GANTT_LABEL_WIDTH : undefined,
  }));
  const labelW = opts?.rows ? GANTT_LABEL_WIDTH : 0;
  const width = scene.width + labelW;
  const height = scene.height;
  const bg = background === 'transparent' ? '' : `<rect data-export-background="1" x="0" y="0" width="${width}" height="${height}" fill="${esc(background)}"/>`;
  let labels = '';
  if (opts?.rows) {
    const c = theme.colors;
    labels += `<rect x="0" y="0" width="${labelW}" height="${scene.headerHeight}" fill="${background === 'transparent' ? 'none' : esc(background)}"/>`;
    labels += `<text x="10" y="${scene.headerHeight - 8}" font-size="${theme.fontSize}" fill="${c.header}">Éléments</text>`;
    for (const r of opts.rows) {
      if (r.kind === 'group') labels += `<rect x="0" y="${r.y}" width="${labelW}" height="${r.h}" fill="${c.groupLane}"/>`;
      const maxChars = Math.floor((labelW - 20 - r.depth * 16) / (theme.fontSize * 0.58));
      const text = r.label.length > maxChars ? r.label.slice(0, Math.max(1, maxChars - 1)) + '…' : r.label;
      labels += `<text x="${10 + r.depth * 16}" y="${r.y + r.h / 2 + theme.fontSize / 2 - 2}" font-size="${theme.fontSize + 1}"${r.kind === 'group' ? ' font-weight="700"' : ''} fill="${c.text}">${esc(text)}</text>`;
    }
    labels += `<line x1="${labelW - 0.5}" x2="${labelW - 0.5}" y1="0" y2="${height}" stroke="${c.gridMajor}"/>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="${esc(FONT_FALLBACK)}">${bg}${labels}${inner}</svg>`;
}
