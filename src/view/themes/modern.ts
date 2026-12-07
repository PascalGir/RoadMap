import type { ThemeTokens } from './tokens';

/** Thème Moderne (maquettes validées le 07.12.2026) : couleurs par phase, blocs arrondis, jalons en cartes. */
export const modernTheme: ThemeTokens = {
  name: 'modern',
  font: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
  fontSize: 12,
  rowHeight: 38,
  barHeight: 22,
  barRadius: 11,
  milestoneSize: 20,
  colors: {
    background: '#ffffff', text: '#1d2433', grid: '#f0eef8', gridMajor: '#ddd8f0', nonWorking: '#f7f5fc',
    today: '#d1495b', bar: '#2f6fb3', barText: '#ffffff', milestone: '#7a4fc2', dependency: '#8a84a8',
    violated: '#c62828', warning: '#b26a00', selection: '#1d2433', laneAlt: '#ffffff', groupLane: '#f6f3ff', header: '#5b5675',
  },
  phasePalette: ['#2f6fb3', '#7a4fc2', '#0d7a67', '#c2410c'],
  colorByPhase: true,
  milestoneStyle: 'card',
  laneStyle: 'plain',
  cardBackground: '#f6f3ff',
};
