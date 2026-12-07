/**
 * Classement d'une phrase et extraction de ses entités (spec §7.2).
 * Règle : on ne fait un jalon que d'un mot-clé explicite avec un repère court ;
 * on ne propose une dépendance que sur une formulation explicite.
 */
import type { Priority, Status } from '../domain/model';
import type { TemporalHit } from './temporal';

export type SentenceKind = 'project' | 'phase' | 'lot' | 'milestone' | 'activity' | 'none';

export interface SentenceInfo {
  kind: SentenceKind;
  name: string | null;
  groupName: string | null;
  projectName: string | null;
  projectNameConfidence: 'high' | 'medium' | null;
  projectBound: 'start' | 'end' | null;
  owner?: string;
  status?: Status;
  priority?: Priority;
  urls: { url: string; start: number; end: number }[];
  dependencyHints: { relation: 'after' | 'before'; targetText: string }[];
}

export const MILESTONE_KEYWORDS = [
  'jalon', 'milestone', 'go/no-go', 'go-no-go', 'go no go', 'go live', 'go-live', 'validation', 'decision', 'comite',
  'livraison', 'mise en production', 'mep', 'bascule', 'recette finale', 'signature', 'lancement', 'kick-off', 'kick off',
];
export const PHASE_KEYWORDS = ['phase', 'etape', 'chantier'];
const ACTIVITY_KEYWORDS = [
  'test', 'developpement', 'migration', 'preparation', 'formation', 'recette', 'deploiement', 'analyse', 'conception',
  'realisation', 'installation', 'parametrage', 'bilan', 'suivi', 'specification', 'integration', 'mise a jour',
  'documentation', 'pilote', 'audit', 'atelier', 'cadrage', 'etude', 'gel', 'sauvegarde', 'reprise',
];

const VERB = new RegExp(
  "\\s(?:est|sont|sera|seront|aura|auront|a\\s+lieu|ont\\s+lieu|se\\s+d[ée]roule(?:ra|ront)?|se\\s+poursui(?:t|vra|vront)|se\\s+tiendra|" +
  "d[ée]bute(?:ra|nt)?|commence(?:ra|nt)?|d[ée]marre(?:ra|nt)?|comprend|intervien(?:t|dra)|durera|dure|doi(?:t|vent)|devr(?:a|ont)|" +
  "se\\s+termine(?:ra)?|s'ach[èe]ve(?:ra)?|prend\\s+fin|consiste|pr[ée]vue?s?|planifi[ée]e?s?|attendue?s?)(?![\\p{L}])",
  'iu',
);

function strip(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

export function normalizeName(s: string): string {
  return strip(s)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(?:le|la|les|l|un|une|des|du|de)\s+/, '')
    .trim();
}

function capitalize(s: string): string {
  return s ? s[0].toLocaleUpperCase('fr') + s.slice(1) : s;
}

