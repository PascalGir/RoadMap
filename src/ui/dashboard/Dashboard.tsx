import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatFr } from '../../domain/dates';
import { createId, type ID } from '../../domain/model';
import { repo, type ProjectSummary } from '../../persistence/db';
import { downloadText, exportProjectJson, importProjectJson, safeFileName } from '../../persistence/exchange';
import { ConfirmDialog } from '../common/ConfirmDialog';

type Filter = 'active' | 'archived';

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}

function stamp(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [filter, setFilter] = useState<Filter>('active');
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<ProjectSummary | null>(null);
  const [renaming, setRenaming] = useState<{ id: ID; name: string } | null>(null);
  const [snapshotsFor, setSnapshotsFor] = useState<{ p: ProjectSummary; list: { id: number; takenAt: string }[] } | null>(null);

  const refresh = useCallback(async () => {
    try {
      setProjects(await repo.listProjects());
    } catch (e) {
      setErrors([`Lecture des projets impossible : ${e instanceof Error ? e.message : String(e)}`]);
      setProjects([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
    void repo.requestPersistence();
  }, [refresh]);

  const act = async (fn: () => Promise<void>) => {
    setErrors([]);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setErrors([e instanceof Error ? e.message : String(e)]);
    }
    await refresh();
  };

  const load = async (id: ID) => {
    const p = await repo.getProject(id);
    if (!p) throw new Error('Projet introuvable');
    return p;
  };

  const duplicate = (s: ProjectSummary) =>
    act(async () => {
      const p = await load(s.id);
      const now = new Date().toISOString();
      await repo.saveProject({ ...p, id: createId(), name: `${p.name} (copie)`, createdAt: now, updatedAt: now }, null);
    });

  const setArchived = (s: ProjectSummary, archived: boolean) =>
    act(async () => {
      const p = await load(s.id);
      await repo.saveProject({ ...p, archived, updatedAt: new Date().toISOString() }, p.updatedAt);
    });

  const rename = (id: ID, name: string) =>
    act(async () => {
      const n = name.trim();
      if (!n) throw new Error('Le nom ne peut pas être vide.');
      const p = await load(id);
      await repo.saveProject({ ...p, name: n, updatedAt: new Date().toISOString() }, p.updatedAt);
      setRenaming(null);
    });

  const exportOne = (s: ProjectSummary) =>
    act(async () => {
      const p = await load(s.id);
      downloadText(`${safeFileName(p.name)}.roadmap.json`, exportProjectJson(p, await repo.getAllViewSettings(p.id)));
    });

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await readFileText(file);
    const existing = new Set((await repo.listProjects()).map(p => p.id));
    const r = importProjectJson(text, existing);
    if (!r.ok) {
      setNotice(null);
      setErrors(r.errors);
      return;
    }
    await act(async () => {
      await repo.saveProject(r.project, null);
      await repo.putAllViewSettings(r.project.id, r.settings);
      setNotice(r.renamedAsCopy ? `Projet importé comme copie : « ${r.project.name} ».` : `Projet importé : « ${r.project.name} ».`);
    });
  };

  const openSnapshots = async (s: ProjectSummary) => {
    setErrors([]);
    try {
      setSnapshotsFor({ p: s, list: await repo.listSnapshots(s.id) });
    } catch (e) {
      setErrors([e instanceof Error ? e.message : String(e)]);
    }
  };

  const restore = (snapshotId: number, takenAt: string) =>
    act(async () => {
      const snap = await repo.getSnapshot(snapshotId);
      if (!snap) throw new Error('Version introuvable');
      const now = new Date().toISOString();
      const restored = { ...snap, id: createId(), name: `${snap.name} (restauré ${stamp(takenAt)})`, archived: false, createdAt: now, updatedAt: now };
      await repo.saveProject(restored, null);
      setSnapshotsFor(null);
      setNotice(`Version restaurée dans un nouveau projet : « ${restored.name} ».`);
    });

  const visible = (projects ?? []).filter(p => (filter === 'archived') === p.archived);

  return (
    <main className="page">
      <header className="page-head">
        <h1>Mes projets</h1>
        <div className="actions">
          <label className="button-like">
            Importer
            <input type="file" accept=".json,application/json" aria-label="Importer un fichier JSON" hidden
              onChange={e => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          <button className="primary" onClick={() => navigate('/nouveau')}>Nouveau projet</button>
        </div>
      </header>

      <p className="banner">
        Vos projets sont enregistrés dans ce navigateur, sur cet appareil. Exportez-les en JSON pour les sauvegarder ou les transférer.
      </p>

      {errors.length > 0 && (
        <div className="error" role="alert"><ul>{errors.map((e, i) => <li key={i}>{e}</li>)}</ul></div>
      )}
      {notice && <p className="notice" role="status">{notice}</p>}

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={filter === 'active'} className={filter === 'active' ? 'active' : ''} onClick={() => setFilter('active')}>Actifs</button>
        <button role="tab" aria-selected={filter === 'archived'} className={filter === 'archived' ? 'active' : ''} onClick={() => setFilter('archived')}>Archivés</button>
      </div>

      {projects === null ? (
        <p>Chargement…</p>
      ) : visible.length === 0 ? (
        <p className="empty">{filter === 'active' ? 'Aucun projet. Créez votre premier projet ou importez un fichier.' : 'Aucun projet archivé.'}</p>
      ) : (
        <ul className="cards">
          {visible.map(p => (
            <li key={p.id} className="card">
              {renaming?.id === p.id ? (
                <form onSubmit={e => { e.preventDefault(); void rename(p.id, renaming.name); }} className="rename">
                  <input aria-label="Nouveau nom" value={renaming.name} autoFocus onChange={e => setRenaming({ id: p.id, name: e.target.value })} />
                  <button type="submit" className="primary">OK</button>
                  <button type="button" onClick={() => setRenaming(null)}>Annuler</button>
                </form>
              ) : (
                <h2><Link to={`/projet/${p.id}`}>{p.name}</Link></h2>
              )}
              <p className="meta">
                {p.startDate && p.endDate ? `${formatFr(p.startDate)} – ${formatFr(p.endDate)} · ` : ''}
                {p.itemCount} élément{p.itemCount > 1 ? 's' : ''} · Modifié le {stamp(p.updatedAt)}
              </p>
              <div className="card-actions">
                <button onClick={() => navigate(`/projet/${p.id}`)} aria-label={`Ouvrir ${p.name}`}>Ouvrir</button>
                <button onClick={() => setRenaming({ id: p.id, name: p.name })} aria-label={`Renommer ${p.name}`}>Renommer</button>
                <button onClick={() => void duplicate(p)} aria-label={`Dupliquer ${p.name}`}>Dupliquer</button>
                <button onClick={() => void setArchived(p, !p.archived)} aria-label={`${p.archived ? 'Désarchiver' : 'Archiver'} ${p.name}`}>
                  {p.archived ? 'Désarchiver' : 'Archiver'}
                </button>
                <button onClick={() => void exportOne(p)} aria-label={`Exporter ${p.name}`}>Exporter</button>
                <button onClick={() => void openSnapshots(p)} aria-label={`Restaurer une version de ${p.name}`}>Restaurer une version</button>
                <button className="danger-text" onClick={() => setToDelete(p)} aria-label={`Supprimer ${p.name}`}>Supprimer</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {toDelete && (
        <ConfirmDialog
          title="Supprimer le projet ?"
          message={`« ${toDelete.name} » et ses versions enregistrées seront supprimés de ce navigateur. Cette action est irréversible.`}
          confirmLabel="Supprimer définitivement"
          danger
          onCancel={() => setToDelete(null)}
          onConfirm={() => { const p = toDelete; setToDelete(null); void act(() => repo.deleteProject(p.id)); }}
        />
      )}

      {snapshotsFor && (
        <div className="modal-backdrop" role="presentation" onClick={() => setSnapshotsFor(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="Versions enregistrées" onClick={e => e.stopPropagation()}>
            <h2>Versions de « {snapshotsFor.p.name} »</h2>
            {snapshotsFor.list.length === 0 ? (
              <p>Aucune version enregistrée pour l'instant. Une version est conservée à chaque ouverture et toutes les 10 minutes de travail.</p>
            ) : (
              <ul className="snapshots">
                {snapshotsFor.list.map(s => (
                  <li key={s.id}>
                    {stamp(s.takenAt)} <button onClick={() => void restore(s.id, s.takenAt)}>Restaurer dans un nouveau projet</button>
                  </li>
                ))}
              </ul>
            )}
            <div className="modal-actions"><button onClick={() => setSnapshotsFor(null)}>Fermer</button></div>
          </div>
        </div>
      )}
    </main>
  );
}
