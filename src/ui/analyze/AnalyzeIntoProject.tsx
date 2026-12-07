import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { applyAnalysis } from '../../analysis/apply';
import { toDraft } from '../../analysis/draft';
import { localRuleAnalyzer } from '../../analysis/localAnalyzer';
import type { AnalysisDraft } from '../../analysis/types';
import { todayISO } from '../../domain/dates';
import type { Project } from '../../domain/model';
import { ConflictError, repo } from '../../persistence/db';
import { ValidationView } from '../validation/ValidationView';

/** Réanalyse : ajoute au projet existant les éléments d'un nouveau texte (spec §9.4). */
export default function AnalyzeIntoProject() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [project, setProject] = useState<Project | null | 'missing'>(null);
  const [text, setText] = useState('');
  const [analyzedText, setAnalyzedText] = useState('');
  const [draft, setDraft] = useState<AnalysisDraft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const p = id ? await repo.getProject(id).catch(() => null) : null;
      if (alive) setProject(p ?? 'missing');
    })();
    return () => { alive = false; };
  }, [id]);

  if (project === null) return <main className="page"><p>Chargement…</p></main>;
  if (project === 'missing') return <main className="page"><h1>Projet introuvable</h1><Link to="/">← Mes projets</Link></main>;

  const analyze = async () => {
    const r = await localRuleAnalyzer.analyze(text, { projectStart: project.startDate, projectEnd: project.endDate, today: todayISO() });
    setDraft(toDraft(r, project));
    setAnalyzedText(text);
    setError(null);
  };

  const add = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      // Relit la dernière version enregistrée : rien n'est écrasé.
      const latest = await repo.getProject(project.id);
      if (!latest) throw new Error('Projet introuvable');
      const next = applyAnalysis(latest, draft, analyzedText, localRuleAnalyzer.id, new Date().toISOString());
      await repo.saveProject(next, latest.updatedAt);
      navigate(`/projet/${project.id}`);
    } catch (e) {
      setError(e instanceof ConflictError
        ? 'Le projet a été modifié dans un autre onglet pendant l’analyse. Réessayez : votre texte et vos corrections sont conservés.'
        : `Impossible d'enregistrer : ${e instanceof Error ? e.message : String(e)}`);
      setBusy(false);
    }
  };

  return (
    <main className={`page ${draft ? '' : 'narrow'}`}>
      <p><Link to={`/projet/${project.id}`}>← Retour au projet</Link></p>
      <h1>Analyser un texte pour « {project.name} »</h1>
      {!draft ? (
        <div className="form">
          <label>Texte du projet
            <textarea className="source-input" value={text} onChange={e => setText(e.target.value)}
              placeholder="Collez un compte rendu ou un planning. Les éléments trouvés seront ajoutés au projet après validation." />
          </label>
          <div className="row-buttons">
            <button className="primary" disabled={!text.trim()} onClick={() => void analyze()}>Analyser</button>
          </div>
        </div>
      ) : (
        <p><button type="button" className="link-button" onClick={() => setDraft(null)}>← Modifier le texte</button></p>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {draft && (
        <ValidationView text={analyzedText} draft={draft} onChange={setDraft} onGenerate={() => void add()} generateLabel="Ajouter au projet" existing={project} busy={busy} />
      )}
    </main>
  );
}