function cleanName(raw: string): string {
  let n = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  n = n.replace(/^(?:(?:les|le|la|une|un|des|du|cette|ces|ce)\s+|l')/i, '');
  n = n.replace(/^(?:jalon|[ée]tape|phase|chantier)\s+(?:de\s+|d'|du\s+|des\s+)?/i, '');
  n = n.replace(/[\s,;:.-]+$/, '').trim();
  return capitalize(n);
}

const OWNER_NAME = "([\\p{Lu}](?:[\\p{Ll}'-]+|\\.)(?:\\s+[\\p{Lu}](?:[\\p{Ll}'-]+|\\.))*)";
const OWNER_RES = [
  new RegExp(`(?:pilot[ée]e?s?|port[ée]e?s?|g[ée]r[ée]e?s?|assur[ée]e?s?|men[ée]e?s?|r[ée]alis[ée]e?s?)\\s+par\\s+${OWNER_NAME}`, 'u'),
  new RegExp(`\\(\\s*resp\\.?\\s*:?\\s*${OWNER_NAME}\\s*\\)`, 'u'),
  new RegExp(`responsable\\s*:\\s*${OWNER_NAME}`, 'iu'),
  /@([\p{L}][\p{L}.-]*)/u,
];

const URL_RE = /https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]]/gi;

/** Positions où commence une formulation de dépendance. */
const DEP_PATTERNS: { re: RegExp; relation: 'after' | 'before' }[] = [
  { re: /(?<![\p{L}])apr[èe]s\s+/giu, relation: 'after' },
  { re: /(?<![\p{L}])une\s+fois\s+/giu, relation: 'after' },
  { re: /(?<![\p{L}])d[ée]pend(?:ent|ra)?\s+(?:de\s+|d'|du\s+|des\s+)?/giu, relation: 'after' },
  { re: /(?<![\p{L}])suite\s+(?:à|a)\s+/giu, relation: 'after' },
  { re: /(?<![\p{L}])avant\s+/giu, relation: 'before' },
];

export function analyzeSentence(s: string, hits: TemporalHit[]): SentenceInfo {
  const info: SentenceInfo = {
    kind: 'none', name: null, groupName: null, projectName: null, projectNameConfidence: null, projectBound: null,
    urls: [], dependencyHints: [],
  };

  // Liens (http/https uniquement) puis texte sans liens, positions conservées.
  let t = s;
  for (const m of s.matchAll(URL_RE)) {
    info.urls.push({ url: m[0], start: m.index!, end: m.index! + m[0].length });
    t = t.slice(0, m.index!) + ' '.repeat(m[0].length) + t.slice(m.index! + m[0].length);
  }

  const hitStarts = hits.map(h => h.start);
  const inHit = (i: number) => hits.some(h => i >= h.start && i < h.end);

  // Délimiteur suivant pour chaque position (calcul linéaire, évite O(n²) sur les longues phrases).
  const nextDelim: number[] = new Array(t.length + 1);
  nextDelim[t.length] = t.length;
  for (let i = t.length - 1; i >= 0; i--) nextDelim[i] = ',;:'.includes(t[i]) ? i : nextDelim[i + 1];
  const sortedHitStarts = [...hitStarts].sort((a, b) => a - b);

  // Dépendances explicites.
  const depStarts: number[] = [];
  const depOrder: number[] = [];
  for (const { re, relation } of DEP_PATTERNS) {
    re.lastIndex = 0;
    for (let m = re.exec(t); m; m = re.exec(t)) {
      if (inHit(m.index)) continue;
      const from = m.index + m[0].length;
      if (hits.some(h => h.start === from || (h.start <= from && h.end > from))) continue; // « avant fin mai » : repère temporel
      const nextHit = sortedHitStarts.find(i => i > from) ?? t.length;
      let target = t.slice(from, Math.min(nextDelim[Math.min(from, t.length)], nextHit));
      target = target.replace(/\s+(?:termin[ée]e?s?|achev[ée]e?s?|r[ée]alis[ée]e?s?|livr[ée]e?s?|valid[ée]e?s?|fini(?:e|es|s)?)\s*$/iu, '').trim();
      if (!target || !/\p{L}/u.test(target)) continue;
      if (/^que(?![\p{L}])|^qu'/iu.test(target)) continue; // « avant que … » n'est pas une dépendance
      info.dependencyHints.push({ relation, targetText: target });
      depStarts.push(m.index);
      depOrder.push(from);
    }
  }
  info.dependencyHints = info.dependencyHints.map((h, i) => ({ h, at: depOrder[i] })).sort((a, b) => a.at - b.at).map(x => x.h);

  // Responsable.
  for (const re of OWNER_RES) {
    const m = re.exec(t);
    if (m) { info.owner = m[1].trim(); break; }
  }

  // Texte « métier » sans parenthèses ni formulations de dépendance (pour statut, priorité, mots-clés).
  const depFree = depStarts.length ? t.slice(0, Math.min(...depStarts)) : t;
  const low = strip(depFree);
  if (/(?<![\p{L}])en cours(?![\p{L}])/u.test(low)) info.status = 'in_progress';
  else if (/(?<![\p{L}])termine(?:e|es|s)?(?![\p{L}])/u.test(low)) info.status = 'done';
  else if (/(?<![\p{L}])bloque(?:e|es|s)?(?![\p{L}])/u.test(low)) info.status = 'blocked';
  else if (/(?<![\p{L}])annule(?:e|es|s)?(?![\p{L}])/u.test(low)) info.status = 'cancelled';
  else if (/(?<![\p{L}])a faire(?![\p{L}])/u.test(low)) info.status = 'todo';
  const lowAll = strip(t);
  if (/(?<![\p{L}])(?:prioritaire|urgent|p1|priorite haute)(?![\p{L}\p{N}])/u.test(lowAll)) info.priority = 'high';
  else if (/(?<![\p{L}])(?:p2|priorite moyenne)(?![\p{L}\p{N}])/u.test(lowAll)) info.priority = 'medium';
  else if (/(?<![\p{L}])(?:p3|priorite basse)(?![\p{L}\p{N}])/u.test(lowAll)) info.priority = 'low';

  // Fin du groupe nominal sujet.
  const cutFrom = (from: number): number => {
    const rest = t.slice(from);
    const verb = VERB.exec(' ' + rest);
    const cands = [t.length];
    if (verb) cands.push(from + Math.max(0, verb.index - 1));
    for (const h of hitStarts) if (h > from) cands.push(h);
    for (const d of depStarts) if (d > from) cands.push(d);
    for (const c of [',', ';', '(']) { const i = t.indexOf(c, from); if (i >= 0) cands.push(i); }
    return Math.min(...cands);
  };

  // Phrase « projet ».
  const proj = /^\s*(?:le|ce)\s+projet\s+(de\s+|d'|du\s+)?/iu.exec(t);
  if (proj) {
    const from = proj[0].length;
    const end = cutFrom(from);
    const raw = t.slice(from, end).trim();
    if (raw) {
      info.projectName = proj[1] ? capitalize(raw) : raw;
      info.projectNameConfidence = proj[1] ? 'medium' : 'high';
    }
    const after = strip(t.slice(end));
    if (/^\s*(?:debute|commence|demarre)/.test(after)) info.projectBound = 'start';
    else if (/^\s*(?:se termine|s'acheve|prend fin)/.test(after)) info.projectBound = 'end';
    const phase = /(?:une|la)\s+(?:phase|[ée]tape)\s+(?:de\s+|d'|du\s+)?/iu.exec(t.slice(end));
    if (phase) {
      const pFrom = end + phase.index + phase[0].length;
      info.kind = 'phase';
      info.name = cleanName(t.slice(pFrom, cutFrom(pFrom)));
      info.groupName = info.name;
      return info;
    }
    info.kind = info.projectBound ? 'project' : 'none';
    return info;
  }

  // « Lot 1 : Migration … », « Phase 2 - Réalisation … » : groupe numéroté + élément nommé par la suite.
  const numbered = /^\s*(?:(?:le|la|une|un)\s+)?(lot|phase|[ée]tape|chantier)\s+(\d{1,2}|[A-Z])(?![\p{L}\p{N}])\s*(?:[:-]\s*)?/iu.exec(t);
  if (numbered) {
    const kw = strip(numbered[1]) === 'lot' ? 'lot' : 'phase';
    info.kind = kw;
    info.groupName = `${capitalize(numbered[1].toLowerCase())} ${numbered[2]}`;
    const from = numbered[0].length;
    const rest = cleanName(t.slice(from, cutFrom(from)));
    info.name = rest || info.groupName;
    return info;
  }

  // Ligne « Nom : … ».
  let subject: string;
  const colon = t.indexOf(':');
  const verbAt = VERB.exec(' ' + t);
  if (colon > 0 && (!verbAt || colon < verbAt.index) && (hitStarts.length === 0 || colon < hitStarts[0]) && !/responsable\s*$/i.test(t.slice(0, colon))) {
    subject = t.slice(0, colon);
  } else {
    subject = t.slice(0, cutFrom(0));
  }
  const name = cleanName(subject);
  const nameKey = strip(name);
  const subjKey = strip(subject);

  const dated = hits.filter(h => !h.relative);
  const shortHit = dated.some(h => ['day', 'week', 'month_part', 'month'].includes(h.precision));
  const hasMilestoneKw = MILESTONE_KEYWORDS.some(k => new RegExp(`(?<![\\p{L}])${k.replace(/[/-]/g, '[/ -]')}(?![\\p{L}])`, 'u').test(subjKey));
  const isPhase = /^\s*(?:la\s+|une\s+)?(?:phase|etape|chantier)(?![\p{L}])/u.test(subjKey);
  const isLot = /^\s*(?:le\s+|un\s+)?lot(?![\p{L}])/u.test(subjKey);
  const hasActivityKw = ACTIVITY_KEYWORDS.some(k => nameKey.includes(k));

  if (!name) return info;
  if (isPhase) {
    info.kind = 'phase';
    info.name = name;
    info.groupName = name;
  } else if (isLot) {
    info.kind = 'lot';
    info.name = cleanName(subject.replace(/^\s*(?:le\s+|un\s+)?lot\s+/iu, ''));
    info.groupName = info.name;
  } else if (hasMilestoneKw && shortHit && dated.every(h => ['day', 'week', 'month_part', 'month'].includes(h.precision))) {
    info.kind = 'milestone';
    info.name = name;
  } else if (hits.length > 0 || hasActivityKw) {
    info.kind = 'activity';
    info.name = name;
  }
  return info;
}
