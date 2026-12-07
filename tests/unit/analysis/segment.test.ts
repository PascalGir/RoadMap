import { segment, normalizeText } from '../../../src/analysis/segment';

it('découpe en phrases avec positions exactes', () => {
  const t = 'Le projet SAGA 25.4 débute le 15.04.2027. Les tests auront lieu en avril ; la MEP en mai.';
  const s = segment(t);
  expect(s.map(x => x.text)).toEqual(['Le projet SAGA 25.4 débute le 15.04.2027', 'Les tests auront lieu en avril', 'la MEP en mai']);
  for (const x of s) expect(t.slice(x.start, x.end)).toBe(x.text);
});

it('lignes de liste', () => {
  const s = segment('Planning :\n- Tests : avril 2027\n• MEP : mai 2027\n1. Bilan');
  expect(s.map(x => [x.text, x.isListItem])).toEqual([['Planning :', false], ['Tests : avril 2027', true], ['MEP : mai 2027', true], ['Bilan', true]]);
});

it('normalise les caractères bureautiques', () => {
  const raw = 'Tests : avril 2027\r\n– MEP : mai 2027 – à confirmer';
  expect(normalizeText(raw)).toHaveLength(raw.length);
  expect(segment(normalizeText(raw)).map(x => x.text)).toEqual(['Tests : avril 2027', 'MEP : mai 2027 - à confirmer']);
});

it('ne coupe pas les URL ni « sem. »', () => {
  expect(segment('Voir https://jira.example.ch/browse/SAGA-1. Tests sem. 14.').map(x => x.text))
    .toEqual(['Voir https://jira.example.ch/browse/SAGA-1', 'Tests sem. 14']);
});

it('texte vide', () => expect(segment('')).toEqual([]));
