import { useState } from 'react';
import { parseFr, type TimeUnit } from '../../domain/dates';
import type { ViewSettings } from '../../domain/model';
import { ZOOM_MAX, ZOOM_MIN } from '../../view/timescale';

export interface ToolbarProps {
  settings: ViewSettings;
  onSettings(s: ViewSettings): void;
  canUndo: boolean; canRedo: boolean;
  undoLabel: string | null; redoLabel: string | null;
  onUndo(): void; onRedo(): void;
  onAddActivity(): void; onAddMilestone(): void; onAddPhase(): void; onAddLot(): void;
  onFit(): void;
  onGoTo(date: string): void;
  onToday(): void;
  onCalendar(): void;
  onExport(): void;
  onPrint(): void;
  onAnalyze(): void;
  /** Échelle, zoom, calage et navigation temporelle (sans objet dans la vue Exécutive). */
  timeControls?: boolean;
}

const SCALES: { v: TimeUnit; l: string }[] = [
  { v: 'day', l: 'Jour' }, { v: 'week', l: 'Semaine' }, { v: 'month', l: 'Mois' },
  { v: 'quarter', l: 'Trimestre' }, { v: 'semester', l: 'Semestre' }, { v: 'year', l: 'Année' },
];

export function clampZoom(z: number): number {
  return Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 1000) / 1000;
}

export function Toolbar(p: ToolbarProps) {
  const off = p.timeControls === false;
  const [goTo, setGoTo] = useState('');
  const [goToError, setGoToError] = useState(false);
  const s = p.settings;
  const set = (patch: Partial<ViewSettings>) => p.onSettings({ ...s, ...patch });

  const submitGoTo = () => {
    const d = parseFr(goTo);
    setGoToError(!d);
    if (d) p.onGoTo(d);
  };

  return (
    <div className="toolbar" role="toolbar" aria-label="Barre d'outils">
      <div className="tb-group">
        <button onClick={p.onUndo} disabled={!p.canUndo} title={p.undoLabel ? `Annuler : ${p.undoLabel} (Ctrl+Z)` : 'Annuler (Ctrl+Z)'} aria-label="Annuler">↶</button>
        <button onClick={p.onRedo} disabled={!p.canRedo} title={p.redoLabel ? `Rétablir : ${p.redoLabel} (Ctrl+Y)` : 'Rétablir (Ctrl+Y)'} aria-label="Rétablir">↷</button>
      </div>
      <div className="tb-group">
        <button onClick={p.onAddActivity}>+ Activité</button>
        <button onClick={p.onAddMilestone}>+ Jalon</button>
        <button onClick={p.onAddPhase}>+ Phase</button>
        <button onClick={p.onAddLot}>+ Lot</button>
      </div>
      <div className="tb-group">
        <label className="inline">Regrouper
          <select value={s.groupBy} onChange={e => set({ groupBy: e.target.value as ViewSettings['groupBy'] })} aria-label="Regrouper par">
            <option value="phase">par phase</option>
            <option value="lot">par lot</option>
            <option value="none">aucun</option>
          </select>
        </label>
        <label className="inline">Échelle
          <select value={s.scale} disabled={off} onChange={e => set({ scale: e.target.value as TimeUnit })} aria-label="Échelle">
            {SCALES.map(x => <option key={x.v} value={x.v}>{x.l}</option>)}
          </select>
        </label>
        <button onClick={() => set({ zoom: clampZoom(s.zoom * 0.8) })} disabled={off || s.zoom <= ZOOM_MIN} aria-label="Zoom arrière">−</button>
        <button onClick={() => set({ zoom: clampZoom(s.zoom * 1.25) })} disabled={off || s.zoom >= ZOOM_MAX} aria-label="Zoom avant">+</button>
        <button onClick={p.onFit} disabled={off}>Ajuster au projet</button>
        <button onClick={p.onToday} disabled={off}>Aujourd'hui</button>
        <form className="inline" onSubmit={e => { e.preventDefault(); submitGoTo(); }}>
          <input aria-label="Aller à la date" disabled={off} placeholder="jj.mm.aaaa" size={10} value={goTo}
            className={goToError ? 'invalid' : ''} onChange={e => { setGoTo(e.target.value); setGoToError(false); }} />
          <button type="submit" disabled={off}>Aller à</button>
        </form>
        <label className="inline">Calage
          <select value={s.snap} disabled={off} onChange={e => set({ snap: e.target.value as ViewSettings['snap'] })} aria-label="Calage">
            <option value="auto">auto</option>
            <option value="day">jour</option>
            <option value="week">semaine</option>
            <option value="month">mois</option>
            <option value="off">aucun</option>
          </select>
        </label>
      </div>
      <div className="tb-group">
        <label className="inline">Thème
          <select value={s.theme} onChange={e => set({ theme: e.target.value as ViewSettings['theme'] })} aria-label="Thème">
            <option value="corporate">Corporate</option>
            <option value="modern">Moderne</option>
          </select>
        </label>
      </div>
      <div className="tb-group">
        <button onClick={p.onAnalyze}>Analyser un texte…</button>
        <button onClick={p.onCalendar}>Calendrier…</button>
        <button onClick={p.onExport}>Exporter…</button>
        <button onClick={p.onPrint}>Imprimer</button>
      </div>
    </div>
  );
}
