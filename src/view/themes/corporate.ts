import type { ThemeTokens } from './tokens';

/** Thème Corporate provisoire (spec §8.4) — les styles définitifs viennent au Plan 3. */
export const corporateTheme: ThemeTokens = {
  name: 'corporate',
  font: 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif',
  fontSize: 12,
  rowHeight: 32,
  barHeight: 18,
  barRadius: 3,
  milestoneSize: 14,
  colors: {
    background: '#ffffff', text: '#1d2433', grid: '#eef0f4', gridMajor: '#d5dae3', nonWorking: '#f3f4f7',
    today: '#d1495b', bar: '#1f3a5f', barText: '#ffffff', milestone: '#b3541e', dependency: '#7a8394',
    violated: '#c62828', warning: '#b26a00', selection: '#2f6fb3', laneAlt: '#fafbfc', groupLane: '#eef2f7', header: '#5b6478',
  },
  phasePalette: ['#1f3a5f', '#2c4f7c', '#3d6290', '#4f74a3'],
  colorByPhase: false,
  milestoneStyle: 'shape',
  laneStyle: 'stripes',
  cardBackground: '#ffffff',
};
