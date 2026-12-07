import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { applyAnalysis } from '../../analysis/apply';
import { toDraft } from '../../analysis/draft';
import { localRuleAnalyzer } from '../../analysis/localAnalyzer';
import type { AnalysisDraft } from '../../analysis/types';
import { formatFr, parseFr, todayISO, type ISODate } from '../../domain/dates';
import { lastDay, newProject } from '../../domain/model';
import { repo } from '../../persistence/db';
import { ValidationView } from '../validation/ValidationView';

export default function NewProject() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<AnalysisDraft | null>(null);
  const [analyzedText, setAnalyzedText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Bornes saisies, ou un message d'erreur. */
  const bounds = (): { s?: ISODate; f?: ISODate } | string => {
    const s = start.trim() ? parseFr(start) : undefined;
    const f = end.trim() ? parseFr(end) : undefined;
    if (s === null) return 'Date de début invalide (format jj.mm.aaaa).';
    if (f === null) return 'Date de fin invalide (format jj.mm.aaaa).';
    if (s && f && f < s) return 'La fin doit être après le début.';
    return { s, f };
  };

  const save = async (build: (b: { s?: ISODate; f?: ISODate }) => ReturnType<typeof newProject>, query = '') => {
    const b = bounds();
    if (typeof b === 'string') return setError(b);
    setError(null);
    setBusy(true);
    try {
      const p = build(b);
      await repo.saveProject(p, null);
      navigate(`/projet/${p.id}${query}`);
    } catch (err) {
      setError(`Impossible d'enregistrer le projet : ${err instanceof Error ? err.message : String(err)}`);
      setBusy(false);
    }
  };

  const createEmpty = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Le nom du projet est obligatoire.');
    void save(b => newProject(name.trim(), { startDate: b.s, endDate: b.f }));
  };

  const analyze = async () => {
    const b = bounds();
    if (typeof b === 'string') return setError(b);
    setError(null);
    const r = await localRuleAnalyzer.analyze(text, { projectStart: b.s, projectEnd: b.f, today: todayISO() });
    const d = toDraft(r);
    setDraft(d);
    setAnalyzedText(text);
    if (!name.trim() && d.projectName) setName(d.projectName);
    if (!start.trim() && d.projectStart) setStart(formatFr(d.projectStart.date));
    if (!end.trim() && d.projectEnd) setEnd(formatFr(lastDay(d.projectEnd)));
  };

  const generate = () => {
    if (!draft) return;
    const finalName = name.trim() || draft.projectName.trim() || 'Projet sans nom';
    void save(b => applyAnalysis(newProject(finalName, { startDate: b.s, endDate: b.f }), draft, analyzedText, localRuleAnalyzer.id, new Date().toISOString()), '?choisir=1');
  };

  return (
    <main className={`page ${draft ? '' : 'narrow'}`}>
      <p><Link to="/">← Mes projets</Link></p>
      <h1>Nouveau projet</h1>
      <form className="form" onSubmit={createEmpty} noValidate>
        <label>Nom du projet<input value={name} onChange={e => setName(e.target.value)} autoFocus /></label>
        <div className="row">
          <label>Début (jj.mm.aaaa)<input value={start} onChange={e => setStart(e.target.value)} placeholder="01.01.2027" /></label>
          <label>Fin (jj.mm.aaaa)<input value={end} onChange={e => setEnd(e.target.value)} placeholder="31.12.2027" /></label>
        </div>
        {!draft && (
          <label>Texte du projet
            <textarea className="source-input" value={text} onChange={e => setText(e.target.value)}
              placeholder="Collez un compte rendu, un planning ou une description du projet. Exemple : « La phase de préparation se déroule en janvier 2027. Les tests auront lieu en avril. La mise en production est prévue en mai 2027. »" />
          </label>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {!draft ? (
          <div className="row-buttons">
            <button type="button" className="primary" disabled={!text.trim() || busy} onClick={() => void analyze()}>Analyser mon projet</button>
            <button type="submit" disabled={busy}>Créer un projet vide</button>
          </div>
        ) : (
          <p><button type="button" className="link-button" onClick={() => setDraft(null)}>← Modifier le texte</button></p>
        )}
      </form>
      {draft && (
        <ValidationView text={analyzedText} draft={draft} onChange={setDraft} onGenerate={generate} generateLabel="Générer les RoadMaps" busy={busy} />
      )}
    </main>
  );
}
