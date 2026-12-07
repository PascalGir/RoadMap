# RoadMap Studio — Plan 3 : Chronologie, Exécutive, thème Moderne, exports — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Compléter la phase 1 : deux nouvelles vues éditables (Chronologie, Exécutive) sur les mêmes données que le Gantt, le thème Moderne à côté du Corporate pour les trois vues, la comparaison des vues, l'export SVG/PNG fidèle à l'écran et l'impression ; puis une galerie des 3 vues × 2 thèmes soumise à Pascal (spec §8.4).

**Architecture:** Même chaîne que le Gantt : `layoutXxx(projet, réglages, échelle, calendrier, thème, plage, aujourd'hui) → Scene` (pure), rendue par `SceneSvg`. Les thèmes sont des jetons (`ThemeTokens`) ; changer de thème ne touche jamais aux données. Les exports réutilisent exactement `layout` + `SceneSvg` en mode non interactif.

**Tech Stack:** inchangée (React, TypeScript, Vite, zustand, vitest, Playwright). `react-dom/server` (`renderToStaticMarkup`) pour l'export SVG ; canvas natif pour le PNG.

**Spec:** `docs/superpowers/specs/2026-12-06-roadmap-studio-design.md` — §8.2 (Chronologie), §8.3 (Exécutive), §8.4 (thèmes), §10 (export, impression), §4 (vignettes et bascule par onglets).

## Global Constraints

- Contraintes des Plans 1 et 2 inchangées.
- Les trois vues et les deux thèmes lisent **le même** `Project` ; aucune donnée propre à une vue ou un thème (CDC §7).
- Le thème choisi s'applique aux trois vues du projet ; il fait partie des réglages d'affichage (hors historique).
- Toute modification faite dans une vue passe par les commandes du store (une commande par geste, Annuler/Rétablir valables).
- Export = même `layout` + même `SceneSvg` que l'écran, sans poignées ni sélection, **tout le diagramme** (pas seulement la partie visible).
- PNG : échelle ×2 ou ×3, fond blanc / transparent / couleur ; SVG : textes conservés en `<text>`, police de repli `system-ui, sans-serif`.
- Couleurs de texte sur barres : contraste AA (≥ 4,5:1) dans les deux thèmes.
- Vue Exécutive pensée pour une diapositive 16:9 (largeur de référence 1600 px).

## Review Focus

1. **Projet vide ou sans aucune date** → chaque vue affiche un message (« Aucun élément daté… ») au lieu d'un SVG vide ou cassé ; l'export est désactivé. (Test : Task 2 et 3, `projet sans date`.)
2. **Libellés longs ou très nombreux jalons le même mois** → la Chronologie alterne les niveaux sans superposer deux libellés. (Test : Task 2, `pas de chevauchement`.)
3. **Plage de plusieurs années** → la vue Exécutive reste lisible (graduations trimestre/année) et tient dans 1600 px. (Test : Task 3, `plage longue`.)
4. **Caractères spéciaux dans les noms** (`<`, `&`, guillemets, émojis) → SVG exporté valide (parse XML sans erreur). (Test : Task 5, `SVG valide`.)
5. **Glisser une bande de phase contenant une activité de précision « mois »** → la précision est conservée si le décalage est un multiple de mois, sinon passe au jour, comme dans le Gantt (spec §6). (Test : Task 4, `décalage d'une phase`.)

---

## File Structure

