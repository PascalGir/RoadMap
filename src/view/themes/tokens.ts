export interface ThemeTokens {
  name: 'corporate' | 'modern';
  font: string;
  fontSize: number;
  rowHeight: number;
  barHeight: number;
  barRadius: number;
  milestoneSize: number;
  colors: {
    background: string; text: string; grid: string; gridMajor: string; nonWorking: string; today: string;
    bar: string; barText: string; milestone: string; dependency: string; violated: string; warning: string;
    selection: string; laneAlt: string; groupLane: string; header: string;
  };
  phasePalette: string[];
  /** Une couleur par phase (Moderne) ou une teinte unique (Corporate). */
  colorByPhase: boolean;
  /** Jalon en forme simple (losange…) ou en carte arrondie avec pictogramme. */
  milestoneStyle: 'shape' | 'card';
  laneStyle: 'stripes' | 'plain';
  /** Arrière-plan des étiquettes de jalon (carte). */
  cardBackground: string;
}
