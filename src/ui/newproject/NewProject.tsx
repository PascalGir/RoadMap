import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { parseFr } from '../../domain/dates';
import { newProject } from '../../domain/model';
import { repo } from '../../persistence/db';

export default function NewProject() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return setError('Le nom du projet est obligatoire.');
    const s = start.trim() ? parseFr(start) : undefined;
    const f = end.trim() ? parseFr(end) : undefined;
    if (s === null) return setError('Date de début invalide (format jj.mm.aaaa).');
    if (f === null) return setError('Date de fin invalide (format jj.mm.aaaa).');
    if (s && f && f < s) return setError('La fin doit être après le début.');
    setError(null);
    setBusy(true);
    try {
      const p = newProject(n, { startDate: s, endDate: f });
      await repo.saveProject(p, null);
      navigate(`/projet/${p.id}`);
    } catch (err) {
      setError(`Impossible d'enregistrer le projet : ${err instanceof Error ? err.message : String(err)}`);
      setBusy(false);
    }
  };

  return (
    <main className="page narrow">
      <p><Link to="/">← Mes projets</Link></p>
      <h1>Nouveau projet</h1>
      <form className="form" onSubmit={submit} noValidate>
        <label>Nom du projet<input value={name} onChange={e => setName(e.target.value)} autoFocus /></label>
        <div className="row">
          <label>Début (jj.mm.aaaa)<input value={start} onChange={e => setStart(e.target.value)} placeholder="01.01.2027" /></label>
          <label>Fin (jj.mm.aaaa)<input value={end} onChange={e => setEnd(e.target.value)} placeholder="31.12.2027" /></label>
        </div>
        <p className="hint">L'analyse automatique d'un texte de projet arrive dans une prochaine version. Vous pouvez dès maintenant partir d'un projet vide.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div><button className="primary" type="submit" disabled={busy}>Créer un projet vide</button></div>
      </form>
    </main>
  );
}
