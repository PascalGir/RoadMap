import type React from 'react';
import type { ID } from '../../domain/model';
import type { Handle, Scene, Shape } from '../scene';
import { readableTextOn } from '../themes';
import type { ThemeTokens } from '../themes/tokens';

export interface SceneSvgProps {
  scene: Scene;
  theme: ThemeTokens;
  selection: ID[];
  /** Poignées et curseurs visibles ; faux pour l'export. */
  interactive: boolean;
  onPointerDownShape?: (e: React.PointerEvent, id: ID, handle: Handle | 'body') => void;
  svgRef?: React.Ref<SVGSVGElement>;
  /** Fond : couleur, 'transparent', ou celui du thème par défaut. */
  background?: string;
  /** Décalage horizontal (export : SVG imbriqué à droite de la colonne des libellés). */
  x?: number;
}

const HANDLE_W = 8;

function milestonePath(shape: 'diamond' | 'flag' | 'star' | 'circle', x: number, y: number, s: number): string {
  const r = s / 2;
  switch (shape) {
    case 'diamond': return `M${x},${y - r} L${x + r},${y} L${x},${y + r} L${x - r},${y} Z`;
    case 'flag': return `M${x - r * 0.6},${y + r} L${x - r * 0.6},${y - r} L${x + r},${y - r * 0.45} L${x - r * 0.6},${y + r * 0.1}`;
    case 'circle': return `M${x - r},${y} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
    case 'star': {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r : r * 0.45;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        pts.push(`${x + rr * Math.cos(a)},${y + rr * Math.sin(a)}`);
      }
      return `M${pts.join(' L')} Z`;
    }
  }
}

export function SceneSvg({ scene, theme, selection, interactive, onPointerDownShape, svgRef, background, x: offsetX }: SceneSvgProps) {
  const sel = new Set(selection);
  const c = theme.colors;
  const down = (id: ID, h: Handle | 'body') => (e: React.PointerEvent) => {
    if (!onPointerDownShape) return;
    e.stopPropagation();
    onPointerDownShape(e, id, h);
  };
  const warn = (w: string | null, x: number, y: number) =>
    w ? (
      <g className="rs-warning">
        <title>{w}</title>
        <text x={x} y={y} fontSize={theme.fontSize} fill={c.warning}>⚠</text>
      </g>
    ) : null;

  const render = (s: Shape, i: number) => {
    switch (s.kind) {
      case 'lane':
        return (
          <rect key={`lane-${s.id}`} x={0} y={s.y} width={scene.width} height={s.h}
            fill={s.isGroup ? c.groupLane : theme.laneStyle === 'stripes' && i % 2 ? c.laneAlt : c.background} data-kind="lane" />
        );
      case 'nonWorking':
        return (
          <rect key={`nw-${i}`} x={s.x} y={scene.headerHeight} width={s.w} height={scene.height - scene.headerHeight} fill={c.nonWorking}>
            {s.label && <title>{s.label}</title>}
          </rect>
        );
      case 'gridLine':
        return <line key={`g-${i}`} x1={s.x} x2={s.x} y1={scene.headerHeight} y2={scene.height} stroke={s.major ? c.gridMajor : c.grid} />;
      case 'header':
        return (
          <g key={`h-${i}`}>
            <line x1={s.x} x2={s.x} y1={s.y} y2={s.y + theme.rowHeight * 0.7} stroke={c.gridMajor} />
            <text x={s.x + 4} y={s.y + theme.fontSize + 3} fontSize={s.level === 0 ? theme.fontSize : theme.fontSize - 1}
              fontWeight={s.level === 0 ? 600 : 400} fill={c.header}>{s.label}</text>
          </g>
        );
      case 'todayLine':
        return <line key="today" x1={s.x} x2={s.x} y1={scene.headerHeight} y2={scene.height} stroke={c.today} strokeWidth={1.5} strokeDasharray="4 3" data-kind="today" />;
      case 'dependencyArrow':
        return (
          <polyline key={`dep-${s.id}`} data-kind="dependency" data-id={s.id} fill="none"
            points={s.points.map(p => p.join(',')).join(' ')} stroke={s.violated ? c.violated : c.dependency}
            strokeWidth={s.violated ? 1.6 : 1.2} markerEnd={s.violated ? 'url(#rs-arrow-bad)' : 'url(#rs-arrow)'} />
        );
      case 'bar': {
        const selected = sel.has(s.id);
        const h = s.summary ? Math.max(6, s.h * 0.45) : s.h;
        const y = s.summary ? s.y + (s.h - h) / 2 : s.y;
        const labelInside = !s.summary && s.w > s.label.length * theme.fontSize * 0.6 + 12;
        return (
          <g key={`bar-${s.id}`} data-id={s.id} data-kind="bar" onPointerDown={down(s.id, 'body')}
            style={{ cursor: interactive && s.handles.includes('move-x') ? 'grab' : 'default' }}>
            <rect x={s.x} y={y} width={Math.max(2, s.w)} height={h} rx={theme.barRadius} fill={s.color}
              stroke={selected ? c.selection : 'none'} strokeWidth={selected ? 2 : 0} />
            {s.estimated && <rect x={s.x} y={y} width={Math.max(2, s.w)} height={h} rx={theme.barRadius} fill="url(#rs-estimated)" />}
            <text x={labelInside ? s.x + 6 : s.x + s.w + 6} y={s.y + s.h / 2 + theme.fontSize / 2 - 2}
              fontSize={theme.fontSize} fill={labelInside ? readableTextOn(s.color) : c.text} pointerEvents="none">{s.label}</text>
            {warn(s.warning, s.x - theme.fontSize - 2, s.y + s.h / 2 + theme.fontSize / 2 - 2)}
            {interactive && selected && s.handles.includes('resize-start') && (
              <rect data-handle="resize-start" x={s.x - HANDLE_W / 2} y={s.y} width={HANDLE_W} height={s.h} fill={c.selection}
                opacity={0.55} rx={2} style={{ cursor: 'ew-resize' }} onPointerDown={down(s.id, 'resize-start')} />
            )}
            {interactive && selected && s.handles.includes('resize-end') && (
              <rect data-handle="resize-end" x={s.x + s.w - HANDLE_W / 2} y={s.y} width={HANDLE_W} height={s.h} fill={c.selection}
                opacity={0.55} rx={2} style={{ cursor: 'ew-resize' }} onPointerDown={down(s.id, 'resize-end')} />
            )}
          </g>
        );
      }
      case 'milestone': {
        const selected = sel.has(s.id);
        const card = theme.milestoneStyle === 'card';
        const labelText = card && s.icon ? `${s.icon}  ${s.label}` : s.label;
        const labelW = labelText.length * theme.fontSize * 0.62 + 20;
        return (
          <g key={`ms-${s.id}`} data-id={s.id} data-kind="milestone" onPointerDown={down(s.id, 'body')}
            style={{ cursor: interactive && s.handles.includes('move-x') ? 'grab' : 'default' }}>
            {s.rangeX && (
              <path d={`M${s.rangeX[0]},${s.y + s.size * 0.75} v3 H${s.rangeX[1]} v-3`} fill="none" stroke={s.color} opacity={0.5} />
            )}
            {card ? (
              <>
                <rect x={s.x - s.size / 2} y={s.y - s.size / 2} width={s.size} height={s.size} rx={6} fill={s.color}
                  stroke={selected ? c.selection : s.estimated ? s.color : 'none'} strokeWidth={selected ? 2.5 : 1.5}
                  strokeDasharray={s.estimated && !selected ? '3 2' : undefined} strokeOpacity={s.estimated && !selected ? 0.6 : 1} />
                <rect className="ms-card" x={s.x + s.size / 2 + 6} y={s.y - 12} width={labelW} height={24} rx={12} fill={theme.cardBackground} />
                <text x={s.x + s.size / 2 + 16} y={s.y + theme.fontSize / 2 - 2} fontSize={theme.fontSize} fontWeight={600} fill={c.text}>{labelText}</text>
              </>
            ) : (
              <>
                <path d={milestonePath(s.shape, s.x, s.y, s.size)} fill={s.color}
                  stroke={selected ? c.selection : s.estimated ? '#ffffff' : 'none'} strokeWidth={selected ? 2.5 : 1}
                  strokeDasharray={s.estimated && !selected ? '2 2' : undefined} />
                <text x={s.x + s.size / 2 + 5} y={s.y + theme.fontSize / 2 - 2} fontSize={theme.fontSize} fill={c.text}>{s.label}</text>
              </>
            )}
            {warn(s.warning, s.x - s.size - theme.fontSize, s.y + theme.fontSize / 2 - 2)}
          </g>
        );
      }
      case 'band':
        return (
          <g key={`band-${i}`} data-kind="band">
            <rect x={s.x} y={s.y} width={Math.max(0, s.w)} height={s.h} fill={s.alt ? c.laneAlt === '#ffffff' ? theme.cardBackground : c.laneAlt : c.background} />
            <line x1={s.x} x2={s.x} y1={s.y} y2={s.y + s.h} stroke={c.grid} />
            <text x={s.x + 8} y={s.y + 17} fontSize={theme.fontSize} fill={c.header}>{s.label}</text>
          </g>
        );
      case 'axis':
        return <rect key="axis" x={s.x1} y={s.y - 1.5} width={s.x2 - s.x1} height={3} rx={1.5} fill={theme.milestoneStyle === 'card' ? c.text : c.bar} data-kind="axis" />;
      case 'segment': {
        const selected = sel.has(s.id);
        const inside = s.w > s.label.length * theme.fontSize * 0.6 + 12;
        return (
          <g key={`seg-${s.id}`} data-id={s.id} data-kind="segment" onPointerDown={down(s.id, 'body')}
            style={{ cursor: interactive ? 'grab' : 'default' }}>
            <rect x={s.x} y={s.y} width={Math.max(2, s.w - 2)} height={s.h} rx={theme.barRadius} fill={s.color}
              stroke={selected ? c.selection : 'none'} strokeWidth={selected ? 2 : 0} />
            {s.estimated && <rect x={s.x} y={s.y} width={Math.max(2, s.w - 2)} height={s.h} rx={theme.barRadius} fill="url(#rs-estimated)" />}
            <text x={inside ? s.x + 8 : s.x + s.w + 6} y={s.y + s.h / 2 + theme.fontSize / 2 - 2} fontSize={theme.fontSize}
              fill={inside ? readableTextOn(s.color) : c.text} pointerEvents="none">{s.label}</text>
          </g>
        );
      }
      case 'event': {
        const selected = sel.has(s.id);
        const card = theme.milestoneStyle === 'card';
        const up = s.y < s.axisY;
        const boxTop = s.y - 18;
        const stemY1 = up ? boxTop + 36 : s.axisY;
        const stemY2 = up ? s.axisY : boxTop;
        const border = s.highlight ? c.today : s.color;
        const left = (s.boxX ?? s.x) - s.w / 2;
        const title = card && s.icon ? `${s.icon}  ${s.label}` : s.label;
        return (
          <g key={`ev-${s.id}`} data-id={s.id} data-kind="event" onPointerDown={down(s.id, 'body')}
            style={{ cursor: interactive ? 'grab' : 'default' }}>
            <line x1={s.x} x2={s.x} y1={stemY1} y2={stemY2} stroke={s.color} />
            {card || !s.isMilestone
              ? <rect x={s.x - 7} y={s.axisY - 7} width={14} height={14} rx={card ? 5 : 2} fill={s.color} />
              : <path d={milestonePath('diamond', s.x, s.axisY, 13)} fill={s.color} />}
            <rect x={left} y={boxTop} width={s.w} height={36} rx={card ? 11 : 2} fill={card ? '#ffffff' : c.background}
              stroke={selected ? c.selection : card ? border : c.grid} strokeWidth={selected ? 2.5 : card ? 2 : 1}
              strokeDasharray={s.estimated && !selected ? '4 2' : undefined} />
            {!card && <rect x={left} y={boxTop} width={s.w} height={3} fill={border} />}
            <text x={left + 10} y={boxTop + 15} fontSize={theme.fontSize} fontWeight={600} fill={c.text}>{title}</text>
            <text x={left + 10} y={boxTop + 29} fontSize={theme.fontSize - 1} fill={s.highlight ? c.today : card ? s.color : c.header}
              fontWeight={s.highlight ? 700 : 400}>{s.dateLabel}</text>
          </g>
        );
      }
      case 'phaseBand': {
        const selected = sel.has(s.id);
        const fg = readableTextOn(s.color);
        return (
          <g key={`pb-${s.id}`} data-id={s.id} data-kind="phaseBand" onPointerDown={s.handles.length ? down(s.id, 'body') : undefined}
            style={{ cursor: interactive && s.handles.length ? 'grab' : 'default' }}>
            <rect x={s.x} y={s.y} width={Math.max(4, s.w - 4)} height={s.h} rx={theme.milestoneStyle === 'card' ? 16 : 4} fill={s.color}
              stroke={selected ? c.selection : 'none'} strokeWidth={selected ? 3 : 0} />
            <text x={s.x + 12} y={s.y + 26} fontSize={theme.fontSize + 3} fontWeight={700} fill={fg}>{s.label}</text>
            <text x={s.x + 12} y={s.y + 46} fontSize={theme.fontSize} fill={fg} opacity={0.9}>{s.dates}</text>
          </g>
        );
      }
      case 'text':
        return (
          <text key={`t-${i}`} x={s.x} y={s.y} fontSize={s.size} fontWeight={s.weight} fill={s.color ?? c.text} textAnchor={s.anchor ?? 'start'}>{s.label}</text>
        );
    }
  };

  // Ordre de dessin : fonds, grille, flèches, éléments, en-têtes au-dessus.
  const order: Shape['kind'][] = ['band', 'lane', 'nonWorking', 'gridLine', 'axis', 'todayLine', 'dependencyArrow', 'phaseBand', 'segment', 'bar', 'event', 'milestone', 'header', 'text'];
  const sorted = order.flatMap(k => scene.shapes.filter(s => s.kind === k));

  return (
    <svg ref={svgRef} xmlns="http://www.w3.org/2000/svg" x={offsetX} width={scene.width} height={scene.height}
      viewBox={`0 0 ${scene.width} ${scene.height}`} fontFamily={theme.font} style={{ display: 'block', userSelect: 'none' }}>
      <defs>
        <pattern id="rs-estimated" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3" height="6" fill="#ffffff" opacity="0.35" />
        </pattern>
        <marker id="rs-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill={c.dependency} />
        </marker>
        <marker id="rs-arrow-bad" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill={c.violated} />
        </marker>
      </defs>
      {background !== 'transparent' && <rect x={0} y={0} width={scene.width} height={scene.height} fill={background ?? c.background} />}
      {sorted.map(render)}
    </svg>
  );
}
