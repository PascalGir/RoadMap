import { corporateTheme } from './corporate';
import { modernTheme } from './modern';
import type { ThemeTokens } from './tokens';

export type { ThemeTokens } from './tokens';
export { corporateTheme, modernTheme };

export function getTheme(name: 'corporate' | 'modern'): ThemeTokens {
  return name === 'modern' ? modernTheme : corporateTheme;
}

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const ch = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Rapport de contraste WCAG entre deux couleurs #rrggbb. */
export function contrastRatio(fg: string, bg: string): number {
  const a = luminance(fg), b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** Couleur de texte la plus lisible (blanc ou encre) sur un fond donné. */
export function readableTextOn(bg: string): '#ffffff' | '#1d2433' {
  if (!/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(bg)) return '#ffffff';
  return contrastRatio('#ffffff', bg) >= contrastRatio('#1d2433', bg) ? '#ffffff' : '#1d2433';
}

const ICONS: [RegExp, string][] = [
  [/mise en production|\bmep\b|go.?live|bascule|lancement/i, '↗'],
  [/validation|recette|accept/i, '✓'],
  [/livraison|livrable/i, '▣'],
  [/d[ée]cision|go.?no.?go|arbitrage/i, '⚖'],
  [/comit[ée]|copil|r[ée]union/i, '☰'],
  [/signature|contrat/i, '✎'],
];

/** Pictogramme de jalon (thème Moderne) : d'après la catégorie, sinon le nom. */
export function milestoneIcon(name: string, category: string | undefined): string {
  for (const [re, icon] of ICONS) if (category && re.test(category)) return icon;
  for (const [re, icon] of ICONS) if (re.test(name)) return icon;
  return '◆';
}
