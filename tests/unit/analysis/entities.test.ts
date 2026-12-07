import { analyzeSentence, normalizeName } from '../../../src/analysis/entities';
import { findTemporal } from '../../../src/analysis/temporal';

const info = (s: string) => analyzeSentence(s, findTemporal(s, 2027));

it("noms et types — exemples de l'Annexe A", () => {
  expect(info('Le projet SAGA 25.4 comprend une phase de préparation en janvier 2027')).toMatchObject({ kind: 'phase', name: 'Préparation', projectName: 'SAGA 25.4', projectNameConfidence: 'high' });
  expect(info('Le projet de migration débute en janvier 2027')).toMatchObject({ kind: 'project', projectName: 'Migration', projectNameConfidence: 'medium', projectBound: 'start' });
  expect(info('La phase de préparation se déroule durant le mois de janvier')).toMatchObject({ kind: 'phase', name: 'Préparation' });
  expect(info('Les développements PIC sont prévus en février et mars')).toMatchObject({ kind: 'activity', name: 'Développements PIC' });
  expect(info('La migration technique est prévue en février et mars')).toMatchObject({ kind: 'activity', name: 'Migration technique' });
  expect(info('Les tests de non-régression auront lieu en avril')).toMatchObject({ kind: 'activity', name: 'Tests de non-régression' });
  expect(info('Un jalon de validation métier est prévu fin avril')).toMatchObject({ kind: 'milestone', name: 'Validation métier' });
  expect(info('La validation métier est attendue fin avril')).toMatchObject({ kind: 'milestone', name: 'Validation métier' });
  expect(info('La mise en production est planifiée en mai 2027')).toMatchObject({ kind: 'milestone', name: 'Mise en production' });
  expect(info('La mise en production est prévue en mai 2027')).toMatchObject({ kind: 'milestone', name: 'Mise en production' });
  expect(info('Le suivi post-production se poursuivra pendant deux semaines')).toMatchObject({ kind: 'activity', name: 'Suivi post-production' });
});

it('une simple mention ne fait pas un jalon', () => {
  expect(info('On parlera de la MEP au prochain comité').kind).not.toBe('milestone');
  expect(info('La recette finale se déroule au T2 2027').kind).toBe('activity');
});

it('ligne de liste, lot, responsable, statut, priorité', () => {
  expect(info('Tests : avril 2027')).toMatchObject({ kind: 'activity', name: 'Tests' });
  expect(info('Le lot Infrastructure démarre en mars 2027')).toMatchObject({ kind: 'lot', name: 'Infrastructure' });
  expect(info('Migration des données en juin 2027, piloté par Marie Dupont')).toMatchObject({ kind: 'activity', name: 'Migration des données', owner: 'Marie Dupont' });
  expect(info('Formation (resp. J. Martin) en mai 2027, en cours, prioritaire')).toMatchObject({ owner: 'J. Martin', status: 'in_progress', priority: 'high' });
  expect(info('Responsable : Paul Durand. Recette en juin 2027').owner).toBe('Paul Durand');
  expect(info('Bilan en juillet 2027, P3').priority).toBe('low');
});

it('liens et dépendances explicites', () => {
  const s = info('Les tests auront lieu après la migration technique, voir https://jira.example.ch/browse/SAGA-12');
  expect(s.urls.map(u => u.url)).toEqual(['https://jira.example.ch/browse/SAGA-12']);
  expect(s.dependencyHints).toEqual([{ relation: 'after', targetText: 'la migration technique' }]);
  expect(info('Bascule une fois la recette terminée, mi-juin').dependencyHints).toEqual([{ relation: 'after', targetText: 'la recette' }]);
  expect(info('La formation dépend de la livraison du lot 2, en mai 2027').dependencyHints).toEqual([{ relation: 'after', targetText: 'la livraison du lot 2' }]);
  expect(info('Le gel des changements commence avant la bascule, en juin 2027').dependencyHints).toEqual([{ relation: 'before', targetText: 'la bascule' }]);
});

it('ignore les URL non http', () => {
  expect(info('Voir javascript:alert(1) et data:text/html,x en mai 2027').urls).toEqual([]);
});

it('phrase sans contenu de planning', () => expect(info('Bonjour à tous').kind).toBe('none'));

it('normalizeName', () => expect(normalizeName('  La Mise-en-production ! ')).toBe('mise en production'));
