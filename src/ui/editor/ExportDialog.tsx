import { useState } from 'react';
import { downloadBlob, svgToPngBlob } from '../../export/exportPng';
import { sceneToSvgString } from '../../export/exportSvg';
import type { Project } from '../../domain/model';
import { downloadText, safeFileName } from '../../persistence/exchange';
import type { ThemeTokens } from '../../view/themes/tokens';
import type { ViewLayout, ViewName } from '../../view/viewLayout';
import { VIEW_LABELS } from './ViewTabs';

export interface ExportDialogProps {
  project: Project;
  view: ViewName;
  layout: ViewLayout;
  theme: ThemeTokens;
  exportJson(): Promise<void>;
  onClose(): void;
}

type Format = 'svg' | 'png' | 'json';

export function ExportDialog({ project, view, layout, theme, exportJson, onClose }: ExportDialogProps) {
  const [format, setFormat] = useState<Format>('png');
  const [scale, setScale] = useState<2 | 3>(2);
  const [bg, setBg] = useState<'white' | 'transparent' | 'color'>('white');
  const [color, setColor] = useState('#f4f5f8');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const background = bg === 'white' ? '#ffffff' : bg === 'transparent' ? 'transparent' : color;
  const base = `${safeFileName(project.name)}-${VIEW_LABELS[view].toLowerCase()}`;
  const diagramDisabled = layout.empty && format !== 'json';

  const go = async () => {
    setError(null);
    setBusy(true);
    try {
      if (format === 'json') await exportJson();
      else {
        const svg = sceneToSvgString(layout.scene, theme, background, view === 'gantt' ? { rows: layout.rows } : undefined);
        if (format === 'svg') downloadText(`${base}.svg`, svg, 'image/svg+xml');
        else {
          const r = await svgToPngBlob(svg, scale, background);
          downloadBlob(`${base}.png`, r.blob);
          if (r.scale < scale) {
            setNotice(`Diagramme très grand : l'image a été exportée en ×${r.scale.toFixed(2)} au lieu de ×${scale}. Pour une qualité maximale, exportez en SVG.`);
            return;
          }
        }
      }
      onClose();
    } catch (e) {
      setError(`Export impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label="Exporter" onClick={e => e.stopPropagation()}>
        <h2>Exporter — {VIEW_LABELS[view]}</h2>
        <fieldset className="days">
          <legend>Format</legend>
          <label className="check"><input type="radio" name="fmt" checked={format === 'png'} onChange={() => setFormat('png')} /> Image PNG (présentations)</label>
          <label className="check"><input type="radio" name="fmt" checked={format === 'svg'} onChange={() => setFormat('svg')} /> SVG (vectoriel, réutilisable)</label>
          <label className="check"><input type="radio" name="fmt" checked={format === 'json'} onChange={() => setFormat('json')} /> JSON (sauvegarde du projet)</label>
        </fieldset>
        {format !== 'json' && (
          <div className="row">
            {format === 'png' && (
              <label className="field">Résolution
                <select aria-label="Résolution" value={scale} onChange={e => setScale(Number(e.target.value) as 2 | 3)}>
                  <option value={2}>×2</option><option value={3}>×3</option>
                </select>
              </label>
            )}
            <label className="field">Fond
              <select aria-label="Fond" value={bg} onChange={e => setBg(e.target.value as typeof bg)}>
                <option value="white">Blanc</option><option value="transparent">Transparent</option><option value="color">Couleur…</option>
              </select>
            </label>
            {bg === 'color' && <label className="field">Couleur<input type="color" aria-label="Couleur du fond" value={color} onChange={e => setColor(e.target.value)} /></label>}
          </div>
        )}
        <p className="hint">{format === 'json' ? 'Toutes les données du projet, réimportables.' : 'Tout le diagramme est exporté, pas seulement la partie visible.'}</p>
        {diagramDisabled && <p className="error">Cette vue ne contient aucun élément daté : rien à exporter.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <div className="modal-actions">
          <button onClick={onClose}>Annuler</button>
          <button className="primary" disabled={busy || diagramDisabled} onClick={() => void go()}>Exporter</button>
        </div>
      </div>
    </div>
  );
}
