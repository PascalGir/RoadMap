/** Normalisation et découpage d'un texte libre en phrases / lignes, positions préservées. */

const CHAR_MAP: Record<string, string> = {
  ' ': ' ', ' ': ' ', ' ': ' ', '\t': ' ',
  '’': "'", '‘': "'", 'ʼ': "'",
  '–': '-', '—': '-', '−': '-',
  '•': '-', '▪': '-', '◦': '-', '●': '-', '·': '-',
  '\r': '\n', '\u000b': '\n', '\u000c': '\n', '\u2028': '\n', '\u2029': '\n', '\u0085': '\n',
};

/** Remplace caractère pour caractère : la longueur (donc les positions) ne change pas. */
export function normalizeText(t: string): string {
  // eslint-disable-next-line no-control-regex -- sauts de ligne \v et \f collés depuis Word
  return t.replace(/[\u00a0\u202f\u2007\t\u2019\u2018\u02bc\u2013\u2014\u2212\u2022\u25aa\u25e6\u25cf\u00b7\r\u000b\u000c\u2028\u2029\u0085]/g, c => CHAR_MAP[c]);
}

export interface Segment { text: string; start: number; end: number; isListItem: boolean }

const ABBREVIATIONS = new Set(['sem', 'resp', 'env', 'ex', 'cf', 'p', 'etc', 'n°', 'no', 'm', 'mme', 'st', 'av', 'apr', 'réf', 'ref',
  'janv', 'févr', 'fevr', 'fév', 'fev', 'avr', 'juil', 'sept', 'oct', 'nov', 'déc', 'dec']);
/** Sans retour arrière quadratique : la ponctuation finale est exclue par la dernière classe. */
const URL_RE = /https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]]/gi;
const BULLET_RE = /^(\s*)(?:[-*•▪◦]|\d{1,2}[.)])\s+/;

function pushTrimmed(out: Segment[], line: string, offset: number, from: number, to: number, isListItem: boolean) {
  let a = from;
  let b = to;
  while (a < b && /\s/.test(line[a])) a++;
  while (b > a && /\s/.test(line[b - 1])) b--;
  if (b > a) out.push({ text: line.slice(a, b), start: offset + a, end: offset + b, isListItem });
}

export function segment(t: string): Segment[] {
  const out: Segment[] = [];
  let offset = 0;
  for (const line of t.split('\n')) {
    const lineStart = offset;
    offset += line.length + 1;
    if (!line.trim()) continue;
    const bullet = BULLET_RE.exec(line);
    const isListItem = !!bullet;
    let from = bullet ? bullet[0].length : 0;
    const urls: [number, number][] = [];
    for (const m of line.matchAll(URL_RE)) urls.push([m.index!, m.index! + m[0].length]);
    const inUrl = (i: number) => urls.some(([a, b]) => i >= a && i < b);
    for (let i = from; i < line.length; i++) {
      const ch = line[i];
      if (!'.!?;'.includes(ch) || inUrl(i)) continue;
      const next = line[i + 1];
      if (ch === '.') {
        if (/\d/.test(line[i - 1] ?? '') && /\d/.test(next ?? '')) continue;
        let j = i - 1;
        while (j >= from && /[\p{L}°]/u.test(line[j])) j--;
        const word = j < i - 1 ? line.slice(j + 1, i).toLowerCase() : undefined;
        if (word && ABBREVIATIONS.has(word)) continue;
        if (next !== undefined && !/\s/.test(next)) continue;
      }
      pushTrimmed(out, line, lineStart, from, i, isListItem);
      from = i + 1;
    }
    pushTrimmed(out, line, lineStart, from, line.length, isListItem);
  }
  return out;
}
