import { HashRouter, Route, Routes } from 'react-router-dom';
import Dashboard from './ui/dashboard/Dashboard';
import NewProject from './ui/newproject/NewProject';
import Editor from './ui/editor/Editor';
import './styles.css';

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/nouveau" element={<NewProject />} />
        <Route path="/projet/:id" element={<Editor />} />
      </Routes>
    </HashRouter>
  );
}
