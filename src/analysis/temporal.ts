/**
 * Repérage des expressions temporelles françaises (spec §7.2).
 * Chaque repère donne un intervalle, une précision et dit si l'année était écrite.
 * Règle cardinale : sans année disponible, aucune date n'est produite.
 */
import { addDays, endOfUnit, isISODate, makeDate, startOfUnit, type ISODate } from '../domain/dates';
import type { DateValue } from '../domain/model';

export interface TemporalHit {
  start: number;
  end: number;
  text: string;
  from: ISODate | null;
  to: ISODate | null;
  precision: DateValue['precision'];
  yearExplicit: boolean;
  /** Année utilisée (écrite ou reprise du contexte), null si aucune. */
  year: number | null;
  relative?: { workingDays: number; label: string };
  /** Borne floue (début / mi / fin de mois). */
  floating: boolean;
}

// Frontières de mot compatibles avec les lettres accentuées.
const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';
const MONTH = '(janv(?:ier|\\.)?|f[ée]vr(?:ier|\\.)?|mars|avr(?:il|\\.)?|mai|juin|juil(?:let|\\.)?|ao[uû]t|sept(?:embre|\\.)?|oct(?:obre|\\.)?|nov(?:embre|\\.)?|d[ée]c(?:embre|\\.)?)';
const YEAR = '(20\\d{2})';
const NUMBER_WORDS: Record<string, number> = {
  un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, quinze: 15, vingt: 20,
};
const NUM = `(\\d{1,3}|${Object.keys(NUMBER_WORDS).join('|')})`;
const ORDINAL: Record<string, number> = {
  premier: 1, '1er': 1, '1e': 1, '1re': 1, deuxième: 2, deuxieme: 2, second: 2, seconde: 2, '2e': 2, '2ème': 2, '2eme': 2,
  troisième: 3, troisieme: 3, '3e': 3, '3ème': 3, '3eme': 3, quatrième: 4, quatrieme: 4, '4e': 4, '4ème': 4, '4eme': 4,
};