```
src/view/themes/modern.ts          jetons du thème Moderne
src/view/themes/index.ts           getTheme(name), contraste
src/view/scene.ts                  + formes 'axis', 'band', 'phaseBand', 'label', 'event'
src/view/render/SceneSvg.tsx       + rendu des nouvelles formes, cartes (Moderne)
src/view/timeline/layoutTimeline.ts
src/view/executive/layoutExecutive.ts
src/view/viewLayout.ts             layoutFor(view, …) : choisit la fonction de layout
src/export/exportSvg.ts            sceneToSvgString(scene, theme, background)
src/export/exportPng.ts            svgToPngBlob(svg, scale, background)
src/ui/editor/ViewTabs.tsx         onglets Gantt / Chronologie / Exécutive
src/ui/editor/CompareViews.tsx     vignettes 3 vues × 2 thèmes
src/ui/editor/ExportDialog.tsx     SVG / PNG / JSON, échelle, fond
src/ui/editor/interaction/useDragController.ts  + déplacement d'une bande de phase
src/state/store.ts                 + setActiveView (hors historique)
src/styles.css                     + @media print
scripts/render-gallery.tsx         galerie statique (hors bundle) → docs/maquettes/index.html
```

---

### Task 1: Thème Moderne et sélecteur de thème

**Files:** Create `src/view/themes/modern.ts`, `src/view/themes/index.ts` · Modify `src/view/themes/tokens.ts`, `src/view/render/SceneSvg.tsx`, `src/view/gantt/layoutGantt.ts`, `src/ui/editor/Toolbar.tsx`, `src/ui/editor/Editor.tsx` · Test `tests/unit/view/themes.test.ts`

**Interfaces — Produces:**
- `ThemeTokens` + `milestoneStyle: 'shape' | 'card'`, `laneStyle: 'stripes' | 'plain'`, `categoryIcons: Record<string, string>` (pictogrammes par catégorie de jalon, ex. `livraison: '📦'`, `mep: '🚀'`, `validation: '✔'`, `décision: '⚖'`, `comité: '👥'`) — Corporate : `'shape'`, `'stripes'`, `{}`.
- `modernTheme: ThemeTokens` : couleurs vives par phase, `barRadius: 9`, `barHeight: 22`, `rowHeight: 38`, `milestoneStyle: 'card'`, pictogrammes actifs.
- `getTheme(name: 'corporate' | 'modern'): ThemeTokens` ; `contrastRatio(fg: string, bg: string): number` ; `readableTextOn(bg: string): '#ffffff' | '#1d2433'`.
- Le Gantt colore une activité sans couleur propre par la couleur de sa phase, sinon par `phasePalette[ordre du groupe % n]` ; le texte sur la barre utilise `readableTextOn`.
- Toolbar : sélecteur « Thème » (Corporate / Moderne) ; le choix est enregistré pour les trois vues du projet.

- [ ] **Step 1: Write the failing tests**

```ts
it('contraste AA du texte sur les palettes des deux thèmes', () => {
  for (const t of [getTheme('corporate'), getTheme('modern')]) {
    for (const c of [...t.phasePalette, t.colors.bar, t.colors.milestone]) expect(contrastRatio(readableTextOn(c), c)).toBeGreaterThanOrEqual(4.5);
  }
});
it('changer de thème ne change pas la géométrie temporelle', () => {
  // même projet, même échelle : les x des barres sont identiques en corporate et modern ; seuls h/couleurs changent
});
it('couleur de phase par défaut', () => { /* activité sans couleur dans la 2e phase → phasePalette[1] */ });
it('carte de jalon et pictogramme en Moderne', () => { /* SceneSvg modern : jalon catégorie « livraison » → <rect class="ms-card"> + texte « 📦 » ; corporate → pas de carte */ });
```

