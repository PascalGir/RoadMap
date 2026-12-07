# RoadMap Studio — Plan 1 : Socle et éditeur Gantt — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une application RoadMap Studio déployée sur GitHub Pages où l'on crée un projet vide, le gère depuis un tableau de bord, et l'édite dans un Gantt réellement interactif (glisser, redimensionner, changer de groupe, panneau de propriétés, Annuler/Rétablir, jours ouvrés vaudois), avec sauvegarde IndexedDB et export/import JSON.

**Architecture:** Domaine TypeScript pur (dates civiles, calendrier ouvré, modèle, règles d'édition, échelle temporelle) sous `src/domain` ; store zustand dont toutes les modifications passent par des commandes immer (patches → historique) ; moteur de vues `layout → Scene → SVG` sous `src/view` ; persistance `idb` sous `src/persistence` ; écrans React sous `src/ui`.

**Tech Stack:** React 18, TypeScript (strict), Vite, zustand, immer, idb, zod, react-router (HashRouter), vitest + @testing-library/react + fake-indexeddb, Playwright, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-06-roadmap-studio-design.md` (et `docs/cahier-des-charges.md`). Plans suivants : Plan 2 = analyse du texte + grille de validation (§7, §9.2–9.3) ; Plan 3 = Chronologie, Exécutive, thème Moderne, exports SVG/PNG, impression (§8.2–8.4, §10).

## Global Constraints

- Application statique, aucun backend, aucune clé API dans le code. Vite `base: '/RoadMap/'`, routage **HashRouter**.
- Interface entièrement en français. Affichage des dates `jj.mm.aaaa`. Semaines ISO, lundi premier jour.
- Toutes les dates du modèle sont des chaînes civiles `YYYY-MM-DD` ; toute arithmétique de dates se fait en **UTC** (jamais l'heure locale) pour ne pas décaler d'un jour au changement d'heure.
- Durées en **jours ouvrés, début et fin inclus** ; durée minimale 1 jour ouvré ; calendrier par projet (week-end défaut `[6, 0]`, fériés `'vd'` par défaut).
- Liens : seuls `http:` et `https:` sont acceptés.
- Sauvegarde automatique 800 ms après la dernière commande + sur `visibilitychange` ; historique Undo/Redo limité à 200 entrées, non persistant ; snapshots : à l'ouverture et toutes les 10 min de travail, 10 conservés par projet.
- Réglages d'affichage (`ViewSettings`) stockés à part du projet, hors historique.
- Navigateurs cibles : dernières versions de Chrome, Edge, Firefox ; priorité écran ≥ 1280 px.
- Aucune donnée fictive dans l'application livrée ; tout bouton visible est opérationnel.

## Review Focus

1. **Base IndexedDB illisible, quota dépassé ou écriture refusée** → l'application affiche « Erreur d'enregistrement » avec Réessayer et export JSON de secours, jamais un écran blanc ni une perte silencieuse. (Test : Task 8, `save failure surfaces error state`.)
2. **Changement d'heure (29.03.2026, 28.03.2027)** → glisser une barre par-dessus ne décale aucune date d'un jour. (Test : Task 6, `xToDate is exact across DST`.)
3. **Même projet ouvert dans deux onglets** → l'enregistrement de l'onglet le plus ancien est refusé avec un message « modifié ailleurs », au lieu d'écraser en silence. (Test : Task 8, `rejects stale save`.)
4. **Import d'un JSON d'une version de schéma plus récente ou d'un autre outil** → refus avec message explicite, aucune donnée existante touchée. (Test : Task 8, `refuses future schema`.)
5. **Élément sans date, avec une seule borne, ou jalon imprécis** → ne fait pas planter le layout ; va dans le bac « Non planifié » ou est dessiné sur sa période. (Test : Task 10, `undated and half-dated items go to tray`.)

---

## File Structure

```
.github/workflows/deploy.yml        CI : lint, tests, build, e2e, publication Pages
index.html, vite.config.ts, tsconfig.json, playwright.config.ts, vitest.setup.ts
src/main.tsx, src/App.tsx           point d'entrée, HashRouter, routes
src/domain/
  dates.ts                          ISODate, unités, arithmétique UTC, format FR
  calendar.ts                       Pâques, fériés VD, WorkCalendar
  model.ts                          types du modèle + fabriques
  schema.ts                         zod + contrôles d'intégrité
  dependencies.ts                   cycles, dépendances non respectées
  edit.ts                           règles de déplacement / redimensionnement
src/view/
  timescale.ts                      date ↔ x, graduations, calage
  scene.ts                          types de scène
  gantt/layoutGantt.ts              projet → scène Gantt
  render/SceneSvg.tsx               scène → SVG (thème appliqué)
  themes/tokens.ts, themes/corporate.ts
src/state/
  commands.ts                       commandes (fonctions sur brouillon immer)
  store.ts                          store zustand, historique, sélection
src/persistence/
  db.ts                             IndexedDB (projets, réglages, snapshots)
  autosave.ts                       sauvegarde différée
  exchange.ts, migrations.ts        export/import JSON
src/ui/
  dashboard/Dashboard.tsx
  newproject/NewProject.tsx
  editor/Editor.tsx, Toolbar.tsx, StatusBar.tsx, PropertiesPanel.tsx,
         GanttCanvas.tsx, UnplannedTray.tsx, CalendarDialog.tsx
  editor/interaction/useDragController.ts
  common/ConfirmDialog.tsx, ErrorBoundary.tsx
tests/unit/...                      miroir de src/
tests/e2e/gantt.spec.ts, tests/e2e/persistence.spec.ts
```

---

### Task 1: Squelette de l'application et déploiement Pages

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `vitest.setup.ts`, `playwright.config.ts`, `.eslintrc.cjs`, `src/main.tsx`, `src/App.tsx`, `.github/workflows/deploy.yml`, `README.md`
- Test: `tests/unit/App.test.tsx`, `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Produces: routes `#/` (tableau de bord), `#/nouveau`, `#/projet/:id` ; scripts npm `dev`, `build`, `preview`, `test`, `test:e2e`, `lint`.

- [ ] **Step 1: Scaffold** Vite React-TS, TypeScript `strict: true`, `base: '/RoadMap/'`, dépendances de la Tech Stack, `fake-indexeddb/auto` importé dans `vitest.setup.ts`, environnement vitest `jsdom`. Playwright lance `vite preview` sur le build (port 4173, URL `http://localhost:4173/RoadMap/`).
- [ ] **Step 2: Write the failing test**

```tsx
// tests/unit/App.test.tsx
it('affiche le tableau de bord sur la route racine', () => {
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Mes projets' })).toBeInTheDocument();
});
```
```ts
// tests/e2e/smoke.spec.ts
test('la page publiée se charge', async ({ page }) => {
  await page.goto('/RoadMap/');
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible();
});
```

- [ ] **Step 3: Run** `npm test` → FAIL (`Mes projets` introuvable).
- [ ] **Step 4: Implement** `App` avec `HashRouter` et trois routes ; `Dashboard` provisoire = titre `Mes projets` (complété en Task 9) ; pages provisoires pour les deux autres routes.
- [ ] **Step 5: Workflow** `.github/workflows/deploy.yml` : sur push `main` → `npm ci`, `npm run lint`, `npm test`, `npm run build`, `npx playwright install --with-deps chromium`, `npm run test:e2e`, puis `actions/upload-pages-artifact` (`dist`) et `actions/deploy-pages`. Permissions `pages: write`, `id-token: write`. README : mise en route + activation de Pages (Source : GitHub Actions).
- [ ] **Step 6: Run** `npm test && npm run build && npm run test:e2e` → PASS.
- [ ] **Step 7: Commit** `git commit -m "chore: squelette Vite/React, tests et déploiement Pages"`

---

### Task 2: Dates civiles et calendrier ouvré

**Files:**
- Create: `src/domain/dates.ts`, `src/domain/calendar.ts`
- Test: `tests/unit/domain/dates.test.ts`, `tests/unit/domain/calendar.test.ts`

**Interfaces:**
- Produces:
  - `type ISODate = string` ; `type TimeUnit = 'day'|'week'|'month'|'quarter'|'semester'|'year'`
  - `addDays(d: ISODate, n: number): ISODate`, `diffDays(a: ISODate, b: ISODate): number` (= b − a), `compareISO(a, b): -1|0|1`, `dayOfWeek(d): number` (0 = dimanche), `isoWeek(d): number`, `formatFr(d): string` (`'30.04.2027'`), `parseFr(s: string): ISODate | null`, `startOfUnit(d, u): ISODate`, `endOfUnit(d, u): ISODate`, `addUnits(d, u, n): ISODate`, `todayISO(): ISODate`
  - `interface CalendarConfig { weekendDays: number[]; holidaySet: 'vd'|'none'; extraNonWorkingDays: { date: ISODate; label?: string }[] }`
  - `easterSunday(year: number): ISODate`
  - `holidaysFor(year: number, set: 'vd'|'none'): { date: ISODate; label: string }[]`
  - `interface WorkCalendar { isWorkingDay(d): boolean; nonWorkingLabel(d): string | null; nextWorkingDay(d): ISODate /* d si ouvré */; prevWorkingDay(d): ISODate; nearestWorkingDay(d): ISODate /* égalité → suivant */; workingDaysBetween(start, end): number /* inclusif, 0 si end < start */; endForDuration(start, days: number): ISODate }`
  - `createWorkCalendar(cfg: CalendarConfig): WorkCalendar`

- [ ] **Step 1: Write the failing tests**

```ts
it('arithmétique UTC stable au changement d\'heure', () => {
  expect(addDays('2027-03-27', 1)).toBe('2027-03-28');
  expect(addDays('2027-03-28', 1)).toBe('2027-03-29');
  expect(diffDays('2027-03-01', '2027-04-01')).toBe(31);
});
it('format et unités', () => {
  expect(formatFr('2027-04-30')).toBe('30.04.2027');
  expect(parseFr('6.4.2027')).toBe('2027-04-06');
  expect(isoWeek('2027-01-01')).toBe(53);
  expect(startOfUnit('2027-05-17', 'week')).toBe('2027-05-17');
  expect(endOfUnit('2027-02-10', 'quarter')).toBe('2027-03-31');
  expect(endOfUnit('2027-08-10', 'semester')).toBe('2027-12-31');
});
it('Pâques', () => {
  expect(easterSunday(2026)).toBe('2026-04-05');
  expect(easterSunday(2027)).toBe('2027-03-28');
  expect(easterSunday(2028)).toBe('2028-04-16');
  expect(easterSunday(2029)).toBe('2029-04-01');
  expect(easterSunday(2030)).toBe('2030-04-21');
});
it('fériés vaudois 2027', () => {
  expect(holidaysFor(2027, 'vd').map(h => h.date)).toEqual([
    '2027-01-01', '2027-01-02', '2027-03-26', '2027-03-29', '2027-05-06',
    '2027-05-17', '2027-08-01', '2027-09-20', '2027-12-25',
  ]);
  expect(holidaysFor(2027, 'none')).toEqual([]);
});
it('jours ouvrés', () => {
  const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
  expect(cal.workingDaysBetween('2027-03-22', '2027-04-02')).toBe(8);   // Vendredi saint + lundi de Pâques
  expect(cal.endForDuration('2027-03-22', 10)).toBe('2027-04-06');
  expect(cal.nextWorkingDay('2027-03-26')).toBe('2027-03-30');
  expect(cal.prevWorkingDay('2027-03-29')).toBe('2027-03-25');
  expect(cal.nearestWorkingDay('2027-03-27')).toBe('2027-03-25');        // sam. : jeudi (2 j.) plus proche que mardi (3 j.)
  expect(cal.nonWorkingLabel('2027-09-20')).toBe('Lundi du Jeûne fédéral');
  const cal2 = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'none', extraNonWorkingDays: [{ date: '2027-04-01', label: 'Gel MEP' }] });
  expect(cal2.workingDaysBetween('2027-03-22', '2027-04-02')).toBe(9);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/domain` → FAIL (modules absents).
- [ ] **Step 3: Implement** `dates.ts` (conversion via `Date.UTC` / `getUTC*` uniquement) puis `calendar.ts`. Pâques : algorithme grégorien anonyme (Meeus/Jones/Butcher). Libellés VD : `Nouvel An`, `Saint-Berchtold`, `Vendredi saint`, `Lundi de Pâques`, `Ascension` (Pâques + 39), `Lundi de Pentecôte` (Pâques + 50), `Fête nationale`, `Lundi du Jeûne fédéral` (lundi suivant le 3e dimanche de septembre), `Noël`. Mettre en cache les fériés par année. Ajouter en tête de `holidaysFor` un commentaire indiquant que la liste VD doit être vérifiée contre la source officielle cantonale.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(domain): dates civiles UTC et calendrier ouvré vaudois"`

---

### Task 3: Modèle de données, schéma et intégrité

**Files:**
- Create: `src/domain/model.ts`, `src/domain/schema.ts`, `src/domain/dependencies.ts`
- Test: `tests/unit/domain/schema.test.ts`, `tests/unit/domain/dependencies.test.ts`

**Interfaces:**
- Consumes: `ISODate`, `CalendarConfig`, `WorkCalendar` (Task 2).
- Produces:
  - Tous les types du §6 du spec, **à l'identique** : `ID`, `DateValue` (avec `rangeEnd?`, `precision` incluant `'month_part'`), `SourceText`, `SourceRef` (avec `sourceId`), `Link`, `Comment`, `Status`, `Priority`, `Group`, `Activity`, `Milestone`, `Item = Activity | Milestone`, `Dependency`, `Project` (avec `calendar: CalendarConfig`, `sources`), `Roadmap`, `ViewKind`, `ViewSettings`.
  - `CURRENT_SCHEMA_VERSION = 1`
  - `createId(): ID` (`crypto.randomUUID()`)
  - `newProject(name: string, opts?: { startDate?: ISODate; endDate?: ISODate }): Project` → calendrier défaut `{ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] }`, un `Roadmap` nommé `Globale` avec `activeView: 'gantt'`, `archived: false`, tableaux vides.
  - `newActivity(p: Partial<Activity> & { name: string }): Activity`, `newMilestone(p: Partial<Milestone> & { name: string }): Milestone` (`major: false` par défaut), `newGroup(axis: 'phase'|'lot', name: string, order: number): Group`
  - `defaultViewSettings(): ViewSettings` → `{ theme: 'corporate', scale: 'week', zoom: 1, groupBy: 'phase', visibleFields: { owner: true, status: true, dates: true, links: true }, snap: 'auto' }`
  - `firmDay(date: ISODate): DateValue` → `{ date, precision: 'day', certainty: 'firm', origin: 'user' }`
  - `isSafeUrl(url: string): boolean`
  - `ProjectSchema` (zod) ; `checkIntegrity(p: Project): string[]` (messages français) ; `parseProject(raw: unknown): { ok: true; project: Project } | { ok: false; errors: string[] }`
  - `wouldCreateCycle(deps: Dependency[], fromId: ID, toId: ID): boolean`
  - `violatedDependencies(p: Project): ID[]` (ids de dépendances dont la contrainte FS/SS/FF/SF n'est pas respectée par les dates actuelles ; éléments non datés ignorés)

- [ ] **Step 1: Write the failing tests**

```ts
it('newProject a les valeurs par défaut du spec', () => {
  const p = newProject('SAGA 25.4');
  expect(p.schemaVersion).toBe(1);
  expect(p.calendar).toEqual({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
  expect(p.roadmaps).toHaveLength(1);
  expect(p.roadmaps[0]).toMatchObject({ name: 'Globale', activeView: 'gantt' });
});
it('refuse les liens non http(s)', () => {
  expect(isSafeUrl('https://jira.example.ch/browse/SAGA-1')).toBe(true);
  expect(isSafeUrl('javascript:alert(1)')).toBe(false);
  expect(isSafeUrl('file:///C:/x')).toBe(false);
});
it('checkIntegrity signale fin avant début et références orphelines', () => {
  const p = newProject('X');
  p.items.push(newActivity({ name: 'A', start: firmDay('2027-04-10'), end: firmDay('2027-04-01') }));
  p.items.push(newActivity({ name: 'B', phaseId: 'inexistant' }));
  const errs = checkIntegrity(p);
  expect(errs.some(e => e.includes('fin avant le début'))).toBe(true);
  expect(errs.some(e => e.includes('phase inexistante'))).toBe(true);
});
it('parseProject refuse un objet invalide sans lever', () => {
  const r = parseProject({ foo: 1 });
  expect(r.ok).toBe(false);
});
it('détecte un cycle', () => {
  const d = (f: string, t: string): Dependency => ({ id: f + t, fromId: f, toId: t, type: 'FS', origin: 'user' });
  expect(wouldCreateCycle([d('a', 'b'), d('b', 'c')], 'c', 'a')).toBe(true);
  expect(wouldCreateCycle([d('a', 'b')], 'a', 'c')).toBe(false);
  expect(wouldCreateCycle([], 'a', 'a')).toBe(true);
});
it('signale une FS non respectée', () => {
  const p = newProject('X');
  const a = newActivity({ name: 'A', start: firmDay('2027-04-01'), end: firmDay('2027-04-09') });
  const b = newActivity({ name: 'B', start: firmDay('2027-04-08'), end: firmDay('2027-04-15') });
  p.items.push(a, b);
  p.dependencies.push({ id: 'd1', fromId: a.id, toId: b.id, type: 'FS', origin: 'user' });
  expect(violatedDependencies(p)).toEqual(['d1']);
});
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/domain` → FAIL.
- [ ] **Step 3: Implement.** `checkIntegrity` couvre : `end ≥ start` (comparer `start.date` et la fin effective `end.rangeEnd ?? end.date`), références `phaseId`/`lotId` (axe correct), `parentId` (activité existante, 1 niveau), `fromId`/`toId`, cycles, liens non sûrs, ids dupliqués. Messages : `« <nom> » : fin avant le début`, `« <nom> » : phase inexistante`, etc. `violatedDependencies` utilise les bornes effectives : début = `start.date`, fin = `end.rangeEnd ?? end.date`, date d'un jalon = `rangeEnd ?? date`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(domain): modèle, schéma zod, intégrité et dépendances"`

---

### Task 4: Règles d'édition des dates

**Files:**
- Create: `src/domain/edit.ts`
- Test: `tests/unit/domain/edit.test.ts`

**Interfaces:**
- Consumes: `WorkCalendar`, `DateValue`, `Activity`, `Milestone`, `addUnits`, `startOfUnit`, `endOfUnit`.
- Produces:
  - `type SnapUnit = 'day' | 'week' | 'month' | 'off'`
  - `activitySpan(a: Activity): { start: ISODate; end: ISODate } | null` (null si une borne manque)
  - `milestoneDate(m: Milestone): ISODate | null` (= `rangeEnd ?? date`)
  - `durationOf(a: Activity, cal: WorkCalendar): number | null`
  - `snapDate(d: ISODate, snap: SnapUnit, edge: 'start' | 'end' | 'point', cal: WorkCalendar): ISODate`
  - `moveActivity(a: Activity, newStart: ISODate, cal: WorkCalendar, snap: SnapUnit): Activity`
  - `resizeActivity(a: Activity, edge: 'start' | 'end', date: ISODate, cal: WorkCalendar, snap: SnapUnit): Activity`
  - `setDuration(a: Activity, days: number, cal: WorkCalendar): Activity`
  - `moveMilestone(m: Milestone, date: ISODate, cal: WorkCalendar, snap: SnapUnit): Milestone`
  - `placeUndated(a: Activity, start: ISODate, days: number, cal: WorkCalendar): Activity`
  - `nonWorkingWarning(item: Item, cal: WorkCalendar): string | null` → `« tombe sur un jour non ouvré »` si une borne y tombe.

Règles (spec §6, §6.0) :
- Déplacement : `origin → 'user'`, `sourceRef` conservé, `certainty` inchangée.
- Si `snap` vaut l'unité de la précision (`month` pour `month`, `week` pour `week`) et que le déplacement est un nombre entier de ces unités, la précision est conservée et la période est **recalée sur la nouvelle unité** (`date = startOfUnit`, `rangeEnd = endOfUnit`). Sinon `precision → 'day'`, `rangeEnd` supprimé, et la **durée en jours ouvrés** est conservée via `endForDuration`.
- `snapDate` : `'off'` → inchangé ; `'day'` → `edge === 'start'` : `nextWorkingDay`, `'end'` : `prevWorkingDay`, `'point'` : `nearestWorkingDay` ; `'week'` / `'month'` → début (resp. fin) d'unité, puis la même règle des jours ouvrés.
- Redimensionnement : refuse (retourne l'activité inchangée) toute durée < 1 jour ouvré.

- [ ] **Step 1: Write the failing tests**

```ts
const cal = createWorkCalendar({ weekendDays: [6, 0], holidaySet: 'vd', extraNonWorkingDays: [] });
const fromText = (date: string, precision: DateValue['precision'], rangeEnd?: string, certainty: DateValue['certainty'] = 'firm'): DateValue =>
  ({ date, rangeEnd, precision, certainty, origin: 'text', sourceRef: { sourceId: 's', start: 0, end: 5, excerpt: 'avril' } });

it('déplacement au jour : conserve la durée ouvrée par-dessus Pâques', () => {
  const a = newActivity({ name: 'Tests', start: firmDay('2027-03-15'), end: firmDay('2027-03-25') });
  expect(durationOf(a, cal)).toBe(9);
  const moved = moveActivity(a, '2027-03-22', cal, 'day');
  expect(moved.start!.date).toBe('2027-03-22');
  expect(moved.end!.date).toBe('2027-04-05');   // 22–25, 30, 31, 1, 2, 5 (26 et 29 fériés)
  expect(durationOf(moved, cal)).toBe(9);
});
it('estimation déplacée reste estimation, précision mois conservée par calage mois', () => {
  const a = newActivity({ name: 'Tests', start: fromText('2027-04-01', 'month', '2027-04-30', 'estimated'), end: fromText('2027-04-01', 'month', '2027-04-30', 'estimated') });
  const m = moveActivity(a, '2027-05-01', cal, 'month');
  expect(m.start).toMatchObject({ date: '2027-05-01', precision: 'month', certainty: 'estimated', origin: 'user' });
  expect(m.end).toMatchObject({ date: '2027-05-01', rangeEnd: '2027-05-31', precision: 'month' });
  expect(m.start!.sourceRef?.excerpt).toBe('avril');
});
it('déplacement hors unité : précision jour, durée ouvrée conservée', () => {
  const a = newActivity({ name: 'X', start: fromText('2027-04-01', 'month', '2027-04-30'), end: fromText('2027-04-01', 'month', '2027-04-30') });
  const m = moveActivity(a, '2027-04-12', cal, 'day');
  expect(m.start).toMatchObject({ date: '2027-04-12', precision: 'day' });
  expect(m.start!.rangeEnd).toBeUndefined();
  expect(durationOf(m, cal)).toBe(cal.workingDaysBetween('2027-04-01', '2027-04-30'));
});
it('calage : début sur samedi → lundi ; fin sur lundi de Pâques → jeudi précédent', () => {
  expect(snapDate('2027-04-03', 'day', 'start', cal)).toBe('2027-04-05');
  expect(snapDate('2027-03-29', 'day', 'end', cal)).toBe('2027-03-25');
  expect(snapDate('2027-03-29', 'off', 'end', cal)).toBe('2027-03-29');
});
it('redimensionnement refusé sous 1 jour ouvré', () => {
  const a = newActivity({ name: 'A', start: firmDay('2027-04-05'), end: firmDay('2027-04-09') });
  expect(resizeActivity(a, 'end', '2027-04-02', cal, 'day')).toBe(a);
  expect(resizeActivity(a, 'end', '2027-04-07', cal, 'day').end!.date).toBe('2027-04-07');
});
it('setDuration et placeUndated en jours ouvrés', () => {
  const a = newActivity({ name: 'A', start: firmDay('2027-03-22'), end: firmDay('2027-03-22') });
  expect(setDuration(a, 10, cal).end!.date).toBe('2027-04-06');
  const u = placeUndated(newActivity({ name: 'Suivi' }), '2027-06-01', 10, cal);
  expect(u.start!.date).toBe('2027-06-01');
  expect(u.end!.date).toBe('2027-06-14');
});
it('jalon calé sur le jour ouvré le plus proche', () => {
  const m = newMilestone({ name: 'MEP', date: firmDay('2027-05-03') });
  expect(milestoneDate(moveMilestone(m, '2027-05-17', cal, 'day'))).toBe('2027-05-18'); // lundi de Pentecôte → mardi (1 j.) plutôt que vendredi 14 (3 j.)
});
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `edit.ts` selon les règles ci-dessus ; fonctions pures, aucune mutation des entrées.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(domain): règles de déplacement et redimensionnement en jours ouvrés"`

---

### Task 5: Commandes, store et historique Annuler/Rétablir

**Files:**
- Create: `src/state/commands.ts`, `src/state/store.ts`
- Test: `tests/unit/state/store.test.ts`

**Interfaces:**
- Consumes: modèle (Task 3), `edit.ts` (Task 4), `wouldCreateCycle`.
- Produces:
  - `interface Command { label: string; apply(draft: Project): void }` ; `class CommandError extends Error`
  - Fabriques dans `commands.ts` (namespace `cmd`) : `renameProject(name)`, `updateProjectMeta(changes: Partial<Pick<Project,'description'|'startDate'|'endDate'>>)`, `addItem(item: Item)`, `updateItem(id: ID, changes: Partial<Activity> | Partial<Milestone>)`, `replaceItem(item: Item)` (utilisé par le glisser), `deleteItems(ids: ID[])` (supprime aussi sous-activités et dépendances liées), `duplicateItem(id: ID, newId: ID)` (copie placée juste après, nom + ` (copie)`, sans dépendances), `reorderItem(id: ID, groupAxis: 'phase'|'lot'|'none', targetGroupId: ID | null, index: number)`, `addGroup(group: Group)`, `updateGroup(id, changes)`, `deleteGroup(id: ID, moveItemsTo: ID | null)`, `addDependency(dep: Dependency)` (lève `CommandError('Cette dépendance créerait une boucle')`), `deleteDependency(id)`, `updateCalendar(cfg: CalendarConfig)`.
  - `useProjectStore` (zustand) — état : `project: Project | null`, `selection: ID[]`, `canUndo`, `canRedo`, `revision: number` (incrémenté à chaque changement de données) ; actions : `load(p: Project): void` (vide l'historique), `close(): void`, `dispatch(c: Command): void` (met à jour `updatedAt`, lève `CommandError` sans rien modifier si `apply` lève ou si `checkIntegrity` renvoie des erreurs nouvelles), `undo()`, `redo()`, `select(ids: ID[])`.
  - Historique : `produceWithPatches` ; pile limitée à **200** ; un nouveau `dispatch` vide la pile Rétablir.

- [ ] **Step 1: Write the failing tests**

```ts
beforeEach(() => useProjectStore.getState().load(newProject('P')));
it('dispatch puis undo/redo', () => {
  const s = () => useProjectStore.getState();
  s().dispatch(cmd.addItem(newActivity({ name: 'A' })));
  expect(s().project!.items).toHaveLength(1);
  s().undo();
  expect(s().project!.items).toHaveLength(0);
  expect(s().canRedo).toBe(true);
  s().redo();
  expect(s().project!.items[0].name).toBe('A');
});
it('limite l\'historique à 200', () => {
  const s = () => useProjectStore.getState();
  for (let i = 0; i < 205; i++) s().dispatch(cmd.renameProject('N' + i));
  for (let i = 0; i < 205; i++) s().undo();
  expect(s().project!.name).toBe('N4');
});
it('refuse une dépendance circulaire sans rien modifier', () => {
  const s = () => useProjectStore.getState();
  const a = newActivity({ name: 'A' }), b = newActivity({ name: 'B' });
  s().dispatch(cmd.addItem(a)); s().dispatch(cmd.addItem(b));
  s().dispatch(cmd.addDependency({ id: 'd1', fromId: a.id, toId: b.id, type: 'FS', origin: 'user' }));
  const rev = s().revision;
  expect(() => s().dispatch(cmd.addDependency({ id: 'd2', fromId: b.id, toId: a.id, type: 'FS', origin: 'user' }))).toThrow('boucle');
  expect(s().revision).toBe(rev);
});
it('deleteItems retire sous-activités et dépendances', () => {
  const s = () => useProjectStore.getState();
  const a = newActivity({ name: 'A' }); const c = newActivity({ name: 'C', parentId: a.id }); const b = newActivity({ name: 'B' });
  [a, c, b].forEach(x => s().dispatch(cmd.addItem(x)));
  s().dispatch(cmd.addDependency({ id: 'd', fromId: a.id, toId: b.id, type: 'FS', origin: 'user' }));
  s().dispatch(cmd.deleteItems([a.id]));
  expect(s().project!.items.map(i => i.name)).toEqual(['B']);
  expect(s().project!.dependencies).toEqual([]);
});
it('deleteGroup déplace les éléments vers le groupe cible', () => { /* phase P1 avec A → deleteGroup(P1, P2) → A.phaseId === P2.id */ });
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `commands.ts` et `store.ts`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(state): commandes immer, store et Annuler/Rétablir"`

---

### Task 6: Échelle temporelle

**Files:**
- Create: `src/view/timescale.ts`
- Test: `tests/unit/view/timescale.test.ts`

**Interfaces:**
- Consumes: `dates.ts`, `TimeUnit`.
- Produces:
  - `PX_PER_DAY: Record<TimeUnit, number>` = `{ day: 40, week: 14, month: 4, quarter: 1.4, semester: 0.7, year: 0.35 }` ; `ZOOM_MIN = 0.25`, `ZOOM_MAX = 4`
  - `interface TimeScale { origin: ISODate; pxPerDay: number; dateToX(d: ISODate): number /* bord gauche du jour */; xToDate(x: number): ISODate /* jour contenant x */; widthOf(start: ISODate, end: ISODate): number /* fin incluse */; ticks(start: ISODate, end: ISODate): { major: Tick[]; minor: Tick[] } }`
  - `interface Tick { date: ISODate; x: number; label: string }` — en-têtes à deux niveaux : `day` → mois / jours (`lu 5`), `week` → mois / semaines (`S14`), `month` → année / mois (`avr.`), `quarter` → année / `T2`, `semester` → année / `S1`, `year` → — / `2027`.
  - `createTimeScale(origin: ISODate, scale: TimeUnit, zoom: number): TimeScale`
  - `autoSnap(scale: TimeUnit): SnapUnit` → `day`/`week` → `'day'`, `month` → `'week'`, au-delà → `'month'`
  - `fitToRange(start: ISODate, end: ISODate, widthPx: number): { scale: TimeUnit; zoom: number; origin: ISODate }` — plus petite unité dont la plage tient avec zoom ∈ [0.25, 4], marge de 5 % de chaque côté.

- [ ] **Step 1: Write the failing tests**

```ts
it('aller-retour date ↔ x', () => {
  const ts = createTimeScale('2027-01-01', 'day', 1);
  expect(ts.dateToX('2027-01-03')).toBe(80);
  expect(ts.xToDate(80)).toBe('2027-01-03');
  expect(ts.xToDate(119.9)).toBe('2027-01-03');
  expect(ts.widthOf('2027-01-01', '2027-01-01')).toBe(40);
});
it('xToDate is exact across DST', () => {
  const ts = createTimeScale('2027-03-20', 'week', 1.3);
  for (const d of ['2027-03-27', '2027-03-28', '2027-03-29', '2027-10-31', '2027-11-01']) {
    expect(ts.xToDate(ts.dateToX(d) + 0.5)).toBe(d);
  }
});
it('graduations semaine', () => {
  const t = createTimeScale('2027-03-29', 'week', 1).ticks('2027-03-29', '2027-04-18');
  expect(t.minor.map(x => x.label)).toEqual(['S13', 'S14', 'S15']);
  expect(t.major[0].label).toBe('mars 2027');
});
it('ajustement à la plage', () => {
  const r = fitToRange('2027-01-01', '2027-05-31', 1200);
  expect(r.scale).toBe('week');
  expect(r.zoom).toBeGreaterThanOrEqual(0.25);
  expect(r.zoom).toBeLessThanOrEqual(4);
});
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(view): échelle temporelle et graduations"`

---

### Task 7: Scène, jetons de thème et rendu SVG

**Files:**
- Create: `src/view/scene.ts`, `src/view/themes/tokens.ts`, `src/view/themes/corporate.ts`, `src/view/render/SceneSvg.tsx`
- Test: `tests/unit/view/SceneSvg.test.tsx`

**Interfaces:**
- Produces:
  - `type Handle = 'move-x' | 'move-y' | 'resize-start' | 'resize-end'`
  - `type Shape =
      | { kind: 'lane'; id: string; y: number; h: number; label: string; groupId: ID | null; depth: number }
      | { kind: 'bar'; id: ID; x: number; y: number; w: number; h: number; label: string; color: string; estimated: boolean; summary: boolean; warning: string | null; handles: Handle[] }
      | { kind: 'milestone'; id: ID; x: number; y: number; size: number; label: string; color: string; shape: 'diamond'|'flag'|'star'|'circle'; estimated: boolean; rangeX?: [number, number]; warning: string | null; handles: Handle[] }
      | { kind: 'gridLine'; x: number; major: boolean }
      | { kind: 'nonWorking'; x: number; w: number; label: string | null }
      | { kind: 'todayLine'; x: number }
      | { kind: 'dependencyArrow'; id: ID; points: [number, number][]; violated: boolean }
      | { kind: 'header'; x: number; y: number; w: number; label: string; level: 0 | 1 }`
  - `interface Scene { width: number; height: number; headerHeight: number; shapes: Shape[] }`
  - `interface ThemeTokens { name: 'corporate' | 'modern'; font: string; fontSize: number; rowHeight: number; barHeight: number; barRadius: number; milestoneSize: number; colors: { background: string; text: string; grid: string; gridMajor: string; nonWorking: string; today: string; bar: string; barText: string; milestone: string; dependency: string; violated: string; warning: string; selection: string; laneAlt: string }; phasePalette: string[] }`
  - `corporateTheme: ThemeTokens` (provisoire, spec §8.4 : fond blanc, bleu marine/gris + un accent, coins `barRadius: 3`, police `Inter, system-ui, sans-serif`).
  - `<SceneSvg scene={Scene} theme={ThemeTokens} selection={ID[]} interactive={boolean} onPointerDownShape?={(e, id, handle | 'body') => void} />` — chaque forme porte `data-id` et `data-kind` ; les poignées de redimensionnement sont des rectangles de 8 px aux extrémités (`data-handle`), rendues seulement si `interactive` ; barres estimées : motif hachuré (`<pattern id="estimated">`) ; avertissement : petite icône `⚠` avec `<title>`.

- [ ] **Step 1: Write the failing test**

```tsx
it('dessine barres, jalons et poignées selon le mode', () => {
  const scene: Scene = { width: 400, height: 100, headerHeight: 0, shapes: [
    { kind: 'bar', id: 'a', x: 10, y: 10, w: 100, h: 20, label: 'Tests', color: '#1f3a5f', estimated: true, summary: false, warning: null, handles: ['move-x', 'resize-start', 'resize-end'] },
    { kind: 'milestone', id: 'm', x: 200, y: 50, size: 14, label: 'MEP', color: '#c0392b', shape: 'diamond', estimated: false, warning: 'tombe sur un jour non ouvré', handles: ['move-x'] },
  ] };
  const { container, rerender } = render(<SceneSvg scene={scene} theme={corporateTheme} selection={['a']} interactive />);
  expect(container.querySelector('[data-id="a"][data-kind="bar"]')).not.toBeNull();
  expect(container.querySelectorAll('[data-handle]')).toHaveLength(2);
  expect(screen.getByText('MEP')).toBeInTheDocument();
  expect(container.querySelector('title')?.textContent).toBe('tombe sur un jour non ouvré');
  rerender(<SceneSvg scene={scene} theme={corporateTheme} selection={[]} interactive={false} />);
  expect(container.querySelectorAll('[data-handle]')).toHaveLength(0);
});
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(view): scène, jetons Corporate provisoires et rendu SVG"`

---

### Task 8: Persistance IndexedDB, sauvegarde auto, snapshots, export/import JSON

**Files:**
- Create: `src/persistence/db.ts`, `src/persistence/autosave.ts`, `src/persistence/migrations.ts`, `src/persistence/exchange.ts`
- Test: `tests/unit/persistence/db.test.ts`, `tests/unit/persistence/exchange.test.ts`, `tests/unit/persistence/autosave.test.ts`

**Interfaces:**
- Consumes: `Project`, `ViewSettings`, `parseProject`, `CURRENT_SCHEMA_VERSION`.
- Produces:
  - Base `roadmap-studio` v1, stores `projects` (clé `id`), `settings` (clé chaîne), `snapshots` (clé auto, index `projectId`).
  - `interface ProjectSummary { id: ID; name: string; archived: boolean; updatedAt: string; startDate?: ISODate; endDate?: ISODate; itemCount: number }`
  - `class ConflictError extends Error` ; `class StorageError extends Error`
  - `repo.listProjects(): Promise<ProjectSummary[]>` (tri `updatedAt` décroissant), `repo.getProject(id): Promise<Project | null>`, `repo.saveProject(p: Project, expectedUpdatedAt: string | null): Promise<void>` (lève `ConflictError` si l'`updatedAt` stocké ≠ `expectedUpdatedAt`), `repo.deleteProject(id)` (supprime aussi snapshots et réglages), `repo.saveSnapshot(p)` (garde les **10** plus récents), `repo.listSnapshots(projectId): Promise<{ id: number; takenAt: string; name: string }[]>`, `repo.getSnapshot(id): Promise<Project | null>`, `repo.getViewSettings(projectId, roadmapId, view: ViewKind): Promise<ViewSettings>` (défaut si absent), `repo.setViewSettings(...)`, `repo.requestPersistence(): Promise<boolean>`
  - `type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict'`
  - `createAutosaver(save: () => Promise<void>, delayMs = 800): { schedule(): void; flush(): Promise<void>; state(): SaveState; subscribe(fn: (s: SaveState) => void): () => void }`
  - `migrate(raw: any): any` (v1 = identité ; lève si `schemaVersion > CURRENT_SCHEMA_VERSION`)
  - `exportProjectJson(p: Project, settings: Record<string, ViewSettings>): string` → `{ format: 'roadmap-studio', schemaVersion: 1, exportedAt, project, settings }`, indenté 2 espaces.
  - `importProjectJson(text: string, existingIds: Set<ID>): { ok: true; project: Project; settings: Record<string, ViewSettings>; renamedAsCopy: boolean } | { ok: false; errors: string[] }` — id déjà présent → nouvel id, nom + ` (copie)`.

- [ ] **Step 1: Write the failing tests**

```ts
it('aller-retour JSON identique', () => {
  const p = newProject('SAGA'); p.items.push(newActivity({ name: 'A', start: firmDay('2027-04-01'), end: firmDay('2027-04-09'), links: [{ id: 'l', url: 'https://confluence.example.ch/x' }] }));
  const r = importProjectJson(exportProjectJson(p, {}), new Set());
  expect(r.ok && r.project).toEqual(p);
});
it('refuses future schema', () => {
  const raw = JSON.parse(exportProjectJson(newProject('X'), {})); raw.schemaVersion = 2; raw.project.schemaVersion = 2;
  const r = importProjectJson(JSON.stringify(raw), new Set());
  expect(r.ok).toBe(false);
  expect(!r.ok && r.errors[0]).toContain('version plus récente');
});
it('refuse un JSON étranger ou cassé', () => {
  expect(importProjectJson('{"a":1}', new Set()).ok).toBe(false);
  expect(importProjectJson('pas du json', new Set()).ok).toBe(false);
});
it('import d\'un id existant → copie', () => {
  const p = newProject('X');
  const r = importProjectJson(exportProjectJson(p, {}), new Set([p.id]));
  expect(r.ok && r.project.id).not.toBe(p.id);
  expect(r.ok && r.project.name).toBe('X (copie)');
});
it('rejects stale save', async () => {
  const p = newProject('X'); await repo.saveProject(p, null);
  const a = { ...p, updatedAt: '2027-01-01T10:00:00Z' }; await repo.saveProject(a, p.updatedAt);
  await expect(repo.saveProject({ ...p, name: 'vieux' }, p.updatedAt)).rejects.toBeInstanceOf(ConflictError);
});
it('ne garde que 10 snapshots', async () => {
  const p = newProject('X'); await repo.saveProject(p, null);
  for (let i = 0; i < 12; i++) await repo.saveSnapshot(p);
  expect(await repo.listSnapshots(p.id)).toHaveLength(10);
});
it('autosave : 800 ms après la dernière modification', async () => {
  vi.useFakeTimers(); const save = vi.fn().mockResolvedValue(undefined);
  const a = createAutosaver(save);
  a.schedule(); vi.advanceTimersByTime(500); a.schedule(); vi.advanceTimersByTime(799);
  expect(save).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(save).toHaveBeenCalledTimes(1); expect(a.state()).toBe('saved');
});
it('save failure surfaces error state', async () => {
  vi.useFakeTimers(); const a = createAutosaver(() => Promise.reject(new StorageError('quota')));
  a.schedule(); await vi.advanceTimersByTimeAsync(800);
  expect(a.state()).toBe('error');
});
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement** (`ConflictError` → état `'conflict'` dans l'autosaver). — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(persistence): IndexedDB, autosave, snapshots, export/import JSON"`

---

### Task 9: Tableau de bord et création de projet

**Files:**
- Create: `src/ui/dashboard/Dashboard.tsx`, `src/ui/newproject/NewProject.tsx`, `src/ui/common/ConfirmDialog.tsx`, `src/ui/common/ErrorBoundary.tsx`
- Modify: `src/App.tsx`
- Test: `tests/unit/ui/Dashboard.test.tsx`

**Interfaces:**
- Consumes: `repo`, `newProject`, `exportProjectJson`, `importProjectJson`.
- Produces: écran `#/` et `#/nouveau`. `ConfirmDialog({ title, message, confirmLabel, danger?, onConfirm, onCancel })`. `ErrorBoundary` affiche « Une erreur est survenue » + bouton « Exporter une copie de secours » (exporte le projet du store s'il existe).

Contenu (spec §9.1, §9.2 sans l'analyse — ajoutée au Plan 2) :
- Tableau de bord : titre `Mes projets` ; cartes (nom, période `jj.mm.aaaa – jj.mm.aaaa` si définie, « Modifié le … », nombre d'éléments) ; filtre `Actifs` / `Archivés` ; actions par carte : Ouvrir, Renommer, Dupliquer, Archiver/Désarchiver, Exporter (télécharge `<nom>.roadmap.json`), Restaurer une version (liste des snapshots → restaure en **nouveau** projet `<nom> (restauré jj.mm.aaaa hh:mm)`), Supprimer (avec `ConfirmDialog` danger) ; boutons `Nouveau projet` et `Importer` (sélecteur de fichier `.json` ; erreurs affichées en liste). Bandeau discret : « Vos projets sont enregistrés dans ce navigateur, sur cet appareil. Exportez-les en JSON pour les sauvegarder ou les transférer. » Appel de `repo.requestPersistence()` au premier affichage.
- Nouveau projet : nom (obligatoire), début et fin globaux (facultatifs, saisie `jj.mm.aaaa`, fin ≥ début), bouton `Créer un projet vide` → enregistre et ouvre `#/projet/:id`.

- [ ] **Step 1: Write the failing tests**

```tsx
it('crée, liste, duplique, archive et supprime', async () => {
  await repo.saveProject(newProject('Migration'), null);
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  expect(await screen.findByText('Migration')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Dupliquer Migration' }));
  expect(await screen.findByText('Migration (copie)')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Archiver Migration' }));
  expect(screen.queryByText(/^Migration$/)).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Supprimer Migration (copie)' }));
  await userEvent.click(screen.getByRole('button', { name: 'Supprimer définitivement' }));
  expect(await repo.listProjects()).toHaveLength(1);
});
it('affiche les erreurs d\'import', async () => { /* fichier '{"a":1}' → liste d'erreurs visible, aucun projet ajouté */ });
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(ui): tableau de bord, nouveau projet, import/export"`

---

### Task 10: Layout Gantt

**Files:**
- Create: `src/view/gantt/layoutGantt.ts`
- Test: `tests/unit/view/layoutGantt.test.ts`

**Interfaces:**
- Consumes: `Project`, `ViewSettings`, `TimeScale`, `WorkCalendar`, `ThemeTokens`, `activitySpan`, `milestoneDate`, `nonWorkingWarning`, `violatedDependencies`.
- Produces:
  - `interface GanttLayout { scene: Scene; rows: GanttRow[]; unplanned: ID[] }`
  - `interface GanttRow { y: number; h: number; kind: 'group' | 'item'; groupId: ID | null; itemId?: ID; depth: number; label: string }`
  - `layoutGantt(p: Project, s: ViewSettings, ts: TimeScale, cal: WorkCalendar, theme: ThemeTokens, range: { start: ISODate; end: ISODate }, today: ISODate): GanttLayout`
  - `rowAtY(layout: GanttLayout, y: number): GanttRow | null` (pour le glisser vertical)

Règles (spec §8.1) : regroupement selon `s.groupBy` (groupes triés par `order`, puis groupe implicite « Sans phase » / « Sans lot » en dernier) ; dans un groupe, éléments triés par `order`, sous-activités sous leur parent (`depth` 1) ; une activité parente devient une barre `summary: true` couvrant ses enfants, sans `move-x` ni poignées de redimensionnement ; jalon dessiné à `milestoneDate`, `rangeX` si précision ≠ `day` ; éléments sans `activitySpan` (ou jalon sans date) → `unplanned`, aucune forme ; `nonWorking` émis seulement si `s.scale` vaut `day` ou `week` ; `todayLine` si `today` ∈ `range` ; flèches de dépendances en coude, `violated` d'après `violatedDependencies` ; couleur : `item.color` ?? couleur du groupe ?? `theme.colors.bar` ; handles : barre normale `['move-x', 'move-y', 'resize-start', 'resize-end']` (pas de `move-y` si `groupBy === 'none'`), jalon `['move-x', 'move-y']`.

- [ ] **Step 1: Write the failing tests**

```ts
it('undated and half-dated items go to tray', () => {
  const p = newProject('X');
  const a = newActivity({ name: 'Suivi' });
  const b = newActivity({ name: 'Demi', start: firmDay('2027-04-01'), end: null });
  const m = newMilestone({ name: 'Go', date: null });
  p.items.push(a, b, m);
  const l = layout(p);
  expect(l.unplanned).toEqual([a.id, b.id, m.id]);
  expect(l.scene.shapes.filter(s => s.kind === 'bar' || s.kind === 'milestone')).toHaveLength(0);
});
it('groupes, sous-activités et barre récapitulative', () => {
  // phase « Préparation » (order 0) contenant A (01.04–09.04) avec enfant A1 (05.04–07.04) ; B sans phase
  // → rows labels: ['Préparation', 'A', 'A1', 'Sans phase', 'B'] ; A summary:true, handles []
});
it('jalon imprécis : placé à la fin de sa période avec plage', () => {
  // MEP { date 2027-05-01, rangeEnd 2027-05-31, precision 'month' } → shape.x === ts.dateToX('2027-05-31'), rangeX === [x(01.05), x(31.05)+pxPerDay]
});
it('jours non ouvrés et dépendance violée', () => {
  // scale 'week' : un shape nonWorking pour le 2027-03-29 avec label 'Lundi de Pâques' ; scale 'month' : aucun nonWorking
  // FS A(01.04–09.04) → B(08.04–15.04) : dependencyArrow violated:true
});
```

(`layout(p)` = helper du fichier de test appelant `layoutGantt` avec `defaultViewSettings()`, `createTimeScale('2027-01-01','week',1)`, calendrier VD, `corporateTheme`, plage `2027-01-01`–`2027-12-31`, `today = '2027-02-01'`.)

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(view): layout du Gantt"`

---

### Task 11: Éditeur — canvas Gantt et manipulation directe

**Files:**
- Create: `src/ui/editor/Editor.tsx`, `src/ui/editor/GanttCanvas.tsx`, `src/ui/editor/interaction/useDragController.ts`
- Modify: `src/App.tsx` (route `#/projet/:id` → `Editor`)
- Test: `tests/unit/ui/useDragController.test.ts`, `tests/e2e/gantt.spec.ts`

**Interfaces:**
- Consumes: store (Task 5), `repo` + `createAutosaver` (Task 8), `layoutGantt` + `rowAtY` (Task 10), `SceneSvg` (Task 7), `createTimeScale` + `autoSnap` (Task 6), `edit.ts` (Task 4).
- Produces:
  - `Editor` : charge le projet (`repo.getProject`) → `store.load` ; snapshot à l'ouverture puis toutes les 10 min s'il y a eu des commandes ; autosave branché sur `revision` ; `flush` sur `visibilitychange` (hidden) et à la navigation ; projet introuvable → message + lien vers `Mes projets`.
  - `type DragKind = 'move' | 'resize-start' | 'resize-end'`
  - `useDragController(opts: { getScale(): TimeScale; getLayout(): GanttLayout; cal: WorkCalendar; snap: SnapUnit; groupBy: ViewSettings['groupBy']; onCommit(c: Command): void }): { preview: { id: ID; item: Item; targetGroupId?: ID | null; tooltip: string } | null; onPointerDown(e: React.PointerEvent, id: ID, handle: Handle | 'body'): void }`
  - Pendant le glisser : `setPointerCapture`, aperçu recalculé à chaque `pointermove` via `moveActivity` / `resizeActivity` / `moveMilestone` avec `snap` (ou `'off'` si `e.altKey`) ; bulle `jj.mm.aaaa → jj.mm.aaaa · N j. ouvrés` (jalon : `jj.mm.aaaa`) + avertissement non ouvré éventuel ; déplacement vertical d'au moins une demi-ligne → groupe cible = `rowAtY(...).groupId` ; `Escape` → annule ; `pointerup` → **une** commande (`cmd.replaceItem`, combinée au changement de groupe dans la même commande) ; seuil de 3 px avant de démarrer (sinon c'est un clic → `select`).

- [ ] **Step 1: Write the failing unit test** (le contrôleur est testable sans DOM réel, avec des événements simulés)

```ts
it('un glisser = une commande, durée ouvrée conservée, Alt désactive le calage', () => {
  // scale 'day', zoom 1 (40 px/jour), origin '2027-03-01' ; activité A 2027-03-15 → 2027-03-19 (5 j. ouvrés)
  // pointerdown sur 'body' à x = dateToX('2027-03-15') + 5 ; pointermove +7 jours (280 px) ; pointerup
  // → onCommit appelé 1 fois ; item.start.date === '2027-03-22' ; durationOf === 5 (fin 2027-03-30 : saute le 26 et le 29)
  // même glisser jusqu'au samedi 2027-03-20 : sans Alt → début '2027-03-22' ; avec altKey → '2027-03-20' et tooltip contient 'jour non ouvré'
});
it('Escape annule sans commande', () => { /* pointerdown, pointermove, keydown Escape, pointerup → onCommit non appelé, preview null */ });
it('mouvement < 3 px = clic', () => { /* onCommit non appelé ; sélection mise à jour */ });
```

- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `useDragController`, `GanttCanvas` (colonne gauche des libellés, en-têtes, `SceneSvg` interactif avec l'aperçu substitué à l'élément glissé, défilement horizontal et vertical) et `Editor` (mise en page : barre d'outils, onglets — seul **Gantt** actif dans ce plan, les autres onglets n'apparaissent pas encore —, zone centrale, panneau, barre d'état).
- [ ] **Step 4: Run unit** → PASS.
- [ ] **Step 5: Write the e2e test** `tests/e2e/gantt.spec.ts` : créer un projet `E2E` (via l'UI), ajouter une phase `Préparation`, un lot n'est pas requis ; ajouter une activité `Tests` puis, via le panneau, début `22.03.2027` et durée `10` → fin affichée `06.04.2027` ; glisser la barre d'une semaine à droite (échelle Jour) → début `29.03.2027` calé au `30.03.2027` (lundi de Pâques férié), durée toujours `10 j. ouvrés` ; redimensionner la fin d'un jour → `11 j. ouvrés` ; créer une phase `Recette` et glisser la barre verticalement dessus → phase de l'élément = `Recette` ; `Ctrl+Z` ×2 → retour dans `Préparation` et à 10 jours ; `Ctrl+Y` → 11 jours ; recharger la page → données identiques.
- [ ] **Step 6: Run** `npm run build && npm run test:e2e` → PASS (dépend du panneau et de la barre d'outils : exécuter ce test e2e après la Task 12 si nécessaire, puis cocher).
- [ ] **Step 7: Commit** `git commit -m "feat(editor): Gantt interactif, glisser-déposer et redimensionnement"`

---

### Task 12: Barre d'outils, panneau de propriétés, bac « Non planifié », barre d'état

**Files:**
- Create: `src/ui/editor/Toolbar.tsx`, `src/ui/editor/PropertiesPanel.tsx`, `src/ui/editor/UnplannedTray.tsx`, `src/ui/editor/StatusBar.tsx`
- Modify: `src/ui/editor/Editor.tsx`, `src/ui/editor/GanttCanvas.tsx`
- Test: `tests/unit/ui/PropertiesPanel.test.tsx`, `tests/unit/ui/Toolbar.test.tsx`

**Interfaces:**
- Consumes: store, `cmd.*`, `edit.ts`, `repo.get/setViewSettings`, `fitToRange`, `autoSnap`, `PX_PER_DAY`, `ZOOM_MIN/MAX`.
- Produces : les composants ci-dessous ; raccourcis clavier globaux de l'éditeur.

Contenu (spec §5.4, §9.4) :
- **Toolbar** : Annuler, Rétablir (désactivés selon `canUndo`/`canRedo`) ; `+ Activité` (créée sans date, dans le groupe de la sélection, sélectionnée, panneau ouvert), `+ Jalon`, `+ Phase`, `+ Lot` (nom par défaut `Nouvelle phase` / `Nouveau lot`, puis édition) ; Regrouper par (Phase / Lot / Aucun) ; Échelle (Jour…Année) ; Zoom − / + (×0,8 / ×1,25, bornes 0,25–4) ; `Ajuster au projet` (`fitToRange` sur l'étendue des éléments datés, sinon bornes du projet, sinon 3 mois à partir d'aujourd'hui) ; `Aller à…` (saisie `jj.mm.aaaa`, recentre) ; `Aujourd'hui` ; Calage (Auto / Jour / Semaine / Mois / Aucun) ; `Calendrier…` (Task 13) ; `Exporter JSON`. Les réglages d'affichage sont enregistrés via `repo.setViewSettings` (hors historique).
- **Raccourcis** : `Ctrl+Z`, `Ctrl+Y` et `Ctrl+Maj+Z`, `Ctrl+D` (dupliquer la sélection), `Suppr` (supprimer ; `ConfirmDialog` si l'élément a des enfants, des dépendances ou est un jalon majeur), `Ctrl+S` (`flush`), `Échap` (désélection). Inactifs quand le focus est dans un champ de saisie.
- **PropertiesPanel** (élément sélectionné ; repliable) : Nom, Description, Type d'élément (activité / jalon, conversion avec confirmation), Début, Fin, Durée (j. ouvrés ; modifier la durée déplace la fin), « Date ferme » (case → `certainty`), précision et origine affichées en clair (ex. « Mois · déduite du texte »), Phase, Lot, Parent (activités sans parent du même groupe), Responsable, Statut (`À faire`, `En cours`, `Terminé`, `Bloqué`, `Annulé`), Priorité (`Haute`, `Moyenne`, `Basse`), Couleur, Jalon : Catégorie, Majeur, Forme ; Liens (ajout/suppression, refus des URL non http(s) avec message, ouverts en `target="_blank" rel="noopener noreferrer"`) ; Commentaires (ajout horodaté, suppression) ; Dépendances (Task 13) ; avertissements de l'élément. Chaque champ valide **au blur ou à Entrée** → une commande `cmd.updateItem` (une entrée d'historique par champ). Dates saisies en `jj.mm.aaaa`, invalides → message, aucune commande. Fin < début → message « La fin doit être après le début ».
- **Panneau projet** (aucune sélection) : nom du projet, description, début et fin globaux.
- **UnplannedTray** : liste des `unplanned` ; glisser un élément vers le canvas → `placeUndated` au jour sous le pointeur (calé), durée **5** j. ouvrés en échelle Jour/Semaine, **20** au-delà (la reprise d'une durée lue dans le texte arrive avec le Plan 2) ; jalon → `moveMilestone`.
- **StatusBar** : état de sauvegarde (`Enregistré`, `Modifications non enregistrées`, `Enregistrement…`, `Erreur d'enregistrement` + `Réessayer` + `Exporter une copie de secours`, `Modifié dans un autre onglet` + `Recharger`), nombre d'activités / jalons, nombre d'avertissements, échelle et zoom courants.

- [ ] **Step 1: Write the failing tests**

```tsx
it('modifier la durée déplace la fin en jours ouvrés', async () => {
  // store chargé avec A (22.03.2027–22.03.2027), sélection [A]
  // saisir 10 dans « Durée » + Entrée → fin affichée 06.04.2027 ; une seule entrée d'historique
});
it('refuse une URL javascript:', async () => { /* message « Seuls les liens http et https sont acceptés » ; aucun lien ajouté */ });
it('date invalide → pas de commande', async () => { /* « 31.02.2027 » → message, revision inchangée */ });
it('Ctrl+Z désactivé dans un champ texte', async () => { /* focus sur Nom, Ctrl+Z → aucun undo du store */ });
it('Ajuster au projet utilise l\'étendue des éléments datés', () => { /* zoom/échelle résultants = fitToRange(01.01.2027, 31.05.2027, largeur) */ });
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS (+ e2e de la Task 11).
- [ ] **Step 5: Commit** `git commit -m "feat(editor): barre d'outils, panneau de propriétés, bac non planifié, barre d'état"`

---

### Task 13: Calendrier du projet et dépendances fin → début

**Files:**
- Create: `src/ui/editor/CalendarDialog.tsx`
- Modify: `src/ui/editor/PropertiesPanel.tsx`, `src/ui/editor/GanttCanvas.tsx`
- Test: `tests/unit/ui/CalendarDialog.test.tsx`, `tests/unit/ui/dependencies.test.tsx`

**Interfaces:**
- Consumes: `cmd.updateCalendar`, `cmd.addDependency`, `cmd.deleteDependency`, `holidaysFor`, `nonWorkingWarning`.
- Produces: dialogue Calendrier ; section Dépendances du panneau.

Contenu :
- **CalendarDialog** : jeu de fériés (`Vaud` / `Aucun (week-ends seulement)`), jours de week-end (cases lun…dim), jours non ouvrés supplémentaires (date `jj.mm.aaaa` + libellé ; ajout / suppression) ; aperçu de la liste des fériés de l'année affichée ; `Appliquer` = **une** commande `cmd.updateCalendar`. Après application : les dates ne bougent pas, les durées affichées sont recalculées, et un message indique le nombre d'éléments qui tombent désormais sur un jour non ouvré.
- **Dépendances** (spec §4 : fin → début uniquement dans l'UI) : dans le panneau, liste « Précède » / « Suit » avec suppression ; `+ Ajouter un successeur` (liste déroulante des éléments, sauf lui-même) → `cmd.addDependency({ type: 'FS', origin: 'user' })` ; boucle → message `Cette dépendance créerait une boucle`. Dépendance non respectée : flèche rouge (déjà dans le layout) + avertissement dans le panneau des deux éléments « Commence avant la fin de « X » ». Aucune replanification automatique.

- [ ] **Step 1: Write the failing tests**

```tsx
it('passer à « Aucun » rend le lundi de Pâques ouvré', async () => {
  // A 22.03.2027 → 02.04.2027 : durée affichée 8 ; Calendrier → Aucun → Appliquer → durée 10 ; dates inchangées ; undo → 8
});
it('ajout d\'un jour de gel', async () => { /* calendrier Vaud, A 22.03–02.04.2027 : + 01.04.2027 « Gel MEP » → durée 8 → 7 */ });
it('dépendance : ajout, boucle refusée, suppression', async () => { /* A→B ajoutée ; B→A refusée avec message ; suppression A→B */ });
```

- [ ] **Step 2: Run** → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(editor): calendrier du projet et dépendances fin-début"`

---

### Task 14: Vérification finale et e2e de persistance

**Files:**
- Create: `tests/e2e/persistence.spec.ts`
- Modify: `README.md`

- [ ] **Step 1: Write the e2e test** : créer un projet avec 2 activités et 1 jalon ; attendre `Enregistré` ; exporter le JSON (intercepter le téléchargement) ; supprimer le projet ; importer le fichier → projet identique (noms, dates, durées) ; ouvrir le même projet dans un second onglet, le modifier, revenir au premier et modifier → barre d'état `Modifié dans un autre onglet` ; `Restaurer une version` crée un projet « (restauré …) ».
- [ ] **Step 2: Run** `npm run lint && npm test && npm run build && npm run test:e2e` → tout PASS.
- [ ] **Step 3: Vérification manuelle** sur `npm run preview` (Chrome et Edge) : glisser 20 barres successives sans saccade ; projet de 300 activités générées par un script de test **non livré** (`scripts/gen-big-project.ts`, hors bundle) → glisser fluide.
- [ ] **Step 4: README** : fonctionnement, où sont stockées les données, sauvegarde par export JSON, lancement local, tests, déploiement.
- [ ] **Step 5: Commit** `git commit -m "test: e2e persistance et documentation"`
