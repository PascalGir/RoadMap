import { Component, type ReactNode } from 'react';
import { useProjectStore } from '../../state/store';
import { downloadText, exportProjectJson, safeFileName } from '../../persistence/exchange';

interface State { error: Error | null }

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(error);
  }

  private exportRescue = () => {
    const p = useProjectStore.getState().project;
    if (p) downloadText(`${safeFileName(p.name)}.secours.roadmap.json`, exportProjectJson(p, {}));
  };

  render() {
    if (!this.state.error) return this.props.children;
    const hasProject = !!useProjectStore.getState().project;
    return (
      <main className="page">
        <h1>Une erreur est survenue</h1>
        <p className="error">{this.state.error.message}</p>
        {hasProject && <button className="primary" onClick={this.exportRescue}>Exporter une copie de secours</button>}{' '}
        <button onClick={() => { window.location.hash = '#/'; window.location.reload(); }}>Retour à mes projets</button>
      </main>
    );
  }
}
