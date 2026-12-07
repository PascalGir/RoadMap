import { useEffect, useRef, useState } from 'react';

/**
 * Champ validé au blur ou à Entrée (une commande par champ, spec §9.4).
 * onCommit renvoie un message d'erreur, ou null si la valeur est acceptée.
 */
export function CommitField(props: {
  label: string;
  value: string;
  onCommit(v: string): string | null;
  multiline?: boolean;
  placeholder?: string;
  autoFocus?: boolean;
  inputMode?: 'numeric' | 'text';
}) {
  const [local, setLocal] = useState(props.value);
  const [error, setError] = useState<string | null>(null);
  const focused = useRef(false);
  const cancelled = useRef(false);

  useEffect(() => {
    if (!focused.current) {
      setLocal(props.value);
      setError(null);
    }
  }, [props.value]);

  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setLocal(props.value);
      setError(null);
      return;
    }
    if (local === props.value) {
      setError(null);
      return;
    }
    const err = props.onCommit(local);
    setError(err);
    if (err === null) setLocal(local);
  };

  const common = {
    value: local,
    placeholder: props.placeholder,
    autoFocus: props.autoFocus,
    'aria-invalid': error ? true : undefined,
    onFocus: () => { focused.current = true; },
    onBlur: () => { focused.current = false; commit(); },
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setLocal(e.target.value),
  };

  return (
    <label className="field">
      {props.label}
      {props.multiline ? (
        <textarea rows={3} {...common} />
      ) : (
        <input
          {...common}
          inputMode={props.inputMode}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); }
            if (e.key === 'Escape') { cancelled.current = true; setLocal(props.value); setError(null); (e.target as HTMLInputElement).blur(); }
          }}
        />
      )}
      {error && <span className="error" role="alert">{error}</span>}
    </label>
  );
}
