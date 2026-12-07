# RoadMap Studio — Plan 2 : Analyse du texte et grille de validation — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On colle un texte de projet, un moteur local en extrait phases, activités, jalons, dates, responsables, liens et dépendances explicites ; une grille permet de tout corriger ; « Générer les RoadMaps » crée le projet (ou complète un projet existant) et ouvre le Gantt.

**Architecture:** Module pur `src/analysis` (sans React) derrière l'interface `Analyzer` du spec §7.1 : découpage en phrases avec positions → expressions temporelles → entités → assemblage (année déduite, durées relatives, contradictions, nom du projet). Un brouillon éditable (`AnalysisDraft`) alimente la grille ; `applyAnalysis` (fonction pure) le transforme en données de projet. Écrans : `NewProject` (saisie + validation) et `#/projet/:id/analyser` (réanalyse d'un projet existant).

**Tech Stack:** celle du Plan 1 (React, TypeScript, zustand, zod, vitest, Playwright). Aucune dépendance nouvelle.

**Spec:** `docs/superpowers/specs/2026-12-06-roadmap-studio-design.md` — §7 (analyse), §9.2–9.4 (écrans, réanalyse), Annexe A (résultats attendus = tests d'acceptation).

## Global Constraints

- Contraintes globales du Plan 1 inchangées (statique, français, dates civiles UTC, jours ouvrés VD, liens http/https uniquement).
- **Ne jamais inventer une date** : toute date extraite porte un `sourceRef` vers le texte ; une année reprise du contexte a `origin: 'inferred'` + alerte `inferred_year` ; sans année disponible, la date reste vide + alerte.
- Dépendances : uniquement sur formulation explicite (« après », « une fois … terminé », « dépend de », « suite à », « avant ») et cibles identifiées sans ambiguïté.
- Jalon : mot-clé explicite **et** repère ponctuel ou période ≤ 1 mois.
- « prévu », « planifié », « aura lieu » sont neutres (`firm`) ; incertitude : envisagé, environ, vers, estimé, probablement, si possible, à confirmer, TBD, et toute borne floue début/mi/fin.
- `S1`/`S2` = semestre ; `S` + nombre ≥ 3 = semaine ISO. Une date jour.mois sans année n'est reconnue qu'après « le », « au », « du », « dès » ou un jour de la semaine (« SAGA 25.4 » n'est pas une date).
- Le texte d'origine est conservé (`Project.sources`), un `SourceText` par analyse.
- Les jalons extraits sont « majeurs » par défaut (Annexe A).

## Review Focus

1. **Texte vide, très long (≥ 50 000 caractères) ou sans aucune date** → aucune exception, grille vide ou éléments non planifiés, analyse < 1 s. (Test : Task 4, `textes limites`.)
2. **Texte collé depuis Word/Outlook** (puces « • », tirets « – », espaces insécables, retours Windows `\r\n`) → mêmes résultats qu'un texte propre. (Test : Task 1, `normalise les caractères bureautiques`.)
3. **Deux phrases décrivent le même élément avec des dates différentes** → une seule ligne, première valeur retenue, alerte `contradiction` qui cite les deux. (Test : Task 4, `contradiction`.)
4. **Réanalyse d'un projet existant avec des noms déjà présents** → aucun écrasement silencieux : « doublon possible » + choix ajouter/fusionner ; la fusion ne remplit que les champs vides. (Test : Task 5, `fusion ne remplace que les champs vides`.)
5. **URL piégée dans le texte** (`javascript:`, `data:`) → jamais transformée en lien. (Test : Task 3, `ignore les URL non http`.)

---

## File Structure

```
src/analysis/
  types.ts            Analyzer, AnalysisResult, Extracted, Issue, AnalysisDraft, DraftRow
  segment.ts          normalisation + découpage en phrases / lignes avec positions
  temporal.ts         expressions temporelles françaises → TemporalHit[]
  entities.ts         classement d'une phrase (jalon / phase / lot / activité / projet), nom, responsable, statut, priorité, liens, indices de dépendance
  localAnalyzer.ts    LocalRuleAnalyzer : assemblage, année déduite, durées relatives, contradictions
  draft.ts            AnalysisResult → AnalysisDraft (lignes de grille), opérations de grille, doublons
  apply.ts            applyAnalysis(projet, brouillon, texte) → Project
src/domain/model.ts   + champs facultatifs notes?: string, durationHint?: number (Activity, Milestone)
src/domain/schema.ts  + ces champs
src/ui/validation/
  ValidationView.tsx  texte source surligné + grille + résumé + actions
  ValidationGrid.tsx  tableau éditable
src/ui/newproject/NewProject.tsx     + zone de texte, « Analyser mon projet », étape de validation
src/ui/analyze/AnalyzeIntoProject.tsx  route #/projet/:id/analyser
src/ui/editor/Toolbar.tsx, Editor.tsx  bouton « Analyser un texte… » ; durée du bac = durationHint
tests/unit/analysis/*.test.ts, tests/unit/ui/ValidationView.test.tsx, tests/e2e/analysis.spec.ts
```

---

### Task 1: Types et découpage du texte

**Files:** Create `src/analysis/types.ts`, `src/analysis/segment.ts` · Test `tests/unit/analysis/segment.test.ts`

**Interfaces — Produces:**
- `types.ts` : `Analyzer`, `AnalysisResult`, `Extracted<T>`, `Issue` exactement comme le spec §7.1 (avec `Issue.kind` élargi à `'possible_duplicate'`), plus :
  - `interface DraftRow { key: string; kind: 'activity'|'milestone'|'phase'|'lot'; name: string; start: DateValue|null; end: DateValue|null; date: DateValue|null; phaseKey: string|null; lotKey: string|null; owner?: string; status?: Status; priority?: Priority; links: Link[]; major: boolean; notes: string[]; durationHint?: number; issues: Issue[]; sourceRef: SourceRef; confidence: 'high'|'medium'|'low'; duplicateOf?: ID; mergeMode: 'add'|'merge' }`
  - `interface DraftDependency { key: string; fromKey: string; toKey: string; type: 'FS'; sourceRef: SourceRef }`
  - `interface AnalysisDraft { projectName: string; projectNameConfidence: 'high'|'medium'|'low'|null; projectStart: DateValue|null; projectEnd: DateValue|null; rows: DraftRow[]; dependencies: DraftDependency[]; issues: Issue[] }`
  - `PENDING_SOURCE = 'pending'` (sourceId provisoire, remplacé par `applyAnalysis`).
- `segment.ts` : `normalizeText(t: string): string` (même longueur que l'entrée : remplacements caractère pour caractère, pour préserver les positions — ` `→espace, `’`→`'`, `–`/`—`→`-`, `•`/`▪`/`◦`→`-`, `\r`→`\n`) ; `interface Segment { text: string; start: number; end: number; isListItem: boolean }` ; `segment(t: string): Segment[]` (coupe sur `.`, `!`, `?`, `;` suivis d'un espace ou d'une fin de ligne et sur chaque retour à la ligne ; ne coupe pas dans `25.4`, `15.04.2027`, `sem. 14`, `resp.`, les URL ; retire les puces `- `/`* `/`1. ` en tête et met `isListItem`).

- [ ] **Step 1: Write the failing test**

```ts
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
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/analysis/segment.test.ts` → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(analysis): types et découpage du texte"`

---

### Task 2: Expressions temporelles

**Files:** Create `src/analysis/temporal.ts` · Test `tests/unit/analysis/temporal.test.ts`

**Interfaces — Produces:**
- `interface TemporalHit { start: number; end: number; text: string; from: ISODate|null; to: ISODate|null; precision: DateValue['precision']; yearExplicit: boolean; year: number|null; relative?: { workingDays: number; label: string }; floating: boolean /* début/mi/fin */ }`
- `findTemporal(s: string, defaultYear: number|null): TemporalHit[]` — positions relatives à `s` ; si l'année manque, `from/to` utilisent `defaultYear` (et `yearExplicit: false`) ; si `defaultYear` est null aussi, `from/to` = null.
- `uncertaintyIn(s: string): boolean` (marqueurs d'incertitude du spec, insensible à la casse et aux accents).

- [ ] **Step 1: Write the failing test** — table de cas, `defaultYear = 2027` sauf mention :

```ts
const cases: [string, Partial<TemporalHit>][] = [
  ['le 15.04.2027', { from: '2027-04-15', to: '2027-04-15', precision: 'day', yearExplicit: true }],
  ['15/04/2027', { from: '2027-04-15', precision: 'day' }],
  ['2027-04-15', { from: '2027-04-15', precision: 'day' }],
  ['15 avril 2027', { from: '2027-04-15', precision: 'day', yearExplicit: true }],
  ['le 15 avril', { from: '2027-04-15', precision: 'day', yearExplicit: false }],
  ['du 3 au 14 mai 2027', { from: '2027-05-03', to: '2027-05-14', precision: 'day' }],
  ['en avril 2027', { from: '2027-04-01', to: '2027-04-30', precision: 'month', yearExplicit: true }],
  ['en février et mars', { from: '2027-02-01', to: '2027-03-31', precision: 'month', yearExplicit: false }],
  ['de février à mars', { from: '2027-02-01', to: '2027-03-31', precision: 'month' }],
  ['entre février et avril', { from: '2027-02-01', to: '2027-04-30', precision: 'month' }],
  ['durant le mois de janvier', { from: '2027-01-01', to: '2027-01-31', precision: 'month' }],
  ['courant mai', { from: '2027-05-01', to: '2027-05-31', precision: 'month' }],
  ['fin avril', { from: '2027-04-21', to: '2027-04-30', precision: 'month_part', floating: true }],
  ['début mai', { from: '2027-05-01', to: '2027-05-10', precision: 'month_part' }],
  ['mi-juin', { from: '2027-06-11', to: '2027-06-20', precision: 'month_part' }],
  ['T2 2027', { from: '2027-04-01', to: '2027-06-30', precision: 'quarter' }],
  ['Q2 2027', { from: '2027-04-01', to: '2027-06-30', precision: 'quarter' }],
  ['2e trimestre 2027', { from: '2027-04-01', to: '2027-06-30', precision: 'quarter' }],
  ['S1 2027', { from: '2027-01-01', to: '2027-06-30', precision: 'semester' }],
  ['premier semestre 2027', { from: '2027-01-01', to: '2027-06-30', precision: 'semester' }],
  ['en 2027', { from: '2027-01-01', to: '2027-12-31', precision: 'year' }],
  ['semaine 14', { from: '2027-04-05', to: '2027-04-11', precision: 'week' }],
  ['S14', { from: '2027-04-05', to: '2027-04-11', precision: 'week' }],
  ['KW14', { from: '2027-04-05', precision: 'week' }],
  ['sem. 14', { from: '2027-04-05', precision: 'week' }],
  ['pendant deux semaines', { from: null, relative: { workingDays: 10, label: '2 semaines' } }],
  ['pendant 5 jours', { relative: { workingDays: 5, label: '5 jours' } }],
  ['sur 3 mois', { relative: { workingDays: 65, label: '3 mois' } }],
];
it.each(cases)('%s', (txt, exp) => expect(findTemporal(txt, 2027)[0]).toMatchObject(exp));
it("« SAGA 25.4 » n'est pas une date", () => expect(findTemporal('Le projet SAGA 25.4', 2027)).toEqual([]));
it('sans année disponible : dates vides', () => expect(findTemporal('en avril', null)[0]).toMatchObject({ from: null, to: null, precision: 'month', yearExplicit: false }));
it('incertitude', () => {
  expect(uncertaintyIn('date à confirmer')).toBe(true);
  expect(uncertaintyIn('Livraison TBD')).toBe(true);
  expect(uncertaintyIn('est prévue en mai')).toBe(false);
  expect(uncertaintyIn('est planifiée')).toBe(false);
});
it('positions', () => {
  const s = 'Les tests auront lieu en avril 2027.';
  const h = findTemporal(s, null)[0];
  expect(s.slice(h.start, h.end)).toBe('en avril 2027');
});
```

> « un mois » de travail = 21,67 j. ouvrés arrondis : `months * 65 / 3` arrondi → 3 mois = 65 ; 1 mois = 22. « semaine » = 5 jours ouvrés ; « jour(s) » = jours ouvrés.

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement** (expressions régulières par famille, de la plus spécifique à la plus générale ; une position déjà couverte n'est pas réanalysée ; mois : `janv(ier)?|févr(ier)?|…|déc(embre)?` avec et sans accents ; nombres en lettres un…douze). — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(analysis): expressions temporelles françaises"`

---

### Task 3: Entités d'une phrase

**Files:** Create `src/analysis/entities.ts` · Test `tests/unit/analysis/entities.test.ts`

**Interfaces — Produces:**
- `type SentenceKind = 'project' | 'phase' | 'lot' | 'milestone' | 'activity' | 'none'`
- `interface SentenceInfo { kind: SentenceKind; name: string | null; groupName: string | null /* phase/lot nommé dans la phrase */; projectName: string | null; projectNameConfidence: 'high'|'medium'|null; projectBound: 'start'|'end'|null; owner?: string; status?: Status; priority?: Priority; urls: { url: string; start: number; end: number }[]; dependencyHints: { relation: 'after'|'before'; targetText: string }[] }`
- `analyzeSentence(s: string, hits: TemporalHit[]): SentenceInfo`
- `normalizeName(s: string): string` (minuscules, sans accents ni ponctuation ni déterminant initial ; sert aux comparaisons)
- `MILESTONE_KEYWORDS`, `PHASE_KEYWORDS` exportés (liste du spec §7.2).

Règles : nom = groupe nominal sujet (texte avant le premier verbe repère : `est|sont|sera|seront|aura|auront|a lieu|ont lieu|se déroule(ra)?|se poursuivra|débute(ra)?|commence(ra)?|démarre(ra)?|comprend|interviendra|est prévu(e)s?|…`), sans déterminant initial (`le|la|les|l'|un|une|des|du`), sans préfixe `jalon de|jalon d'|phase de|phase d'|étape de|étape d'`, première lettre en majuscule ; ligne de liste `Nom : …` → texte avant `:`. Phrase « Le projet X débute/commence/démarre … » → `kind: 'project'`, `projectBound: 'start'` ; « … se termine/s'achève … » → `'end'`. Phrase « Le projet X comprend une phase de Y … » → `kind: 'phase'`, `name: 'Y'`, `projectName: 'X'`. Jalon = mot-clé jalon **et** au moins un `TemporalHit` non relatif de précision `day|week|month_part|month` (≤ 1 mois). Une phrase sans repère temporel et sans mot-clé d'activité → `'none'`.

- [ ] **Step 1: Write the failing tests**

```ts
const info = (s: string) => analyzeSentence(s, findTemporal(s, 2027));
it('noms et types — exemples de l’Annexe A', () => {
  expect(info('Le projet SAGA 25.4 comprend une phase de préparation en janvier 2027')).toMatchObject({ kind: 'phase', name: 'Préparation', projectName: 'SAGA 25.4', projectNameConfidence: 'high' });
  expect(info('Le projet de migration débute en janvier 2027')).toMatchObject({ kind: 'project', projectName: 'Migration', projectNameConfidence: 'medium', projectBound: 'start' });
  expect(info('La phase de préparation se déroule durant le mois de janvier')).toMatchObject({ kind: 'phase', name: 'Préparation' });
  expect(info('Les développements PIC sont prévus en février et mars')).toMatchObject({ kind: 'activity', name: 'Développements PIC' });
  expect(info('La migration technique est prévue en février et mars')).toMatchObject({ kind: 'activity', name: 'Migration technique' });
  expect(info('Les tests de non-régression auront lieu en avril')).toMatchObject({ kind: 'activity', name: 'Tests de non-régression' });
  expect(info('Un jalon de validation métier est prévu fin avril')).toMatchObject({ kind: 'milestone', name: 'Validation métier' });
  expect(info('La validation métier est attendue fin avril')).toMatchObject({ kind: 'milestone', name: 'Validation métier' });
  expect(info('La mise en production est planifiée en mai 2027')).toMatchObject({ kind: 'milestone', name: 'Mise en production' });
  expect(info('Le suivi post-production se poursuivra pendant deux semaines')).toMatchObject({ kind: 'activity', name: 'Suivi post-production' });
});
it('une simple mention ne fait pas un jalon', () => {
  expect(info('On parlera de la MEP au prochain comité').kind).not.toBe('milestone');
  expect(info('La recette finale se déroule au T2 2027').kind).toBe('activity'); // période > 1 mois
});
it('ligne de liste, lot, responsable, statut, priorité', () => {
  expect(info('Tests : avril 2027')).toMatchObject({ kind: 'activity', name: 'Tests' });
  expect(info('Le lot Infrastructure démarre en mars 2027')).toMatchObject({ kind: 'lot', name: 'Infrastructure' });
  expect(info('Migration des données en juin 2027, piloté par Marie Dupont')).toMatchObject({ owner: 'Marie Dupont' });
  expect(info('Formation (resp. J. Martin) en mai 2027, en cours, prioritaire')).toMatchObject({ owner: 'J. Martin', status: 'in_progress', priority: 'high' });
});
it('liens et dépendances explicites', () => {
  const s = info('Les tests auront lieu après la migration technique, voir https://jira.example.ch/browse/SAGA-12');
  expect(s.urls.map(u => u.url)).toEqual(['https://jira.example.ch/browse/SAGA-12']);
  expect(s.dependencyHints).toEqual([{ relation: 'after', targetText: 'la migration technique' }]);
  expect(info('Bascule une fois la recette terminée, mi-juin').dependencyHints).toEqual([{ relation: 'after', targetText: 'la recette' }]);
});
it('ignore les URL non http', () => {
  expect(info('Voir javascript:alert(1) et data:text/html,x en mai 2027').urls).toEqual([]);
});
it('normalizeName', () => expect(normalizeName("  La Mise-en-production ! ")).toBe('mise en production'));
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(analysis): entités d'une phrase"`

---

### Task 4: Moteur d'analyse local (assemblage)

**Files:** Create `src/analysis/localAnalyzer.ts` · Test `tests/unit/analysis/localAnalyzer.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces: `localRuleAnalyzer: Analyzer` (`id: 'local-rules'`) ; `analyzeToDraft(text: string, ctx: { projectStart?: ISODate; projectEnd?: ISODate; today: ISODate }): AnalysisDraft` (raccourci utilisé par l'UI = `toDraft(await analyze())`, voir Task 5 — ici on teste `analyze`).

Règles d'assemblage :
- Année de contexte = dernière année explicite rencontrée dans le texte, sinon année de `ctx.projectStart`, sinon aucune. Repère sans année → `origin: 'inferred'` + issue `inferred_year` ; sans année disponible → dates nulles + issue `missing_date`.
- `DateValue` : `date = from`, `rangeEnd = to` si `precision ≠ 'day'`, `certainty = 'estimated'` si `floating` ou `uncertaintyIn(phrase)`, sinon `'firm'` ; `origin = 'text'` (ou `'inferred'`) ; `sourceRef` = position du repère dans le texte complet.
- Activité : `start` = DateValue du premier repère, `end` = DateValue du dernier repère de la phrase (même objet si un seul) ; phrase « phase » → un `Group` phase **et** une activité du même nom rattachée à ce groupe ; « lot » → `Group` lot seulement (+ activité si un repère temporel est présent). Les éléments suivants ne sont pas rattachés automatiquement à la phase (aucune déduction).
- Jalon : `date` = DateValue du repère ; `major: true` ; précision ≠ `day` → issue `imprecise_date`.
- Durée relative : `notes` = `Durée : <label> (<n> j. ouvrés)`, `durationHint = n` ; dates calculées seulement si un indice « après X » désigne un élément dont la date de fin est précise au jour (`addWorkingDays` depuis le jour ouvré suivant) avec `origin: 'inferred'`, `certainty: 'estimated'` ; sinon dates nulles + issue `missing_date` (« ancrage imprécis » ou « sans date »).
- Projet : premier `projectName` trouvé ; `projectBound` → `projectStart`/`projectEnd` (DateValue du repère).
- Contradiction : même `normalizeName` et même type vus deux fois avec des dates différentes → un seul élément (le premier), `notes` contient l'autre valeur, issue `contradiction` ; aussi : fin avant début, date hors des bornes `ctx.projectStart/End`.
- Dépendances : `dependencyHints` résolus contre les éléments déjà vus ou suivants dont `normalizeName` contient (ou est contenu par) `normalizeName(targetText)` ; exactement une correspondance → dépendance FS (`after` : cible → élément ; `before` : élément → cible) ; zéro ou plusieurs → issue `unresolved_reference`.
- Liens : URL rattachées à l'élément de la phrase, sinon au projet (ignorées en phase 1 si aucune ligne — issue `ambiguous` « lien sans élément »).
- Toute valeur produite porte un `sourceRef` (`sourceId: PENDING_SOURCE`).

- [ ] **Step 1: Write the failing tests** — Annexe A.1 et A.2 **exactes** (projection : `kind`, `name`, `start.date`, `end.rangeEnd ?? end.date`, `precision`, `certainty`, `origin`, codes d'issues), plus :

```ts
const A1 = 'Le projet de migration débute en janvier 2027. La phase de préparation se déroule durant le mois de janvier. La migration technique est prévue en février et mars. Les tests de non-régression auront lieu en avril. Un jalon de validation métier est prévu fin avril. La mise en production est planifiée en mai 2027. Le suivi post-production se poursuivra pendant deux semaines.';
// attendu (cf. Annexe A.1) :
// projectName 'Migration' (medium) ; projectStart 2027-01-01 month firm
// group phase 'Préparation' ; activity 'Préparation' 2027-01-01→2027-01-31 month firm inferred [inferred_year]
// activity 'Migration technique' 2027-02-01→2027-03-31 month firm inferred [inferred_year]
// activity 'Tests de non-régression' 2027-04-01→2027-04-30 month firm inferred [inferred_year]
// milestone 'Validation métier' 2027-04-21→2027-04-30 month_part estimated inferred major [inferred_year]
// milestone 'Mise en production' 2027-05-01→2027-05-31 month firm text major [imprecise_date]
// activity 'Suivi post-production' start/end null, durationHint 10, notes ['Durée : 2 semaines (10 j. ouvrés)'] [missing_date]
// dependencies []
const A2 = 'Le projet SAGA 25.4 comprend une phase de préparation en janvier 2027. Les développements PIC sont prévus en février et mars. Les tests de non-régression auront lieu en avril. La validation métier est attendue fin avril. La mise en production est prévue en mai 2027.';
// attendu (cf. Annexe A.2) — 'Préparation' origin text (année explicite), pas d'inferred_year ; aucune date au 25.04.
it('contradiction', async () => {
  const r = await localRuleAnalyzer.analyze('Les tests auront lieu en avril 2027. Les tests auront lieu en mai 2027.', { today: '2026-12-07' });
  expect(r.items).toHaveLength(1);
  expect(r.issues.map(i => i.kind)).toContain('contradiction');
  expect(r.items[0].notes?.join(' ')).toContain('mai 2027');
});
it('dépendance explicite résolue, ambiguë signalée', async () => {
  const r = await localRuleAnalyzer.analyze('La migration technique est prévue le 01.03.2027. Les tests auront lieu après la migration technique, en avril 2027.', { today: '2026-12-07' });
  expect(r.dependencies).toHaveLength(1);
  const r2 = await localRuleAnalyzer.analyze('Les tests auront lieu après le chantier, en avril 2027.', { today: '2026-12-07' });
  expect(r2.issues.map(i => i.kind)).toContain('unresolved_reference');
});
it('durée relative ancrée sur une date précise', async () => {
  const r = await localRuleAnalyzer.analyze('La mise en production est prévue le 03.05.2027. Le suivi aura lieu après la mise en production pendant deux semaines.', { today: '2026-12-07' });
  const suivi = r.items.find(i => i.value.name === 'Suivi')!.value as Activity;
  expect([suivi.start?.date, suivi.end?.date, suivi.start?.origin, suivi.start?.certainty]).toEqual(['2027-05-04', '2027-05-18', 'inferred', 'estimated']);
});
it('sans aucune année : rien n’est inventé', async () => {
  const r = await localRuleAnalyzer.analyze('Les tests auront lieu en avril.', { today: '2026-12-07' });
  expect((r.items[0].value as Activity).start).toBeNull();
  expect(r.issues.map(i => i.kind)).toContain('missing_date');
});
it('textes limites', async () => {
  for (const t of ['', '   ', 'Bonjour à tous.', 'x'.repeat(50_000), 'Tests en avril 2027. '.repeat(2_000)]) {
    const t0 = performance.now();
    await expect(localRuleAnalyzer.analyze(t, { today: '2026-12-07' })).resolves.toBeDefined();
    expect(performance.now() - t0).toBeLessThan(1000);
  }
});
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(analysis): moteur d'analyse local"`

---

### Task 5: Brouillon de grille, doublons et application au projet

**Files:** Create `src/analysis/draft.ts`, `src/analysis/apply.ts` · Modify `src/domain/model.ts`, `src/domain/schema.ts` · Test `tests/unit/analysis/draft.test.ts`, `tests/unit/analysis/apply.test.ts`

**Interfaces — Produces:**
- `model.ts` : `notes?: string` et `durationHint?: number` sur `Activity` et `Milestone` (schéma : facultatifs ; `durationHint` entier 1–10 000 ; pas de changement de `schemaVersion`, champs additifs).
- `toDraft(r: AnalysisResult, existing?: Project): AnalysisDraft` — une `DraftRow` par groupe puis par élément ; `phaseKey/lotKey` = clé de la ligne de groupe ; `duplicateOf` = id de l'élément existant de même type et même `normalizeName` (issue `possible_duplicate`), `mergeMode: 'add'` par défaut.
- Opérations pures sur le brouillon (chacune renvoie un nouveau brouillon) : `updateRow(d, key, patch)`, `setRowKind(d, key, kind)` (activité ↔ jalon : jalon = fin de l'activité ; activité = jour du jalon), `removeRow(d, key)` (retire aussi ses dépendances ; une ligne de groupe supprimée détache ses éléments), `addRow(d, kind)`, `mergeRows(d, keepKey, otherKey)` (champs vides de `keep` complétés par `other`, notes et liens concaténés, `other` retiré, dépendances redirigées), `acceptInferredDates(d)` (retire les issues `inferred_year`, garde `origin: 'inferred'`), `draftSummary(d): { elements: number; inferred: number; contradictions: number; missing: number; duplicates: number }`.
- `applyAnalysis(p: Project, d: AnalysisDraft, sourceText: string, analyzerId: string, now: string): Project` — fonction pure : ajoute un `SourceText` (nouvel id) et remplace `PENDING_SOURCE` partout ; crée les groupes (réutilise un groupe existant de même axe et même `normalizeName`) ; crée les éléments (`order` à la suite) ou fusionne (`mergeMode: 'merge'` → ne remplit que les champs vides de l'élément existant, ajoute liens/notes) ; crée les dépendances (ignore celles qui créeraient une boucle) ; applique nom/début/fin du projet **uniquement** si le projet n'en a pas ; `updatedAt = now`. Le résultat passe `checkIntegrity` sans erreur.

- [ ] **Step 1: Write the failing tests**

```ts
it('brouillon de l’exemple A.1 : 8 lignes, résumé', async () => {
  const d = toDraft(await localRuleAnalyzer.analyze(A1, { today: '2026-12-07' }));
  expect(d.rows.map(r => [r.kind, r.name])).toEqual([
    ['phase', 'Préparation'], ['activity', 'Préparation'], ['activity', 'Migration technique'], ['activity', 'Tests de non-régression'],
    ['milestone', 'Validation métier'], ['milestone', 'Mise en production'], ['activity', 'Suivi post-production'],
  ]);
  expect(d.rows[1].phaseKey).toBe(d.rows[0].key);
  expect(draftSummary(d)).toEqual({ elements: 7, inferred: 4, contradictions: 0, missing: 1, duplicates: 0 });
  expect(draftSummary(acceptInferredDates(d)).inferred).toBe(0);
});
it('setRowKind et mergeRows', () => { /* activité 01.04–30.04 → jalon date 30.04 (rangeEnd) ; fusion : owner vide complété, liens concaténés, ligne retirée */ });
it('génère un projet neuf conforme', async () => {
  const p = applyAnalysis(newProject('Migration'), toDraft(await localRuleAnalyzer.analyze(A1, { today: '2026-12-07' })), A1, 'local-rules', '2026-12-07T09:00:00Z');
  expect(checkIntegrity(p)).toEqual([]);
  expect(p.sources).toHaveLength(1);
  expect(p.groups.map(g => g.name)).toEqual(['Préparation']);
  expect(p.items).toHaveLength(7);
  expect(p.startDate).toBe('2027-01-01');
  expect(JSON.stringify(p)).not.toContain('pending');
  const suivi = p.items.find(i => i.name === 'Suivi post-production')!;
  expect(suivi).toMatchObject({ durationHint: 10, notes: 'Durée : 2 semaines (10 j. ouvrés)' });
});
it('fusion ne remplace que les champs vides', async () => {
  const p = newProject('P');
  p.items.push(newActivity({ name: 'Tests de non-régression', owner: 'Alice', start: firmDay('2027-04-05'), end: firmDay('2027-04-09') }));
  const d = toDraft(await localRuleAnalyzer.analyze('Les tests de non-régression auront lieu en avril 2027, piloté par Bob. Voir https://jira.example.ch/x', { today: '2026-12-07' }), p);
  expect(d.rows[0].duplicateOf).toBe(p.items[0].id);
  const merged = applyAnalysis(p, updateRow(d, d.rows[0].key, { mergeMode: 'merge' }), 't', 'local-rules', 'now');
  expect(merged.items).toHaveLength(1);
  expect(merged.items[0]).toMatchObject({ owner: 'Alice', start: { date: '2027-04-05' } });
  expect(merged.items[0].links.map(l => l.url)).toEqual(['https://jira.example.ch/x']);
  const added = applyAnalysis(p, d, 't', 'local-rules', 'now');
  expect(added.items).toHaveLength(2);
});
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(analysis): brouillon de validation et application au projet"`

---

### Task 6: Écran de validation

**Files:** Create `src/ui/validation/ValidationView.tsx`, `src/ui/validation/ValidationGrid.tsx` · Test `tests/unit/ui/ValidationView.test.tsx`

**Interfaces — Produces:** `<ValidationView text={string} draft={AnalysisDraft} onChange={(d) => void} onGenerate={() => void} generateLabel={string} existing?={Project} />`

Contenu (spec §7.4, §9.3) : à gauche le texte source (lecture seule, police à chasse fixe facultative) ; survoler ou sélectionner une ligne surligne son extrait (`<mark>` sur `sourceRef.start..end`) et le fait défiler en vue ; à droite la grille ; en tête le résumé « N éléments · X dates déduites · Y contradictions · Z sans date · W doublons possibles » et le bouton « Accepter toutes les dates déduites ». Colonnes : case de sélection, Type (select : Phase, Lot, Activité, Jalon), Nom, Début, Fin (activités) / Date (jalons), Précision, Certitude (select ferme/estimée), Phase (select : lignes phase du brouillon + phases du projet existant), Lot, Responsable, Statut, Liens (nombre, info-bulle), Extrait, Alertes (icône + texte), Action (Supprimer) ; pour une ligne `duplicateOf` : select « Ajouter quand même / Fusionner avec l'existant ». Cellules éditées → `updateRow` (dates saisies `jj.mm.aaaa` → `precision: 'day'`, `origin: 'user'`, invalide → cellule en erreur, pas de changement). Boutons : « + Ligne », « Fusionner la sélection » (exactement 2 lignes de même type), bouton principal = `generateLabel`, toujours actif (les alertes ne bloquent pas). Grille vide → message « Aucun élément reconnu. Ajoutez des lignes ou modifiez le texte. ».

- [ ] **Step 1: Write the failing tests**

```tsx
it('affiche le résumé et surligne l’extrait au survol', async () => { /* draft A.1 → texte « 7 éléments · 4 dates déduites · 0 contradiction · 1 sans date » ; hover ligne « Mise en production » → <mark> contient « La mise en production est planifiée en mai 2027 » ou au moins « en mai 2027 » */ });
it('modifier une date dans la grille', async () => { /* Début de « Migration technique » ← 08.02.2027 → onChange reçoit start { date '2027-02-08', precision 'day', origin 'user' } ; « 31.02.2027 » → cellule aria-invalid, onChange non appelé */ });
it('changer le type, supprimer, fusionner', async () => { /* Type Activité→Jalon ; Supprimer ; sélectionner 2 activités → Fusionner la sélection */ });
it('accepter les dates déduites', async () => { /* clic → résumé « 0 date déduite » */ });
it('doublon : choisir Fusionner', async () => { /* existing project avec « Tests de non-régression » → select visible, choisir Fusionner → mergeMode 'merge' */ });
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(ui): grille de validation de l'analyse"`

---

### Task 7: Parcours « Nouveau projet » et réanalyse d'un projet existant

**Files:** Modify `src/ui/newproject/NewProject.tsx`, `src/App.tsx`, `src/ui/editor/Toolbar.tsx`, `src/ui/editor/Editor.tsx` · Create `src/ui/analyze/AnalyzeIntoProject.tsx` · Test `tests/unit/ui/NewProjectAnalysis.test.tsx`, `tests/e2e/analysis.spec.ts`

Contenu :
- **Nouveau projet** (spec §9.2) : nom, début, fin (facultatifs), grande zone « Texte du projet » (coller un compte rendu, un planning…), boutons « Analyser mon projet » (désactivé si texte vide) et « Créer un projet vide ». Après analyse : `ValidationView` sous le formulaire avec `generateLabel = 'Générer les RoadMaps'` et lien « ← Modifier le texte ». Le nom du projet est prérempli depuis l'analyse si le champ est vide (sinon le champ saisi l'emporte) ; idem début/fin. « Générer les RoadMaps » → `applyAnalysis(newProject(nom, bornes), draft, texte, 'local-rules', now)` → `repo.saveProject` → éditeur.
- **Réanalyse** (spec §9.4) : bouton « Analyser un texte… » dans la barre d'outils de l'éditeur → enregistre (flush) puis `#/projet/:id/analyser` ; page : nom du projet, zone de texte, « Analyser », `ValidationView` avec `existing = projet` et `generateLabel = 'Ajouter au projet'` → `applyAnalysis` sur la version **relue** du dépôt → `repo.saveProject(p2, p.updatedAt)` (conflit → message « modifié dans un autre onglet », rien n'est perdu : le texte et la grille restent affichés) → retour à l'éditeur.
- **Bac « Non planifié »** : glisser un élément qui a `durationHint` utilise cette durée (au lieu de 5 / 20).
- **Panneau** : `notes` affichées (lecture seule) dans la section Dates ; `durationHint` affiché « Durée indiquée dans le texte : N j. ouvrés ».

- [ ] **Step 1: Write the failing tests**

```tsx
it('nouveau projet : analyser, valider, générer', async () => { /* saisir A.2 → Analyser → nom prérempli « SAGA 25.4 » → Générer → repo contient le projet avec 6 éléments + 1 phase, sources.length 1 */ });
it('texte vide : Analyser désactivé', () => {});
```
```ts
// tests/e2e/analysis.spec.ts
test('du texte au Gantt', async ({ page }) => {
  // #/nouveau → coller A.1 → Analyser → la grille montre « Suivi post-production » avec « sans date »
  // → Générer → Gantt : barres « Migration technique », « Tests de non-régression », jalons « Validation métier », « Mise en production »
  // → bac « Non planifié » contient « Suivi post-production » → glisser sur le calendrier → Durée (j. ouvrés) = 10
  // → « Analyser un texte… » → coller « Les tests de non-régression auront lieu en avril 2027, piloté par Bob. » → ligne « doublon possible »
  // → Fusionner → Ajouter au projet → retour éditeur, « Tests de non-régression » a Responsable = Bob et ses dates inchangées
});
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** `npx vitest run && npm run build && npm run test:e2e` → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat: parcours d'analyse (nouveau projet et réanalyse)"`