- [ ] **Step 2: Run** `npx vitest run tests/unit/view/themes.test.ts` → FAIL. — [ ] **Step 3: Implement.** — [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `git commit -m "feat(view): thème Moderne et sélecteur de thème"`

---

### Task 2: Vue Chronologie

**Files:** Create `src/view/timeline/layoutTimeline.ts` · Modify `src/view/scene.ts`, `src/view/render/SceneSvg.tsx` · Test `tests/unit/view/layoutTimeline.test.ts`

**Interfaces — Produces:**
- Nouvelles formes : `{ kind: 'axis'; y: number; x1: number; x2: number }`, `{ kind: 'band'; x: number; w: number; y: number; h: number; label: string; alt: boolean }`, `{ kind: 'event'; id: ID; x: number; y: number; axisY: number; label: string; dateLabel: string; color: string; isMilestone: boolean; highlight: boolean; estimated: boolean; handles: Handle[] }`, `{ kind: 'segment'; id: ID; x: number; w: number; y: number; h: number; label: string; color: string; estimated: boolean; handles: Handle[] }`.
- `layoutTimeline(p, s, ts, cal, theme, range, today): { scene: Scene; empty: boolean }`

Règles (spec §8.2) : un axe horizontal au milieu ; bandes de périodes alternées (mois si la plage ≤ 9 mois, sinon trimestres) avec libellé ; jalons et activités courtes (≤ 10 jours ouvrés) en **événements** placés alternativement au-dessus/au-dessous de l'axe sur des niveaux ; un événement passe au niveau suivant tant que sa boîte de libellé (largeur estimée `label.length × fontSize × 0,6 + 16`) chevauche celle d'un événement déjà placé du même côté ; activités longues en **segments** sous l'axe, empilés sans chevauchement ; échéances dans les 30 jours après `today` : `highlight: true` ; `handles: ['move-x']` pour événements et segments (pas de redimensionnement dans cette vue) ; éléments sans date ignorés ; `empty: true` si aucun élément daté.

- [ ] **Step 1: Write the failing tests**

```ts
it('projet sans date', () => { /* empty true, aucune forme event/segment */ });
it('alternance et pas de chevauchement', () => {
  // 8 jalons du 03.05 au 07.05.2027 aux noms longs « Jalon numéro N très long »
  // → pour chaque paire du même côté (y < axisY ou y > axisY), les boîtes [x - w/2, x + w/2] × [y - 10, y + 10] ne se recouvrent pas
});
it('activité longue en segment, courte en événement', () => { /* 01.02–31.03 → segment ; 05.04–09.04 → event */ });
it('échéance proche mise en évidence', () => { /* today 2027-04-20, jalon 2027-05-10 → highlight true ; jalon 2027-07-01 → false */ });
it('bandes : mois si ≤ 9 mois, trimestres au-delà', () => {});
```

- [ ] **Step 2–4:** RED → implement (layout + rendu `axis`, `band`, `event` avec trait vertical vers l'axe et étiquette date, `segment`) → GREEN.
- [ ] **Step 5: Commit** `git commit -m "feat(view): vue Chronologie"`

---

### Task 3: Vue Exécutive

**Files:** Create `src/view/executive/layoutExecutive.ts`, `src/view/viewLayout.ts` · Modify `src/view/scene.ts`, `src/view/render/SceneSvg.tsx` · Test `tests/unit/view/layoutExecutive.test.ts`

**Interfaces — Produces:**
- Forme `{ kind: 'phaseBand'; id: ID; x: number; w: number; y: number; h: number; label: string; dates: string; color: string; handles: Handle[] }` (l'id est celui du **groupe** ; « Projet » = `'__project__'`, sans poignée).
- `layoutExecutive(p, s, cal, theme, today, width = 1600): { scene: Scene; empty: boolean; scale: TimeScale }` — échelle propre : `fitToRange(min, max, width - 2 × 48)` ; hauteur ≈ largeur × 9/16 (minimum, peut grandir).
- `layoutFor(view: 'gantt' | 'timeline' | 'executive', …): { scene; empty; rows?; unplanned?; scale }` (point d'entrée unique pour l'éditeur, les vignettes et l'export).

Règles (spec §8.3) : une bande par phase (ordre des phases), étendue = min début / max fin de ses éléments datés (sous-activités comprises) ; sans aucune phase datée → par lot ; sans lot → une bande « Projet » ; libellé de bande + dates `jj.mm – jj.mm.aaaa` ; **jalons majeurs uniquement**, sur une ligne dédiée au-dessus des bandes, avec leur date en clair ; ligne « aujourd'hui » si dans la plage ; graduations trimestre ou année selon l'étendue ; légende minimale (« ◆ jalon majeur », « | aujourd'hui ») ; poignées : bandes `['move-x']`, jalons `['move-x']`.

- [ ] **Step 1: Write the failing tests**

```ts
it('bandes par phase et jalons majeurs seulement', () => { /* phases P1 (01.02–31.03), P2 (01.04–31.05) ; jalon majeur MEP 31.05 ; jalon non majeur → absent */ });
it('repli : lots puis « Projet »', () => {});
it('projet sans date', () => {});
it('plage longue', () => { /* 2027-01-01 → 2029-12-31 : scene.width ≤ 1600, graduations « T » ou années, pas de jour */ });
```

- [ ] **Step 2–4:** RED → implement → GREEN.
- [ ] **Step 5: Commit** `git commit -m "feat(view): vue Exécutive"`

---

### Task 4: Onglets de vues, édition dans les nouvelles vues, comparaison

**Files:** Create `src/ui/editor/ViewTabs.tsx`, `src/ui/editor/CompareViews.tsx` · Modify `src/ui/editor/Editor.tsx`, `src/ui/editor/interaction/useDragController.ts`, `src/state/store.ts` · Test `tests/unit/ui/useDragController.test.ts` (ajouts), `tests/unit/ui/views.test.tsx`

**Interfaces — Produces:**
- `store.setActiveView(view: ViewKind): void` — modifie `project.roadmaps[0].activeView` **sans entrée d'historique**, incrémente `revision` (donc enregistré).
- Contrôleur de glisser : accepte aussi un id de **groupe** (bande de phase) : l'aperçu décale tous les éléments datés du groupe de `dd` jours avec les règles `moveActivity` / `moveMilestone` (calage du réglage courant) ; au relâchement **une** commande `cmd.batch('Décaler la phase', …)` ; si plus de 20 éléments, l'éditeur demande confirmation avant d'appliquer.
- Onglets « Gantt · Chronologie · Exécutive » (l'onglet actif est restauré à l'ouverture) ; dans Chronologie et Exécutive : glisser horizontal (événements, segments, jalons, bandes), clic → panneau, Suppr/Ctrl+D/Ctrl+Z comme dans le Gantt ; pas de bac « Non planifié » (message « N éléments sans date — à planifier dans le Gantt »).
- Bouton « Comparer les vues » → dialogue avec 6 vignettes (3 vues × 2 thèmes, `SceneSvg` non interactif mis à l'échelle) ; cliquer sur une vignette choisit vue + thème. Après « Générer les RoadMaps » (Plan 2), l'éditeur s'ouvre avec ce dialogue (`#/projet/:id?choisir=1`).

- [ ] **Step 1: Write the failing tests**

```ts
it("décalage d'une phase", () => {
  // phase P avec A (avril 2027, précision mois) et M (jalon 30.04.2027, jour) ; glisser la bande de +30 jours en calage mois
  // → 1 commande ; A : mai 2027, précision mois conservée ; M : déplacé au jour ouvré le plus proche du 30.05 + règles §6
  // même glisser de +3 jours en calage jour → A précision 'day', durée ouvrée conservée
});
it('setActiveView n’entre pas dans l’historique', () => { /* setActiveView('timeline') → canUndo false, revision +1 */ });
```
```tsx
it('onglets et comparaison', async () => {
  // éditeur ouvert sur un projet A.1 → clic « Chronologie » → svg contient des formes data-kind="event" ;
  // « Comparer les vues » → 6 vignettes ; clic « Exécutive · Moderne » → onglet Exécutive actif, thème Moderne enregistré
});
```

- [ ] **Step 2–4:** RED → implement → GREEN.
- [ ] **Step 5: Commit** `git commit -m "feat(editor): onglets de vues, édition et comparaison"`

---

### Task 5: Export SVG et PNG

**Files:** Create `src/export/exportSvg.ts`, `src/export/exportPng.ts`, `src/ui/editor/ExportDialog.tsx` · Modify `src/ui/editor/Toolbar.tsx`, `src/ui/editor/Editor.tsx` · Test `tests/unit/export/exportSvg.test.tsx`, `tests/e2e/export.spec.ts`

**Interfaces — Produces:**
- `sceneToSvgString(scene: Scene, theme: ThemeTokens, background: string | 'transparent'): string` — `renderToStaticMarkup(<SceneSvg interactive={false} selection={[]} … />)`, préfixé de `<?xml version="1.0" encoding="UTF-8"?>`, attributs `width`/`height`/`viewBox` = scène entière, fond selon `background`, police avec repli.
- `svgToPngBlob(svg: string, scale: 2 | 3, background: string | 'transparent'): Promise<Blob>` (Image + canvas, `toBlob('image/png')`).
- `ExportDialog` : format (SVG, PNG, JSON), échelle PNG (×2, ×3), fond (blanc, transparent, couleur), nom de fichier `<projet>-<vue>.svg|png` ; « Exporter » remplace « Exporter JSON » dans la barre d'outils ; désactivé avec message si la vue est vide.

- [ ] **Step 1: Write the failing tests**

```ts
it('SVG valide, complet et sans poignées', () => {
  // projet avec un nom « R&D <pilote> "2027" 🚀 » → new DOMParser().parseFromString(svg, 'image/svg+xml') sans <parsererror>
  // aucun data-handle ; width = scene.width ; contient le texte « R&D <pilote> » (échappé) ; fond transparent → pas de rect de fond plein
});
```
```ts
// e2e : exporter le Gantt en PNG ×2 → fichier dont les 8 premiers octets sont la signature PNG et dont la largeur = 2 × largeur de la scène
// exporter en SVG → le fichier contient « <svg » et le nom d'une activité
```

- [ ] **Step 2–4:** RED → implement → GREEN.
- [ ] **Step 5: Commit** `git commit -m "feat(export): export SVG et PNG"`

---

### Task 6: Impression

**Files:** Modify `src/styles.css`, `src/ui/editor/Toolbar.tsx`, `src/ui/editor/Editor.tsx` · Test `tests/e2e/print.spec.ts`

Contenu : bouton « Imprimer » → `window.print()` ; feuille `@media print` (`@page { size: landscape; margin: 10mm }`) : masque en-tête, barre d'outils, panneau, bac, barre d'état, colonne des libellés reste visible pour le Gantt ; le SVG de la vue est mis à l'échelle pour tenir en largeur (`width: 100%; height: auto`) ; titre du projet et date d'impression en haut.

- [ ] **Step 1: Write the failing test** — e2e : `page.emulateMedia({ media: 'print' })` → `.toolbar`, `.panel`, `.statusbar` invisibles ; `svg` visible et ≤ largeur de page ; en-tête d'impression contenant le nom du projet visible.
- [ ] **Step 2–4:** RED → implement → GREEN.
- [ ] **Step 5: Commit** `git commit -m "feat: impression de la vue courante"`

---

### Task 7: Galerie des vues pour validation

**Files:** Create `scripts/render-gallery.tsx` · Output `docs/maquettes/index.html` · Modify `package.json` (script `gallery`)

Contenu : script exécuté avec `vite-node` (hors bundle, aucune dépendance ajoutée à l'application) : analyse l'exemple A.1 + quelques éléments (lots, responsables, un jalon proche), applique `applyAnalysis`, puis rend les 3 vues × 2 thèmes via `layoutFor` + `sceneToSvgString` dans une page HTML autonome (titres, une section par vue). La page est publiée comme artifact privé pour que Pascal choisisse les ajustements de style (spec §8.4).

- [ ] **Step 1:** `npm run gallery` → `docs/maquettes/index.html` contient 6 `<svg` et les noms « Migration technique », « Mise en production ».
- [ ] **Step 2: Commit** `git commit -m "docs: galerie des vues et thèmes"`
