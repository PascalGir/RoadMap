import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createWorkCalendar } from '../../domain/calendar';
import { addDays, maxISO, minISO, todayISO, type ISODate } from '../../domain/dates';
import { itemBounds, violatedDependencies } from '../../domain/dependencies';
import { moveMilestone, nonWorkingWarning, placeUndated } from '../../domain/edit';
import {
  createId, newActivity, newGroup, newMilestone, type ID, type Item, type Project, type ViewSettings,
} from '../../domain/model';
import { createAutosaver, type Autosaver, type SaveState } from '../../persistence/autosave';
import { repo } from '../../persistence/db';
import { downloadText, exportProjectJson, safeFileName } from '../../persistence/exchange';
import { cmd, CommandError, type Command } from '../../state/commands';
import { useProjectStore } from '../../state/store';
import { getTheme } from '../../view/themes';
import { autoSnap, createTimeScale, fitToRange } from '../../view/timescale';
import { displayRange, layoutFor, type LayoutArgs, type ViewName } from '../../view/viewLayout';
import { SceneSvg } from '../../view/render/SceneSvg';
import { CompareViews } from './CompareViews';
import { ExportDialog } from './ExportDialog';
import { sceneToSvgString } from '../../export/exportSvg';
import { flushSync } from 'react-dom';
import { ViewTabs } from './ViewTabs';

export { displayRange };
import { ConfirmDialog } from '../common/ConfirmDialog';
import { CalendarDialog } from './CalendarDialog';
import { DependenciesSection } from './DependenciesSection';
import { GanttCanvas, LABEL_COLUMN_WIDTH } from './GanttCanvas';
import { useDragController } from './interaction/useDragController';
import { PropertiesPanel } from './PropertiesPanel';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';
import { UnplannedTray } from './UnplannedTray';

