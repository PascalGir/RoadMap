import { render, screen } from '@testing-library/react';
import App from '../../src/App';

it('affiche le tableau de bord sur la route racine', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Mes projets' })).toBeInTheDocument();
});
