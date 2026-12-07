import { HashRouter, Route, Routes } from 'react-router-dom';
import Dashboard from './ui/dashboard/Dashboard';
import NewProject from './ui/newproject/NewProject';
import Editor from './ui/editor/Editor';
import AnalyzeIntoProject from './ui/analyze/AnalyzeIntoProject';
import './styles.css';
import { ErrorBoundary } from './ui/common/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
    <HashRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/nouveau" element={<NewProject />} />
        <Route path="/projet/:id" element={<Editor />} />
        <Route path="/projet/:id/analyser" element={<AnalyzeIntoProject />} />
      </Routes>
    </HashRouter>
    </ErrorBoundary>
  );
}
