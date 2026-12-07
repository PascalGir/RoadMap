import { useEffect, useRef, type ReactNode } from 'react';
import type React from 'react';
import type { ID } from '../../domain/model';
import type { GanttLayout } from '../../view/gantt/layoutGantt';
import { SceneSvg } from '../../view/render/SceneSvg';
import type { Handle } from '../../view/scene';
import type { ThemeTokens } from '../../view/themes/tokens';

export const ITEM_DRAG_MIME = 'application/x-roadmap-item';

export interface GanttCanvasProps {
  layout: GanttLayout;
  theme: ThemeTokens;
  selection: ID[];
  onPointerDownShape(e: React.PointerEvent, id: ID, handle: Handle | 'body'): void;
  onSelectRow(itemId: ID | null, groupId: ID | null, isGroup: boolean): void;
  /** Dépôt d'un élément du bac « Non planifié » à la position x de la scène. */
  onDropItem(itemId: ID, sceneX: number): void;
  svgRef: React.RefObject<SVGSVGElement>;
  scrollRef: React.RefObject<HTMLDivElement>;
  /** Demande de défilement horizontal vers x (seq change à chaque demande). */
  scrollRequest: { x: number; seq: number } | null;
  overlay?: ReactNode;
  highlightGroupId?: ID | null;
}

export const LABEL_COLUMN_WIDTH = 260;

export function GanttCanvas(props: GanttCanvasProps) {
  const { layout, theme, selection, svgRef, scrollRef, scrollRequest } = props;
  const sel = new Set(selection);
  const lastSeq = useRef(-1);

  useEffect(() => {
    if (!scrollRequest || scrollRequest.seq === lastSeq.current || !scrollRef.current) return;
    lastSeq.current = scrollRequest.seq;
    const el = scrollRef.current;
    el.scrollLeft = Math.max(0, scrollRequest.x - el.clientWidth / 3);
  }, [scrollRequest, scrollRef]);

  const onDrop = (e: React.DragEvent) => {
    const id = e.dataTransfer.getData(ITEM_DRAG_MIME);
    if (!id || !svgRef.current) return;
    e.preventDefault();
    const rect = svgRef.current.getBoundingClientRect();
    props.onDropItem(id, e.clientX - rect.left);
  };

  return (
    <div className="gantt">
      <div className="gantt-labels" style={{ width: LABEL_COLUMN_WIDTH }}>
        <div className="gantt-labels-head" style={{ height: layout.scene.headerHeight }}>Éléments</div>
        {layout.rows.map(r => {
          const selected = r.itemId ? sel.has(r.itemId) : r.groupId ? sel.has(r.groupId) : false;
          return (
            <div
              key={r.itemId ?? `g-${r.groupId ?? 'none'}`}
              className={`gantt-label ${r.kind === 'group' ? 'is-group' : ''} ${selected ? 'is-selected' : ''} ${
                r.kind === 'group' && props.highlightGroupId !== undefined && props.highlightGroupId === r.groupId ? 'is-target' : ''}`}
              style={{ height: r.h, paddingLeft: 10 + r.depth * 16 }}
              onClick={() => props.onSelectRow(r.itemId ?? null, r.groupId, r.kind === 'group')}
              title={r.label}
              data-row-label={r.label}
            >
              {r.label}
            </div>
          );
        })}
      </div>
      <div
        className="gantt-scroll"
        ref={scrollRef}
        onDragOver={e => { if (e.dataTransfer.types.includes(ITEM_DRAG_MIME)) e.preventDefault(); }}
        onDrop={onDrop}
        onPointerDown={e => { if (e.target === svgRef.current || (e.target as Element).getAttribute?.('data-kind') === 'lane') props.onSelectRow(null, null, false); }}
      >
        <SceneSvg
          svgRef={svgRef}
          scene={layout.scene}
          theme={theme}
          selection={selection}
          interactive
          onPointerDownShape={props.onPointerDownShape}
        />
        {props.overlay}
      </div>
    </div>
  );
}