function strip(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function monthIndex(word: string): number {
  const w = strip(word).replace('.', '');
  if (w.startsWith('juil')) return 7;
  const map: [string, number][] = [['jan', 1], ['fev', 2], ['mar', 3], ['avr', 4], ['mai', 5], ['juin', 6], ['aou', 8], ['sep', 9], ['oct', 10], ['nov', 11], ['dec', 12]];
  return map.find(([p]) => w.startsWith(p))?.[1] ?? 0;
}

function num(word: string): number {
  return /^\d+$/.test(word) ? Number(word) : NUMBER_WORDS[strip(word)] ?? 0;
}

interface Raw {
  start: number; end: number;
  precision: DateValue['precision'];
  floating?: boolean;
  /** Année écrite, ou null. */
  year: number | null;
  /** Calcule l'intervalle pour une année donnée. */
  build?: (year: number) => [ISODate, ISODate] | null;
  relative?: { workingDays: number; label: string };
}

type Matcher = { re: RegExp; make(m: RegExpExecArray, s: string): Omit<Raw, 'start' | 'end'> | null };

/** Un code court (S3, T2, Q1…) n'est une date qu'avec un mot de contexte, en début de texte ou suivi d'une année. */
const SHORT_CODE_CONTEXT = /(?:^|[:(-]\s*|(?:en|au|aux|dès|des|pour|du|de|d'|le|la|à|a|fin|début|debut|mi|courant|vers|jusqu'en|jusqu'au)\s+)$/iu;
function shortCodeOk(m: RegExpExecArray, s: string, yearGroup: number): boolean {
  return !!m[yearGroup] || SHORT_CODE_CONTEXT.test(s.slice(Math.max(0, m.index - 20), m.index));
}

const monthSpan = (m1: number, m2: number) => (y: number): [ISODate, ISODate] => [makeDate(y, m1, 1), makeDate(y, m2 + 1, 0)];

function isoWeekStart(year: number, week: number): ISODate {
  const jan4 = makeDate(year, 1, 4);
  return addDays(startOfUnit(jan4, 'week'), (week - 1) * 7);
}

function validDay(y: number, m: number, d: number): ISODate | null {
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return isISODate(iso) ? iso : null;
}

const MATCHERS: Matcher[] = [
  // Durées relatives : « pendant deux semaines », « sur 3 mois ».
  {
    re: new RegExp(`${B}(?:pendant|durant|sur|en)\\s+${NUM}\\s+(jours?|semaines?|mois)${E}`, 'giu'),
    make(m) {
      const n = num(m[1]);
      if (!n) return null;
      const unit = strip(m[2]);
      const wd = unit.startsWith('jour') ? n : unit.startsWith('semaine') ? 5 * n : Math.round((n * 65) / 3);
      const label = unit.startsWith('jour') ? `${n} jour${n > 1 ? 's' : ''}` : unit.startsWith('semaine') ? `${n} semaine${n > 1 ? 's' : ''}` : `${n} mois`;
      return { precision: 'day', year: null, relative: { workingDays: wd, label } };
    },
  },
  // « du 3 au 14 mai 2027 »
  {
    re: new RegExp(`${B}du\\s+(\\d{1,2})(?:er)?(?:\\s+${MONTH})?\\s+au\\s+(\\d{1,2})(?:er)?\\s+${MONTH}(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) {
      const m2 = monthIndex(m[4]);
      const m1 = m[2] ? monthIndex(m[2]) : m2;
      const d1 = Number(m[1]), d2 = Number(m[3]);
      return {
        precision: 'day', year: m[5] ? Number(m[5]) : null,
        build: y => { const a = validDay(m2 < m1 ? y - 1 : y, m1, d1), b = validDay(y, m2, d2); return a && b ? [a, b] : null; },
      };
    },
  },
  // 3-14 mai 2027, les 3 et 4 mai 2027
  {
    re: new RegExp(`${B}(?:(?:les|du)\\s+)?(\\d{1,2})(?:er)?\\s*(?:-|et|à|au)\\s*(\\d{1,2})(?:er)?\\s+${MONTH}(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) {
      const mo = monthIndex(m[3]);
      const d1 = Number(m[1]), d2 = Number(m[2]);
      if (d2 < d1) return null;
      return { precision: 'day', year: m[4] ? Number(m[4]) : null, build: y => { const a = validDay(y, mo, d1), b = validDay(y, mo, d2); return a && b ? [a, b] : null; } };
    },
  },
  // 15.04.2027, 15/04/2027
  {
    re: new RegExp(`${B}(\\d{1,2})[./](\\d{1,2})[./]${YEAR}${E}`, 'gu'),
    make(m) {
      const d = validDay(Number(m[3]), Number(m[2]), Number(m[1]));
      return d ? { precision: 'day', year: Number(m[3]), build: () => [d, d] } : null;
    },
  },
  // 2027-04-15
  {
    re: new RegExp(`${B}${YEAR}-(\\d{2})-(\\d{2})${E}`, 'gu'),
    make(m) {
      const d = validDay(Number(m[1]), Number(m[2]), Number(m[3]));
      return d ? { precision: 'day', year: Number(m[1]), build: () => [d, d] } : null;
    },
  },
  // 15 avril 2027 / le 15 avril (contexte obligatoire sans année)
  {
    re: new RegExp(`${B}(?:(?:le|au|du|dès|des|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\\s+)?(\\d{1,2})(?:er)?\\s+${MONTH}(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) {
      const hasContext = /^\s*\p{L}/u.test(m[0]);
      if (!m[3] && !hasContext) return null;
      const mo = monthIndex(m[2]), d = Number(m[1]);
      return { precision: 'day', year: m[3] ? Number(m[3]) : null, build: y => { const x = validDay(y, mo, d); return x ? [x, x] : null; } };
    },
  },
  // le 3.5 (jour.mois sans année, contexte obligatoire)
  {
    re: new RegExp(`${B}(?:le|au|du|dès)\\s+(\\d{1,2})\\.(\\d{1,2})(?![.\\d])`, 'giu'),
    make(m) {
      const d = Number(m[1]), mo = Number(m[2]);
      return { precision: 'day', year: null, build: y => { const x = validDay(y, mo, d); return x ? [x, x] : null; } };
    },
  },
  // début / mi / fin avril
  {
    re: new RegExp(`${B}(début|debut|mi|fin)\\s*-?\\s*(?:de\\s+|d')?${MONTH}(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) {
      const part = strip(m[1]);
      const mo = monthIndex(m[2]);
      return {
        precision: 'month_part', floating: true, year: m[3] ? Number(m[3]) : null,
        build: y => {
          if (part.startsWith('deb')) return [makeDate(y, mo, 1), makeDate(y, mo, 10)];
          if (part === 'mi') return [makeDate(y, mo, 11), makeDate(y, mo, 20)];
          return [makeDate(y, mo, 21), makeDate(y, mo + 1, 0)];
        },
      };
    },
  },
  // de février à mars / entre février et avril / en février et mars
  {
    re: new RegExp(`${B}(?:(?:de|d'|entre|en|durant|pendant|courant)\\s+)?${MONTH}(?:\\s+${YEAR})?(?:\\s*-\\s*|\\s+(?:à|a|et|jusqu'à|jusqu'en)\\s+)(?:fin\\s+)?${MONTH}(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) {
      const m1 = monthIndex(m[1]), m2 = monthIndex(m[3]);
      const y1Explicit = m[2] ? Number(m[2]) : null;
      // « de novembre 2027 à février » : la fin tombe l'année suivante.
      const y2 = m[4] ? Number(m[4]) : y1Explicit !== null ? (m2 < m1 ? y1Explicit + 1 : y1Explicit) : null;
      return {
        precision: 'month', year: y2,
        build: y => {
          const ya = y1Explicit ?? (m2 < m1 ? y - 1 : y);
          return [makeDate(ya, m1, 1), makeDate(y, m2 + 1, 0)];
        },
      };
    },
  },
  // T2 2027, Q2
  {
    re: new RegExp(`${B}[TQ]([1-4])(?:\\s+${YEAR})?${E}`, 'gu'),
    make(m, s) { if (!shortCodeOk(m, s, 2)) return null; const q = Number(m[1]); return { precision: 'quarter', year: m[2] ? Number(m[2]) : null, build: monthSpan(3 * q - 2, 3 * q) }; },
  },
  // 2e trimestre 2027, premier trimestre
  {
    re: new RegExp(`${B}(premier|1er|1e|deuxième|deuxieme|second|2e|2ème|2eme|troisième|troisieme|3e|3ème|3eme|quatrième|quatrieme|4e|4ème|4eme)\\s+trimestre(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) { const q = ORDINAL[strip(m[1])] ?? ORDINAL[m[1].toLowerCase()]; return q ? { precision: 'quarter', year: m[2] ? Number(m[2]) : null, build: monthSpan(3 * q - 2, 3 * q) } : null; },
  },
  // S1 2027 (semestre)
  {
    re: new RegExp(`${B}S([12])(?:\\s+${YEAR})?${E}`, 'gu'),
    make(m, str) { if (!shortCodeOk(m, str, 2)) return null; const s = Number(m[1]); return { precision: 'semester', year: m[2] ? Number(m[2]) : null, build: monthSpan(6 * s - 5, 6 * s) }; },
  },
  // premier semestre 2027
  {
    re: new RegExp(`${B}(premier|1er|1e|second|deuxième|deuxieme|2e|2ème|2eme)\\s+semestre(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) { const s = ORDINAL[strip(m[1])] ?? ORDINAL[m[1].toLowerCase()]; return s ? { precision: 'semester', year: m[2] ? Number(m[2]) : null, build: monthSpan(6 * s - 5, 6 * s) } : null; },
  },
  // semaine 14, sem. 14, S14, KW14
  {
    re: new RegExp(`${B}(?:semaine|sem\\.?|S|KW)\\s*(\\d{1,2})(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m, s) {
      const w = Number(m[1]);
      if (w < 1 || w > 53) return null;
      if (/^s\d/i.test(m[0]) && (w < 3 || !shortCodeOk(m, s, 2))) return null;
      return { precision: 'week', year: m[2] ? Number(m[2]) : null, build: y => { const s = isoWeekStart(y, w); return [s, addDays(s, 6)]; } };
    },
  },
  // en avril 2027 / avril 2027 / courant mai / durant le mois de janvier
  {
    re: new RegExp(`${B}(?:(?:en|durant\\s+le\\s+mois\\s+de|pendant\\s+le\\s+mois\\s+de|au\\s+mois\\s+de|le\\s+mois\\s+de|courant|dès|des|pour|durant|pendant)\\s+)?${MONTH}(?:\\s+${YEAR})?${E}`, 'giu'),
    make(m) {
      const hasPrefix = /^\s*\p{L}+\s/u.test(m[0]) && strip(m[0]).trim() !== strip(m[1]);
      if (!hasPrefix && !m[2]) return null;
      const mo = monthIndex(m[1]);
      return { precision: 'month', year: m[2] ? Number(m[2]) : null, build: monthSpan(mo, mo) };
    },
  },
  // en 2027
  {
    re: new RegExp(`${B}(?:en|durant|courant|pour|d'ici)\\s+${YEAR}${E}`, 'giu'),
    make(m) { return { precision: 'year', year: Number(m[1]), build: y => [makeDate(y, 1, 1), makeDate(y, 12, 31)] }; },
  },
];

export function findTemporal(s: string, defaultYear: number | null): TemporalHit[] {
  const covered: boolean[] = new Array(s.length).fill(false);
  const raws: Raw[] = [];
  for (const { re, make } of MATCHERS) {
    re.lastIndex = 0;
    for (let m = re.exec(s); m; m = re.exec(s)) {
      const start = m.index, end = m.index + m[0].length;
      if (covered.slice(start, end).some(Boolean)) continue;
      const r = make(m, s);
      if (!r) continue;
      for (let i = start; i < end; i++) covered[i] = true;
      raws.push({ ...r, start, end });
    }
  }
  raws.sort((a, b) => a.start - b.start);
  let prevExplicit: number | null = null;
  return raws.map((r, i) => {
    const explicit = r.year !== null;
    if (explicit) prevExplicit = r.year;
    // Année manquante : celle écrite plus tôt dans la phrase, sinon plus loin, sinon le contexte.
    const nextExplicit = raws.slice(i + 1).find(x => x.year !== null && !x.relative)?.year ?? null;
    const used = explicit ? r.year : prevExplicit ?? nextExplicit ?? defaultYear;
    const span = r.build && used !== null ? r.build(used) : null;
    const hit: TemporalHit = {
      start: r.start, end: r.end, text: s.slice(r.start, r.end),
      from: span ? span[0] : null, to: span ? span[1] : null,
      precision: r.precision, yearExplicit: explicit, year: r.relative ? null : used,
      floating: !!r.floating,
    };
    if (r.relative) hit.relative = r.relative;
    return hit;
  });
}

const UNCERTAIN = [
  'envisag', 'environ', 'estim', 'probabl', 'si possible', 'a confirmer', 'tbd', 'tbc', 'approximativement',
  'aux alentours', 'sous reserve', 'a preciser', 'previsionnel', 'indicati',
];

export function uncertaintyIn(s: string): boolean {
  const t = strip(s);
  return UNCERTAIN.some(w => t.includes(w)) || /(?<![\p{L}])vers(?![\p{L}])/u.test(t);
}

/** Bornes d'une unité de précision (utilitaire pour l'assemblage). */
export function periodOf(d: ISODate, precision: 'week' | 'month' | 'quarter' | 'semester' | 'year'): [ISODate, ISODate] {
  return [startOfUnit(d, precision), endOfUnit(d, precision)];
}