const SNAPSHOT_EVERY_MS = 10 * 60 * 1000;

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export default function Editor() {
  const { id } = useParams<{ id: string }>();
  const project = useProjectStore(s => s.project);
  const selection = useProjectStore(s => s.selection);
  const revision = useProjectStore(s => s.revision);
  const canUndo = useProjectStore(s => s.canUndo);
  const canRedo = useProjectStore(s => s.canRedo);
  const undoLabel = useProjectStore(s => s.undoLabel);
  const redoLabel = useProjectStore(s => s.redoLabel);
  const store = useProjectStore.getState;

  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [settings, setSettingsState] = useState<ViewSettings | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [message, setMessage] = useState<string | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ID[] | null>(null);
  const [scrollRequest, setScrollRequest] = useState<{ x: number; seq: number } | null>(null);
  const [extraDate, setExtraDate] = useState<ISODate | undefined>(undefined);
  const [leaveBlocked, setLeaveBlocked] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  /** SVG d'impression du Gantt (libellés inclus) : généré juste avant l'impression. */
  const [printSvg, setPrintSvg] = useState<string | null>(null);
  const [pendingCommand, setPendingCommand] = useState<{ c: Command; count: number } | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const autosaver = useRef<Autosaver<Project> | null>(null);
  const savedStamp = useRef<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastSnapshotRevision = useRef(0);

  // Chargement du projet.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const p = id ? await repo.getProject(id) : null;
        if (!alive) return;
        if (!p) { setStatus('missing'); return; }
        const vs = await repo.getViewSettings(p.id, p.roadmaps[0].id, 'gantt');
        store().load(p);
        savedStamp.current = p.updatedAt;
        setSettingsState(vs);
        setStatus('ready');
        void repo.saveSnapshot(p).catch(() => undefined);
        lastSnapshotRevision.current = 0;
      } catch (e) {
        if (!alive) return;
        setLoadError(e instanceof Error ? e.message : String(e));
        setStatus('error');
      }
    })();
    return () => { alive = false; };
  }, [id, store]);

  // Sauvegarde automatique.
  useEffect(() => {
    if (status !== 'ready') return;
    const a = createAutosaver<Project>(async p => {
      await repo.saveProject(p, savedStamp.current);
      savedStamp.current = p.updatedAt;
    });
    autosaver.current = a;
    const unsub = a.subscribe(setSaveState);
    const onHide = () => { if (document.visibilityState === 'hidden') void a.flush(); };
    const onUnload = () => { void a.flush(); };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onUnload);
    const timer = setInterval(() => {
      const s = store();
      if (s.project && s.revision !== lastSnapshotRevision.current) {
        lastSnapshotRevision.current = s.revision;
        void repo.saveSnapshot(s.project).catch(() => undefined);
      }
    }, SNAPSHOT_EVERY_MS);
    return () => {
      void a.flush().finally(() => a.dispose());
      unsub();
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onUnload);
      clearInterval(timer);
      autosaver.current = null;
    };
  }, [status, store]);

  useEffect(() => () => store().close(), [store]);

  // Avertir avant de quitter tant que tout n'est pas enregistré (spec : aucune perte de données).
  useEffect(() => {
    if (saveState === 'saved') return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      void autosaver.current?.flush();
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [saveState]);

  useEffect(() => {
    const p = store().project;
    if (status === 'ready' && revision > 0 && p) autosaver.current?.schedule(p);
  }, [revision, status, store]);

  const setSettings = useCallback((s: ViewSettings) => {
    setSettingsState(s);
    const p = store().project;
    if (p) void repo.setViewSettings(p.id, p.roadmaps[0].id, 'gantt', s).catch(() => undefined);
  }, [store]);

  const run = useCallback((c: Command): string | null => {
    try {
      store().dispatch(c);
      setMessage(null);
      return null;
    } catch (e) {
      const msg = e instanceof CommandError || e instanceof Error ? e.message : String(e);
      setMessage(msg);
      return msg;
    }
  }, [store]);

  const today = todayISO();
  const theme = getTheme(settings?.theme ?? 'corporate');
  const cal = useMemo(() => createWorkCalendar(project?.calendar ?? { weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] }), [project?.calendar]);
  const view: ViewName = ((v): ViewName => (v === 'timeline' || v === 'executive' ? v : 'gantt'))(project?.roadmaps[0]?.activeView);
  const layoutArgs: LayoutArgs | null = useMemo(
    () => (project && settings ? { project, settings, cal, theme, today, extraDate } : null),
    [project, settings, cal, theme, today, extraDate],
  );
  const baseLayout = useMemo(() => (layoutArgs ? layoutFor(view, layoutArgs) : null), [layoutArgs, view]);
  const ts = baseLayout?.scale ?? null;
  const snap = settings ? (settings.snap === 'auto' ? autoSnap(settings.scale) : settings.snap) : 'day';

  const toScene = useCallback((cx: number, cy: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    return r ? { x: cx - r.left, y: cy - r.top } : { x: 0, y: 0 };
  }, []);

  const { preview, onPointerDown } = useDragController(
    {
      getScale: () => baseLayout!.scale,
      getLayout: () => ({ scene: baseLayout!.scene, rows: baseLayout!.rows ?? [], unplanned: baseLayout!.unplanned ?? [] }),
      getGroupItems: gid => {
        const p = store().project;
        if (!p || !p.groups.some(g => g.id === gid)) return undefined;
        const direct = p.items.filter(i => i.phaseId === gid || i.lotId === gid);
        const ids = new Set(direct.map(i => i.id));
        return p.items.filter(i => ids.has(i.id) || (i.kind === 'activity' && i.parentId && ids.has(i.parentId)));
      },
      getItem: iid => store().project?.items.find(i => i.id === iid),
      cal,
      snap,
      groupBy: view === 'gantt' ? settings?.groupBy ?? 'phase' : 'none',
      onCommit: (c, meta) => { if (meta && meta.groupCount > 20) setPendingCommand({ c, count: meta.groupCount }); else run(c); },
      onSelect: iid => store().select([iid]),
    },
    toScene,
  );

  const layout = useMemo(() => {
    if (!preview || !project || !settings || !layoutArgs || !baseLayout) return baseLayout;
    const key = settings.groupBy === 'lot' ? 'lotId' : 'phaseId';
    let moved: Item[] = preview.items ?? [];
    if (preview.item) {
      let it: Item = preview.item;
      if (preview.targetGroupId !== undefined) it = { ...it, [key]: preview.targetGroupId ?? undefined } as Item;
      moved = [it];
    }
    const byId = new Map(moved.map(m => [m.id, m]));
    const p2 = { ...project, items: project.items.map(x => byId.get(x.id) ?? x) };
    return layoutFor(view, { ...layoutArgs, project: p2, fixedRange: baseLayout.range, fixedScale: baseLayout.scale });
  }, [preview, project, settings, layoutArgs, baseLayout, view]);

  // Impression : le Gantt est imprimé depuis son export SVG, où libellés et barres partagent la même échelle.
  const preparePrint = useCallback(() => {
    if (view !== 'gantt' || !baseLayout || baseLayout.empty) return;
    const svg = sceneToSvgString(baseLayout.scene, theme, '#ffffff', { rows: baseLayout.rows });
    flushSync(() => setPrintSvg(svg));
  }, [view, baseLayout, theme]);
  useEffect(() => {
    const after = () => setPrintSvg(null);
    window.addEventListener('beforeprint', preparePrint);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', preparePrint); window.removeEventListener('afterprint', after); };
  }, [preparePrint]);

  // « Aujourd'hui » / « Aller à » dans la Chronologie (le Gantt gère son propre défilement).
  useEffect(() => {
    if (view !== 'timeline' || !scrollRequest || !scrollRef.current) return;
    const el = scrollRef.current;
    el.scrollLeft = Math.max(0, scrollRequest.x - el.clientWidth / 3);
  }, [scrollRequest, view]);

  // Comparaison des vues à l'ouverture après génération (?choisir=1).
  useEffect(() => {
    if (status === 'ready' && searchParams.get('choisir') === '1') {
      setCompareOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [status, searchParams, setSearchParams]);

  // Actions.
  const selectedGroupOf = (axis: 'phaseId' | 'lotId'): ID | undefined => {
    const p = store().project;
    const sel = store().selection[0];
    if (!p || !sel) return undefined;
    const g = p.groups.find(x => x.id === sel);
    if (g) return (axis === 'phaseId') === (g.axis === 'phase') ? g.id : undefined;
    return p.items.find(i => i.id === sel)?.[axis];
  };
  const nextOrder = () => Math.max(-1, ...(store().project?.items.map(i => i.order) ?? [])) + 1;

  const addItem = (kind: 'activity' | 'milestone') => {
    const base = { order: nextOrder(), phaseId: selectedGroupOf('phaseId'), lotId: selectedGroupOf('lotId') };
    const clean = Object.fromEntries(Object.entries(base).filter(([, v]) => v !== undefined));
    const it = kind === 'activity'
      ? newActivity({ name: 'Nouvelle activité', ...clean })
      : newMilestone({ name: 'Nouveau jalon', ...clean });
    if (!run(cmd.addItem(it))) { store().select([it.id]); setPanelOpen(true); }
  };

  const addGroup = (axis: 'phase' | 'lot') => {
    const p = store().project;
    if (!p) return;
    const order = Math.max(-1, ...p.groups.filter(g => g.axis === axis).map(g => g.order)) + 1;
    const g = newGroup(axis, axis === 'phase' ? 'Nouvelle phase' : 'Nouveau lot', order);
    if (!run(cmd.addGroup(g))) {
      store().select([g.id]);
      setPanelOpen(true);
      if (settings && settings.groupBy !== axis) setSettings({ ...settings, groupBy: axis });
    }
  };

  const requestDelete = useCallback((ids: ID[]) => {
    const p = store().project;
    if (!p || ids.length === 0) return;
    const risky = ids.some(iid => {
      const it = p.items.find(i => i.id === iid);
      return !!it && (p.items.some(c => c.kind === 'activity' && c.parentId === iid)
        || p.dependencies.some(d => d.fromId === iid || d.toId === iid)
        || (it.kind === 'milestone' && it.major));
    });
    if (risky) setPendingDelete(ids);
    else run(cmd.deleteItems(ids));
  }, [run, store]);

  const scrollToDate = (d: ISODate) => {
    setExtraDate(prev => (prev && prev === d ? prev : d));
    setTimeout(() => {
      const r = displayRange(store().project!, todayISO(), d);
      const s2 = createTimeScale(r.start, settings!.scale, settings!.zoom);
      setScrollRequest(sr => ({ x: s2.dateToX(d), seq: (sr?.seq ?? 0) + 1 }));
    }, 0);
  };

  const fit = () => {
    const p = store().project;
    if (!p || !settings) return;
    let lo: ISODate | null = null, hi: ISODate | null = null;
    for (const it of p.items) {
      const b = itemBounds(it);
      if (!b) continue;
      lo = lo ? minISO(lo, b.start) : b.start;
      hi = hi ? maxISO(hi, b.end) : b.end;
    }
    if (!lo || !hi) { lo = p.startDate ?? today; hi = p.endDate ?? addDays(lo, 90); }
    const width = Math.max(400, (scrollRef.current?.clientWidth ?? window.innerWidth - LABEL_COLUMN_WIDTH - 360) - 20);
    const f = fitToRange(lo, hi, width);
    setSettings({ ...settings, scale: f.scale, zoom: f.zoom });
    const r = displayRange(p, today, extraDate);
    const s2 = createTimeScale(r.start, f.scale, f.zoom);
    if (view === 'executive') return;
    setScrollRequest(sr => ({ x: s2.dateToX(f.origin) + (scrollRef.current?.clientWidth ?? 0) / 3, seq: (sr?.seq ?? 0) + 1 }));
  };

  const exportJson = async () => {
    const p = store().project;
    if (!p) return;
    downloadText(`${safeFileName(p.name)}.roadmap.json`, exportProjectJson(p, await repo.getAllViewSettings(p.id).catch(() => ({}))));
  };

  const onDropItem = (itemId: ID, sceneX: number) => {
    const p = store().project;
    const it = p?.items.find(i => i.id === itemId);
    if (!it || !ts || !settings) return;
    const d = ts.xToDate(sceneX);
    if (it.kind === 'milestone') {
      if (!run(cmd.replaceItem(moveMilestone(it, d, cal, snap)))) store().select([it.id]);
    } else {
      const days = it.durationHint ?? (settings.scale === 'day' || settings.scale === 'week' ? 5 : 20);
      if (!run(cmd.replaceItem(placeUndated(it, d, days, cal)))) store().select([it.id]);
    }
  };

  // Raccourcis clavier.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || document.querySelector('[aria-modal="true"]')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); store().undo(); }
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); store().redo(); }
      else if (mod && k === 'd') {
        e.preventDefault();
        const sel = store().selection[0];
        if (sel && store().project?.items.some(i => i.id === sel)) {
          const nid = createId();
          if (!run(cmd.duplicateItem(sel, nid))) store().select([nid]);
        }
      } else if (mod && k === 's') { e.preventDefault(); void autosaver.current?.flush(); }
      else if (e.key === 'Delete') {
        const ids = store().selection.filter(s => store().project?.items.some(i => i.id === s));
        if (ids.length) { e.preventDefault(); requestDelete(ids); }
      } else if (e.key === 'Escape') store().select([]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [requestDelete, run, store]);

  if (status === 'loading') return <main className="page"><p>Chargement…</p></main>;
  if (status === 'missing') return <main className="page"><h1>Projet introuvable</h1><p>Ce projet n'existe pas (ou plus) dans ce navigateur.</p><Link to="/">← Mes projets</Link></main>;
  if (status === 'error' || !project || !settings || !layout || !ts) {
    return <main className="page"><h1>Impossible d'ouvrir le projet</h1><p className="error">{loadError}</p><Link to="/">← Mes projets</Link></main>;
  }

  const unplannedItems = (layout.unplanned ?? []).map(uid => project.items.find(i => i.id === uid)!).filter(Boolean);
  const warnings = project.items.filter(i => nonWorkingWarning(i, cal)).length + violatedDependencies(project).length;
  const rescue = () => downloadText(`${safeFileName(project.name)}.secours.roadmap.json`, exportProjectJson(project, {}));
  const highlight = preview?.targetGroupId;

  return (
    <div className={`editor ${printSvg ? 'has-print-svg' : ''}`}>
      {printSvg && <div className="print-only" aria-hidden="true" dangerouslySetInnerHTML={{ __html: printSvg.replace(/^<\?xml[^>]*>\s*/, '') }} />}
      <div className="print-header" aria-hidden="true">
        <strong>{project.name}</strong> · {view === 'gantt' ? 'Gantt' : view === 'timeline' ? 'Chronologie' : 'Exécutive'} · imprimé le {new Date().toLocaleDateString('fr-CH')}
      </div>
      <header className="editor-head">
        <Link to="/" onClick={e => {
          const st = autosaver.current?.state();
          if (st === 'error' || st === 'conflict') { e.preventDefault(); setLeaveBlocked(true); return; }
          void autosaver.current?.flush();
        }}>← Mes projets</Link>
        <h1 title={project.name}>{project.name}</h1>
        <ViewTabs view={view} onChange={v => store().setActiveView(v)} />
        <button onClick={() => setCompareOpen(true)}>Comparer les vues</button>
      </header>
      <Toolbar
        settings={settings}
        onSettings={setSettings}
        canUndo={canUndo} canRedo={canRedo} undoLabel={undoLabel} redoLabel={redoLabel}
        onUndo={() => store().undo()} onRedo={() => store().redo()}
        onAddActivity={() => addItem('activity')} onAddMilestone={() => addItem('milestone')}
        onAddPhase={() => addGroup('phase')} onAddLot={() => addGroup('lot')}
        onFit={fit}
        onGoTo={scrollToDate}
        onToday={() => scrollToDate(today)}
        onCalendar={() => setCalendarOpen(true)}
        onExport={() => setExportOpen(true)}
        onPrint={() => { preparePrint(); window.print(); }}
        timeControls={view !== 'executive'}
        onAnalyze={() => { void (async () => { await autosaver.current?.flush(); navigate(`/projet/${project.id}/analyser`); })(); }}
      />
      {message && <div className="editor-message" role="alert">{message} <button className="link" onClick={() => setMessage(null)} aria-label="Fermer le message">✕</button></div>}
      <div className="editor-body">
        <div className="editor-main">
          {view === 'gantt' ? (
            <>
          <GanttCanvas
            layout={{ scene: layout.scene, rows: layout.rows ?? [], unplanned: layout.unplanned ?? [] }}
            theme={theme}
            selection={selection}
            onPointerDownShape={onPointerDown}
            onSelectRow={(itemId, groupId, isGroup) => store().select(itemId ? [itemId] : isGroup && groupId ? [groupId] : [])}
            onDropItem={onDropItem}
            svgRef={svgRef}
            scrollRef={scrollRef}
            scrollRequest={scrollRequest}
            highlightGroupId={highlight}
            overlay={preview && preview.tooltip ? (
              <div className="drag-tip" style={{ left: preview.x + 14, top: preview.y + 14 }} role="status">{preview.tooltip}</div>
            ) : null}
          />
          <UnplannedTray items={unplannedItems} selection={selection} onSelect={uid => { store().select([uid]); setPanelOpen(true); }} />
            </>
          ) : (
            <div className="view-canvas">
              {layout.empty ? (
                <p className="empty view-empty">Aucun élément daté à afficher. Ajoutez des dates dans le Gantt ou analysez un texte.</p>
              ) : (
                <div className="view-scroll" ref={scrollRef} onPointerDown={e => { if (e.target === svgRef.current) store().select([]); }}>
                  <SceneSvg svgRef={svgRef} scene={layout.scene} theme={theme} selection={selection} interactive onPointerDownShape={onPointerDown} />
                  {preview && preview.tooltip && <div className="drag-tip" style={{ left: preview.x + 14, top: preview.y + 14 }} role="status">{preview.tooltip}</div>}
                </div>
              )}
              {(() => { const n = project.items.filter(i => !(i.kind === 'milestone' ? i.date : i.kind === 'activity' && i.start && i.end)).length; return n > 0 ? <p className="hint view-undated">{n} élément{n > 1 ? 's' : ''} sans date — à planifier dans le Gantt.</p> : null; })()}
            </div>
          )}
        </div>
        {panelOpen ? (
          <PropertiesPanel
            project={project}
            selection={selection}
            cal={cal}
            run={run}
            onRequestDelete={requestDelete}
            onClose={() => setPanelOpen(false)}
            extraItemSections={item => <DependenciesSection project={project} item={item} run={run} />}
          />
        ) : (
          <button className="panel-open" onClick={() => setPanelOpen(true)} aria-label="Afficher le panneau de propriétés">⇤</button>
        )}
      </div>
      <StatusBar
        saveState={saveState}
        saveError={autosaver.current?.lastError() ?? null}
        activities={project.items.filter(i => i.kind === 'activity').length}
        milestones={project.items.filter(i => i.kind === 'milestone').length}
        warnings={warnings}
        scale={settings.scale}
        zoom={settings.zoom}
        onRetry={() => void autosaver.current?.flush()}
        onRescue={rescue}
        onReload={() => window.location.reload()}
      />
      {calendarOpen && <CalendarDialog project={project} run={run} onClose={() => setCalendarOpen(false)} />}
      {leaveBlocked && (
        <div className="modal-backdrop" role="presentation" onClick={() => setLeaveBlocked(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Modifications non enregistrées" onClick={e => e.stopPropagation()}>
            <h2>Modifications non enregistrées</h2>
            <p>Vos dernières modifications n'ont pas été enregistrées dans ce navigateur. Exportez une copie de secours avant de quitter, sinon elles seront perdues.</p>
            <div className="modal-actions">
              <button onClick={() => setLeaveBlocked(false)}>Rester</button>
              <button className="primary" onClick={rescue}>Exporter une copie de secours</button>
              <button className="danger" onClick={() => { setLeaveBlocked(false); navigate('/'); }}>Quitter sans enregistrer</button>
            </div>
          </div>
        </div>
      )}
      {exportOpen && baseLayout && (
        <ExportDialog project={project} view={view} layout={baseLayout} theme={theme} exportJson={exportJson} onClose={() => setExportOpen(false)} />
      )}
      {compareOpen && (
        <CompareViews
          project={project} settings={settings} cal={cal} today={today}
          current={{ view, theme: settings.theme }}
          onClose={() => setCompareOpen(false)}
          onPick={(v, t) => { store().setActiveView(v); if (t !== settings.theme) setSettings({ ...settings, theme: t }); setCompareOpen(false); }}
        />
      )}
      {pendingCommand && (
        <ConfirmDialog
          title="Décaler toute la phase ?"
          message={`${pendingCommand.count} éléments vont être déplacés. Vous pourrez annuler avec Ctrl+Z.`}
          confirmLabel="Décaler"
          onCancel={() => setPendingCommand(null)}
          onConfirm={() => { const c = pendingCommand.c; setPendingCommand(null); run(c); }}
        />
      )}
      {pendingDelete && (
        <ConfirmDialog
          title="Supprimer ?"
          message="Cet élément a des sous-activités, des dépendances ou est un jalon majeur. Ses sous-activités et dépendances seront aussi supprimées. Vous pourrez annuler avec Ctrl+Z."
          confirmLabel="Supprimer"
          danger
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => { const ids = pendingDelete; setPendingDelete(null); run(cmd.deleteItems(ids)); }}
        />
      )}
    </div>
  );
}

