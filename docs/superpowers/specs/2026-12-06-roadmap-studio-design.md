# RoadMap Studio — Document de conception (Phase 1)

Date : 2026-12-06 · Dépôt : `PascalGir/RoadMap` · Statut : validé par Pascal le 2026-12-07

Ce document complète le cahier des charges « RoadMap Studio — Cahier des charges de développement » (ci-après **CDC**, copie dans `docs/cahier-des-charges.md`). Il ne le répète pas : il fixe les décisions d'architecture, le modèle de données et le périmètre exact de la phase 1. En cas de conflit, ce document l'emporte pour la phase 1.

Légende : **[Décidé]** = choisi avec Pascal · **[Proposé]** = choix du concepteur, modifiable · **[Builder]** = laissé au développeur.

---

## 1. Intention

Un **éditeur** de roadmaps (pas un générateur d'images) pour des projets informatiques : migrations, releases, plans de déploiement, projets transverses. On colle un texte (compte rendu, planning), l'application en extrait une structure, l'utilisateur la valide, puis travaille directement sur le diagramme. Les roadmaps servent notamment en comité de pilotage : les exports doivent être propres et fidèles.

### Objectifs
- Passer d'un texte libre à une roadmap exploitable en quelques minutes.
- Manipulation directe fluide et prévisible (glisser, redimensionner, déplacer entre lots).
- Une seule source de données pour toutes les vues et les deux thèmes.
- Aucune perte de données : sauvegarde auto, export/import JSON fiable.
- 100 % statique, hébergé sur GitHub Pages, sans backend ni clé API.

### Non-objectifs (phase 1)
- Multi-utilisateur, partage en ligne, synchronisation entre appareils.
- Analyse par IA (l'architecture la prévoit, rien n'est branché).
- Export PDF multipage (phase 2), vues Par phases / Par lots / Stratégique (phase 2).

### Anti-objectifs (ce qui serait un échec même si « ça marche »)
- **Une date inventée.** Toute date affichée vient de l'utilisateur ou d'un passage précis du texte, et son origine est visible.
- Un glisser-déposer simulé ou approximatif (sauts, dates qui ne correspondent pas à la position).
- Des vues qui divergent (une donnée modifiée dans une vue et pas dans l'autre).
- Un export qui ne ressemble pas à l'écran.
- Des boutons inopérants, des données fictives.

## 2. Contraintes

- Application statique, GitHub Pages, déploiement GitHub Actions. **[Décidé — CDC]**
- React + TypeScript + Vite, IndexedDB, JSON. **[Décidé — CDC]**
- Aucune clé API secrète dans le code publié. **[Décidé — CDC]**
- Priorité ordinateur (≥ 1280 px) ; tablette et mobile en consultation correcte, l'édition fine n'y est pas exigée en phase 1. **[Proposé]**
- Interface en français. Dates au format suisse/français (jj.mm.aaaa à l'affichage), semaines ISO, semaine commençant le lundi. **[Proposé]**
- Navigateurs : dernières versions de Chrome, Edge, Firefox (Edge est vraisemblablement le navigateur professionnel). **[Proposé]**

## 3. Approches envisagées

| | Approche | Pour | Contre |
|---|---|---|---|
| **A** | **Moteur de rendu SVG unique, maison**, + bibliothèques pour le générique (dates, historique, stockage, export) | Un seul moteur pour 6 vues × 2 thèmes ; export SVG/PNG = écran ; drag & drop maîtrisé (y compris entre lots) | Plus de code initial pour le Gantt |
| B | Bibliothèque Gantt existante + rendu maison pour les autres vues | Gantt rapide | Deux moteurs, deux thèmes, exports hétérogènes ; licences (GPL / commerciales) ; mode Moderne et déplacement entre lots bridés |
| C | Moteur canvas (type Konva) | Très fluide à grande échelle | Export SVG vectoriel difficile (exigé par le CDC) ; textes moins nets |

**Choix : A** **[Décidé]** — l'éditeur et la fidélité des exports sont au cœur du CDC ; seul un moteur unique les garantit sur toutes les vues et les deux thèmes. On n'écrit sur mesure que ce qui fait la valeur de l'outil.

## 4. Périmètre de la phase 1

Reprend la phase 1 du CDC, avec ces précisions **[Décidé]** :

- **Trois vues : Gantt, Chronologie, Exécutive.**
- **Annuler / Rétablir dès la phase 1** (avancé depuis la phase 2) : toute modification passe par l'historique central.
- Deux thèmes : Corporate et Moderne, sur les trois vues.
- Tableau de bord : créer, ouvrir, renommer, dupliquer, archiver, supprimer, importer, exporter.
- Saisie du texte → analyse locale → grille de validation → génération.
- Édition directe : déplacement horizontal et vertical, redimensionnement, jalons, création / duplication / suppression, panneau de propriétés.
- Échelles Jour / Semaine / Mois / Trimestre / Semestre / Année, zoom, défilement, « ajuster au projet », « aller à une date », date du jour. **[Proposé]** (le CDC place le zoom en phase 2 ; il est indispensable pour éditer, on l'inclut.)
- Sauvegarde IndexedDB automatique ; export PNG, SVG, JSON ; import JSON ; impression navigateur de la vue courante.
- Dépendances : **modèle complet, détection de cycles, affichage dans le Gantt, création/suppression simple (fin→début uniquement dans l'UI)**. Les 4 types et la gestion avancée (décalage, replanification) restent en phase 2. **[Proposé]**
- Lots / phases : création, renommage, couleur, réordonnancement simple ; l'édition avancée des groupes reste en phase 2.

Hors phase 1 : vues 3, 4, 5 ; PDF multipage ; plusieurs roadmaps par projet **dans l'UI** (le modèle de données le supporte déjà) ; comparaison côte à côte des modèles (en phase 1 : vignettes de prévisualisation des 3 vues et bascule par onglets).

## 5. Architecture

### 5.1 Couches

```
┌──────────────────────────── UI (React) ─────────────────────────────┐
│ Tableau de bord │ Saisie │ Validation │ Éditeur (barre d'outils,    │
│                 │        │            │ onglets vues, canvas SVG,   │
│                 │        │            │ panneau propriétés, état)   │
└───────┬─────────────────────────────────────────────┬───────────────┘
        │ commandes                                   │ lecture
┌───────▼──────────────┐   ┌──────────────────────────▼──────────────┐
│ Store + historique   │   │ Moteur de vues                          │
│ (commandes → patches)│──▶│ layout(projet, réglages vue) → scène    │
└───────┬──────────────┘   │ renderer(scène, thème) → SVG            │
        │                  │ interactions (drag, resize, sélection)  │
┌───────▼──────────────┐   └─────────────────────────────────────────┘
│ Persistance          │   ┌─────────────────────────────────────────┐
│ IndexedDB, JSON,     │   │ Analyse : interface Analyzer            │
│ migrations de schéma │   │ LocalRuleAnalyzer (phase 1), IA (ph. 3) │
└──────────────────────┘   └─────────────────────────────────────────┘
        ┌─────────────────────────────────────────────┐
        │ Domaine pur (sans React) : modèle, dates,   │
        │ échelle temporelle, dépendances, validation │
        └─────────────────────────────────────────────┘
```

Règle : le **domaine** et l'**analyse** sont du TypeScript pur, sans dépendance à React ni au DOM, testés unitairement.

### 5.2 Bibliothèques **[Proposé]**

| Besoin | Choix | Raison |
|---|---|---|
| Dates | `date-fns` (+ locale `fr`) | Fonctions pures, arbres-secouables, locale FR |
| État | `zustand` | Simple, hors arbre React, sélecteurs fins |
| Historique | `immer` (`produceWithPatches`) | Chaque commande produit patches + patches inverses → Undo/Redo exact |
| IndexedDB | `idb` | Petite surcouche à promesses |
| Validation import | `zod` | Schéma JSON vérifié + messages d'erreur |
| Routage | `react-router` en **HashRouter** | Pas de 404 sur GitHub Pages |
| UI de base | composants accessibles headless (ex. Radix) **[Builder]** | Dialogues, menus, popovers |
| Tests | `vitest` (+ Testing Library), `playwright` (e2e drag & drop) | |
| PNG | sérialisation du SVG → `canvas` → `toBlob` | Pas de dépendance lourde ; polices intégrées |

Le drag & drop sur le diagramme est fait **avec les Pointer Events natifs** (capture du pointeur), pas avec une bibliothèque de drag de listes : on a besoin d'une conversion position ↔ date exacte que ces bibliothèques ne fournissent pas. Une bibliothèque (ex. `dnd-kit`) peut servir pour les listes ailleurs (ordre des lots, grille de validation) **[Builder]**.

### 5.3 Moteur de vues

Chaque vue = une fonction **`layout(project, viewSettings, scale) → Scene`** pure, puis un renderer commun.

- `Scene` = liste de formes positionnées et typées (`bar`, `milestone`, `phaseBand`, `label`, `link`, `gridLine`, `todayLine`, `dependencyArrow`, `lane`), chacune portant l'`id` de l'élément du modèle qu'elle représente et les poignées d'interaction autorisées (`move-x`, `move-y`, `resize-start`, `resize-end`).
- Le **renderer** dessine la scène en SVG en appliquant les **jetons du thème** (couleurs, rayons, typographie, épaisseurs, pictogrammes). Changer de thème = changer de jetons, jamais de données. Le thème peut aussi changer des paramètres de mise en page (hauteur de ligne, espacements) via les jetons.
- L'**échelle temporelle** (`TimeScale`) est un objet du domaine : `dateToX`, `xToDate`, graduations par unité, calage (`snap`). Utilisée par toutes les vues et par les interactions.
- Grandes scènes : virtualisation verticale des lignes au-delà d'environ 200 lignes **[Builder]**. Cible : 300 activités restent fluides (60 i/s pendant un glisser).

### 5.4 Interactions (éditeur)

- **Aperçu puis commande unique** : pendant un glisser, seule une copie d'aperçu est déplacée (dates affichées dans une bulle) ; au relâchement, **une seule commande** est envoyée au store → une seule entrée d'historique, une seule sauvegarde.
- Calage par défaut selon l'échelle (jour en vue Jour/Semaine, semaine en Mois, mois au-delà) ; **touche Alt maintenue = sans calage** ; un sélecteur de calage dans la barre d'outils. **[Proposé]**
- Glisser horizontal = déplacer en conservant la durée en jours ouvrés (§6.0) ; glisser vertical (Gantt) = changer de lot/catégorie selon le regroupement actif ; poignées aux extrémités = redimensionner ; une barre ne peut pas finir avant de commencer (durée minimale = 1 jour).
- Échap annule le glisser en cours. Clic = sélection + ouverture du panneau ; double-clic sur un libellé = édition en place. Suppr = supprimer (avec confirmation si l'élément a des enfants, des dépendances ou est un jalon majeur).
- Raccourcis : Ctrl+Z / Ctrl+Y (et Ctrl+Maj+Z), Ctrl+D dupliquer, Ctrl+S forcer la sauvegarde.
- Le panneau de propriétés et le diagramme émettent les mêmes commandes.

### 5.5 Store, commandes et historique

- Le store tient **le projet ouvert** + l'état d'UI (sélection, vue active, zoom).
- Toute modification de données passe par `dispatch(command)` ; une commande = fonction `(draft: Project) => void` exécutée par `produceWithPatches`. Pile Undo/Redo en mémoire, limite 200 entrées, vidée à la fermeture du projet. **[Proposé]**
- Les **réglages d'affichage** (thème, échelle, zoom, vue active) ne sont **pas** dans l'historique et sont stockés à part (CDC §7). **[Proposé]**
- Les commandes valident leurs effets (dates cohérentes, pas de cycle) et refusent avec un message plutôt que d'enregistrer un état invalide.

### 5.6 Persistance

- Base IndexedDB `roadmap-studio`, stores : `projects` (un document par projet), `settings` (préférences globales), `snapshots` (filet de sécurité).
- **Sauvegarde automatique** 800 ms après la dernière commande et à la fermeture de l'onglet (`visibilitychange`). Indicateur dans la barre d'état : « Enregistré », « Modifications non enregistrées », « Erreur d'enregistrement » (avec bouton Réessayer et proposition d'export JSON de secours).
- **Snapshots** : une copie du projet à l'ouverture et toutes les 10 minutes de travail, 10 dernières conservées par projet, restaurables depuis le tableau de bord. **[Proposé]** (protège contre une mauvaise manipulation au-delà de l'historique en mémoire)
- Demande de stockage persistant (`navigator.storage.persist()`) au premier lancement.
- Message clair dans l'interface : les données vivent **dans ce navigateur, sur cet appareil** ; l'export JSON est le moyen de sauvegarde et de transfert.
- **Schéma versionné** (`schemaVersion`) avec fonctions de migration ; l'import JSON passe par `zod` puis les migrations ; un import invalide est refusé avec la liste des erreurs, sans rien écraser. Import d'un projet existant (même id) → proposé en tant que copie.

### 5.7 Déploiement

- Vite `base: '/RoadMap/'` ; workflow GitHub Actions : install → lint → tests unitaires → build → publication Pages sur push vers `main`. Les tests e2e tournent dans le même workflow sur le build. **[Proposé]**

## 6. Modèle de données

TypeScript, toutes dates **civiles** `YYYY-MM-DD` (pas d'heure, pas de fuseau). La durée est **calculée**, jamais stockée (le panneau l'affiche et la rend éditable : modifier la durée déplace la fin).

### 6.0 Durées en jours ouvrés **[Décidé]**

- Toute durée s'exprime en **jours ouvrés**, **début et fin inclus** (une activité du lundi 05.04 au vendredi 16.04 sans férié = 10 jours). Durée minimale : 1 jour ouvré.
- **Calendrier par projet** (`Project.calendar`) : jours de week-end (défaut samedi + dimanche), jeu de jours fériés, jours non ouvrés supplémentaires saisis à la main (fermetures, gel des MEP…).
- Jeux de fériés en phase 1 **[Proposé]** : **Vaud (défaut)** — 1er janvier, 2 janvier, Vendredi saint, lundi de Pâques, Ascension, lundi de Pentecôte, 1er août, lundi du Jeûne fédéral, 25 décembre (fêtes mobiles calculées depuis Pâques ; liste à vérifier contre la source officielle cantonale au moment du développement) ; **Aucun** (week-ends seulement).
- **Déplacement horizontal** : la durée **en jours ouvrés** est conservée ; la barre peut donc s'allonger ou se raccourcir à l'écran si elle traverse un week-end ou un férié. La bulle affiche dates + « 10 j. ouvrés ».
- **Calage** : un début posé sur un jour non ouvré passe au jour ouvré suivant ; une fin posée sur un jour non ouvré recule au jour ouvré précédent ; un jalon va au jour ouvré le plus proche. Avec Alt (sans calage), le jour non ouvré est accepté et l'élément porte un avertissement « tombe sur un jour non ouvré ».
- **Durées relatives du texte** : « deux semaines » = 10 jours ouvrés, « un mois » = du même quantième au mois suivant moins un jour, puis ajusté aux jours ouvrés **[Proposé]**.
- Les dates imprécises (mois, trimestre…) restent des périodes calendaires ; leur durée affichée est le nombre de jours ouvrés qu'elles contiennent.
- Le Gantt grise les week-ends et fériés (en échelle Jour et Semaine) ; changer de calendrier ne déplace aucune date, mais recalcule les durées affichées et signale les éléments qui tombent désormais sur un jour non ouvré.
- Tout le calcul vit dans un module de domaine `WorkCalendar` (`isWorkingDay`, `addWorkingDays`, `workingDaysBetween`, `nextWorkingDay`, `prevWorkingDay`), testé unitairement, utilisé par l'échelle temporelle, les commandes, l'analyseur et le panneau.

```ts
type ID = string;          // UUID v4
type ISODate = string;     // 'YYYY-MM-DD'

/** Une date et ce qu'on sait d'elle. */
interface DateValue {
  date: ISODate;                           // début de la période (= le jour si precision 'day')
  rangeEnd?: ISODate;                      // fin de la période si precision ≠ 'day'
  precision: 'day' | 'week' | 'month_part' | 'month' | 'quarter' | 'semester' | 'year';
                                           // month_part = début / mi / fin de mois
  certainty: 'firm' | 'estimated';         // ferme vs estimation (CDC §6)
  origin: 'user' | 'text' | 'inferred';    // saisie, lue dans le texte, déduite (cf. §7.3)
  sourceRef?: SourceRef;                   // passage du texte d'origine
}

interface SourceText { id: ID; text: string; analyzedAt: string; analyzerId: string }
interface SourceRef { sourceId: ID; start: number; end: number; excerpt: string } // positions dans SourceText.text

interface Link { id: ID; url: string; label?: string }  // http(s) uniquement
interface Comment { id: ID; text: string; createdAt: string }

type Status = 'todo' | 'in_progress' | 'done' | 'blocked' | 'cancelled';
type Priority = 'high' | 'medium' | 'low';

interface Group {                 // phases et lots sont deux axes indépendants
  id: ID;
  axis: 'phase' | 'lot';
  name: string;
  color?: string;
  order: number;
}

interface Activity {
  id: ID; kind: 'activity';
  name: string; description?: string; type?: string;
  start: DateValue | null;        // null autorisé : activité non planifiée (CDC §6)
  end: DateValue | null;
  phaseId?: ID; lotId?: ID;
  parentId?: ID;                  // sous-activité (1 niveau en phase 1)
  owner?: string; status?: Status; priority?: Priority;
  color?: string;
  links: Link[]; comments: Comment[];
  order: number;                  // ordre dans son groupe
  sourceRef?: SourceRef;
}

interface Milestone {
  id: ID; kind: 'milestone';
  name: string; description?: string;
  date: DateValue | null;
  category?: string;              // ex. validation, décision, livraison, MEP
  major: boolean;                 // apparaît dans la vue Exécutive
  phaseId?: ID; lotId?: ID;
  owner?: string; status?: Status;
  color?: string; shape?: 'diamond' | 'flag' | 'star' | 'circle';
  links: Link[]; comments: Comment[];
  order: number;
  sourceRef?: SourceRef;
}

interface Dependency {
  id: ID; fromId: ID; toId: ID;   // activités ou jalons
  type: 'FS' | 'SS' | 'FF' | 'SF';
  origin: 'user' | 'text';
  sourceRef?: SourceRef;
}

interface Project {
  schemaVersion: 1;
  id: ID; name: string; description?: string;
  startDate?: ISODate; endDate?: ISODate;   // bornes globales saisies
  calendar: {
    weekendDays: number[];                  // 0 = dimanche … 6 = samedi ; défaut [6, 0]
    holidaySet: 'vd' | 'none';
    extraNonWorkingDays: { date: ISODate; label?: string }[];
  };
  archived: boolean;
  createdAt: string; updatedAt: string;
  sources: SourceText[];                    // textes d'origine conservés (CDC §6), un par analyse
  groups: Group[];
  items: (Activity | Milestone)[];
  dependencies: Dependency[];
  roadmaps: Roadmap[];                      // ≥ 1 ; une seule exposée dans l'UI en phase 1
}

/** Une roadmap = une configuration de présentation, sans données propres. */
interface Roadmap {
  id: ID; name: string;                     // ex. « Globale », « Technique »
  filter?: { phaseIds?: ID[]; lotIds?: ID[]; majorOnly?: boolean };
  activeView: ViewKind;
}

type ViewKind = 'gantt' | 'timeline' | 'executive'
              | 'phases' | 'lots' | 'strategic';  // 3 derniers : phase 2

/** Réglages d'affichage — stockés à part (store `settings`, clé projet+roadmap+vue). */
interface ViewSettings {
  theme: 'corporate' | 'modern';
  scale: 'day' | 'week' | 'month' | 'quarter' | 'semester' | 'year';
  zoom: number; scrollDate?: ISODate;
  groupBy: 'phase' | 'lot' | 'none';
  visibleFields: { owner: boolean; status: boolean; dates: boolean; links: boolean };
  snap: 'auto' | 'day' | 'week' | 'month' | 'off';
  primaryColor?: string;
}
```

Règles d'intégrité (vérifiées par les commandes et à l'import) :
- `end.date ≥ start.date` ; une activité avec une seule borne connue est affichée comme non planifiée **ou** avec un marqueur de borne ouverte (voir §8.1).
- Toute référence (`phaseId`, `lotId`, `parentId`, `fromId`, `toId`) pointe vers un élément existant ; supprimer un groupe demande où déplacer ses éléments.
- Pas de cycle dans les dépendances (détection par parcours en profondeur avant ajout).
- Une dépendance non respectée (ex. FS dont la cible commence avant la fin de la source) est **signalée** (flèche rouge + avertissement), jamais corrigée automatiquement en phase 1.

Une date dont `precision` n'est pas `day` couvre toute sa période (ex. « avril 2027 » = 01.04 → 30.04). Une activité commence au `date` de son début et finit au `rangeEnd` de sa fin. Un jalon imprécis est placé **à la fin de sa période** (lecture « au plus tard ») avec un crochet discret montrant la période. Style « estimé » (hachures ou bord pointillé) si `certainty = 'estimated'`.

Effet d'un déplacement ou redimensionnement sur une `DateValue` **[Proposé]** :
- `origin` devient `'user'` ; `sourceRef` est **conservé** (on garde la trace du texte d'origine).
- `certainty` n'est **jamais** modifiée par un glisser : seul l'utilisateur la change, dans le panneau (case « date ferme »). Une estimation déplacée reste une estimation.
- `precision` est conservée si le déplacement est un multiple entier de cette précision (ex. glisser un élément « avril » calé au mois vers « mai ») ; sinon elle devient `'day'`.
- Ces règles valent aussi pour les déplacements groupés (bande de phase en vue Exécutive).

## 7. Analyse du texte

### 7.1 Interface (prête pour l'IA)

```ts
interface Analyzer {
  id: string;                                // 'local-rules', plus tard 'llm-…'
  analyze(text: string, ctx: { projectStart?: ISODate; projectEnd?: ISODate; today: ISODate })
    : Promise<AnalysisResult>;
}
interface AnalysisResult {
  projectName?: Extracted<string>;
  groups: Extracted<Group>[];
  items: Extracted<Activity | Milestone>[];
  dependencies: Extracted<Dependency>[];
  issues: Issue[];                           // manques, ambiguïtés, contradictions
}
interface Extracted<T> { value: T; confidence: 'high' | 'medium' | 'low'; sourceRef: SourceRef; notes?: string[] }
interface Issue { kind: 'missing_date' | 'imprecise_date' | 'inferred_year' | 'ambiguous' | 'contradiction' | 'unresolved_reference';
                  message: string; sourceRef?: SourceRef; itemIndex?: number }
```

Un futur analyseur IA renverra la même structure ; la grille de validation ne change pas. Une éventuelle clé API sera saisie par l'utilisateur et stockée localement, jamais dans le code.

### 7.2 Moteur local à règles (phase 1)

Pipeline : normalisation → découpage en phrases (et puces / lignes de liste) → repérage des expressions temporelles → repérage des entités → assemblage → contrôles.

**Expressions temporelles reconnues (français)** — chacune produit un intervalle + précision + certitude :
- Dates complètes : `15.04.2027`, `15/04/2027`, `15 avril 2027`, `2027-04-15`, `le 15 avril`.
- Mois / périodes : `en avril 2027`, `en février et mars`, `de février à mars`, `entre février et avril`, `durant le mois de janvier`, `courant mai`.
- Bornes floues : `début / mi- / fin avril` (début = 1–10, mi = 11–20, fin = 21–fin du mois ; précision `month_part`, certitude `estimated`).
- Trimestres / semestres / années : `T2 2027`, `Q2`, `2e trimestre`, `S1 2027`, `premier semestre`, `en 2027`.
- Semaines : `semaine 14`, `sem. 14`, `KW14`, `S14`. **`S1` / `S2` = semestre** ; `S` + nombre ≥ 3 = semaine ISO. **[Proposé]**
- Durées relatives : `pendant deux semaines`, `sur 3 mois`, `dans la foulée`, `ensuite`, `après la MEP`.
- Marqueurs d'incertitude → `estimated` : envisagé, environ, vers, estimé, probablement, si possible, à confirmer, TBD, ainsi que toute borne floue (début/mi/fin). « Prévu », « planifié », « aura lieu » sont neutres : ils décrivent un planning, pas une incertitude → `firm` à la précision exprimée **[Proposé]**.
- Durées relatives : les dates ne sont calculées que si l'ancrage est **précis au jour** ; sinon la durée est conservée en note et les dates restent vides (issue `missing_date`).

**Entités** :
- **Jalon** seulement si : (a) mot-clé explicite — jalon, milestone, go/no-go, validation, décision, comité, livraison, mise en production / MEP, bascule, recette finale, signature, lancement — **et** (b) un repère temporel ponctuel ou une période courte (≤ 1 mois, ex. « fin avril »). Une simple mention (« on parlera de la MEP ») n'en fait pas un jalon (CDC « ne pas transformer une simple mention en jalon »). Une MEP « en mai 2027 » devient un jalon de précision `month` + issue `imprecise_date`.
- **Phase** : mots phase, étape, lot (→ axe `lot`), chantier ; ou en-tête de liste/titre.
- **Activité** : toute autre phrase portant un verbe d'action ou un nom d'activité (tests, développements, migration, préparation, formation…) associée à un repère temporel ; sans repère → activité non planifiée + issue `missing_date`.
- **Responsable** : `responsable :`, `porté par`, `piloté par`, `(resp. X)`, `@X`.
- **Statut / priorité** : mots-clés (terminé, en cours, bloqué, à faire ; prioritaire, urgent, P1/P2/P3 → high/medium/low).
- **Liens** : toute URL `http(s)://…` (y compris JIRA, Confluence, SharePoint) rattachée à l'élément de la même phrase, sinon au projet ; conservée telle quelle, cliquable.
- **Dépendances** : uniquement sur formulation explicite (« après », « une fois … terminé », « dépend de », « suite à », « avant ») **et** si les deux éléments sont identifiés sans ambiguïté ; sinon issue `unresolved_reference`. Jamais déduites de la seule succession chronologique (CDC « ne pas déduire une dépendance sans justification »).
- **Nom du projet** : « Le projet X », « projet de X », titre de première ligne ; sinon champ vide à saisir.

### 7.3 Ne jamais inventer une date — cas limites **[Proposé]**

- **Année absente** (« les tests auront lieu en avril » après « janvier 2027 ») : l'année est reprise du contexte le plus proche dans le texte, `origin: 'inferred'`, issue `inferred_year` visible dans la grille. Sans aucune année dans le texte ni bornes de projet : date laissée vide + issue.
- **Durée relative** (« suivi post-production pendant deux semaines ») : si l'ancrage est identifié **et précis au jour**, dates calculées avec `origin: 'inferred'`, `certainty: 'estimated'`, et la note « calculé à partir de … ». Sinon : durée conservée en note, dates vides.
- **Contradictions** (même élément avec deux dates, fin avant début, élément hors des bornes de projet) : les deux valeurs sont conservées dans `notes`, la première retenue, issue `contradiction`.
- Rien n'est jamais ajouté sans `sourceRef` vers le texte.

### 7.4 Grille de validation

Tableau éditable, une ligne par élément extrait : type (activité / jalon / phase / lot), nom, début, fin, précision, certitude, phase, lot, responsable, statut, liens, **extrait du texte** (survol = surlignage dans le texte source affiché à côté), **alertes**. Actions : modifier toute cellule, changer de type, fusionner deux lignes, supprimer, ajouter, accepter toutes les dates déduites. Les éléments sans date sont autorisés. Un résumé en tête : « 12 éléments, 3 dates déduites, 1 contradiction ». Le bouton « Générer les RoadMaps » reste actif même avec des alertes (elles restent visibles ensuite dans le panneau de l'élément).

Jeu de tests de l'analyseur : au minimum les deux exemples du CDC (migration ; SAGA 25.4) avec résultat attendu exact, plus ~30 phrases couvrant chaque règle ci-dessus et les cas pièges (mentions sans jalon, dates contradictoires, absence d'année).

## 8. Vues de la phase 1

Chaque vue existe en Corporate et Moderne ; une vignette de chaque vue est proposée après génération pour choisir, puis on bascule par onglets à tout moment.

### 8.1 Gantt (vue de travail principale)
- Colonne gauche : arborescence (groupe → activités → sous-activités), redimensionnable, colonnes optionnelles (responsable, statut, dates).
- Zone droite : barres d'activités, losanges (ou forme choisie) pour les jalons, flèches de dépendances, ligne du jour, en-têtes de graduation sur deux niveaux (ex. mois / semaines).
- Regroupement par phase, par lot ou aucun ; glisser vertical = changer de groupe dans l'axe actif.
- Barre « estimée » visuellement distincte d'une barre « ferme ».
- **Activités non planifiées** : bac « Non planifié » en bas de la colonne gauche ; glisser un élément du bac vers le calendrier lui donne des dates (durée par défaut = 5 jours ouvrés en échelle Jour/Semaine, 20 au-delà ; si l'élément a une durée en note, celle-ci est utilisée).
- Une activité parente affiche l'étendue de ses sous-activités (barre récapitulative non déplaçable directement en phase 1 ; ses enfants si).

### 8.2 Chronologie (frise)
- Axe horizontal unique, bandes de périodes (mois ou trimestres selon l'étendue).
- Jalons et activités datées en « événements » au-dessus / au-dessous de l'axe, positions alternées pour éviter les chevauchements ; activités longues en segments le long de l'axe.
- Échéances proches (≤ 30 jours après aujourd'hui) mises en évidence.
- Édition : glisser un événement horizontalement change sa date ; clic → panneau.

### 8.3 Exécutive (comité de pilotage)
- Grandes phases en bandes (étendue = min/max de leurs éléments), jalons **majeurs** uniquement, dates clés en clair, aujourd'hui, légende minimale. Format pensé pour une diapositive 16:9.
- Sans phase définie : regroupement par lot ; sans lot : une bande « Projet ».
- Édition : glisser un jalon ; glisser une bande de phase **décale tous ses éléments** (une commande, avec aperçu et confirmation si > 20 éléments) **[Proposé]** ; clic → panneau. Basculer « majeur » depuis le panneau.

### 8.4 Thèmes
- **Corporate** : fond blanc, palette sobre (bleu marine / gris / une couleur d'accent), police système sans empattement (ex. Inter embarquée), barres rectangulaires à coins légers, peu d'ombres.
- **Moderne** : couleurs vives par phase, blocs arrondis, cartes pour les jalons, pictogrammes optionnels par catégorie de jalon.
- Palettes accessibles (contraste AA pour le texte sur les barres). Le détail graphique est **[Builder]**. Les thèmes sont des jetons séparés du rendu : on développe d'abord avec un thème Corporate provisoire, puis une maquette des 3 vues × 2 thèmes est présentée à Pascal (page publiée) ; les styles définitifs sont finalisés en dernier, sans bloquer le reste.

## 9. Écrans

1. **Tableau de bord** : cartes projets (nom, dates, date de modif, vignette), filtres actifs/archivés, actions (ouvrir, renommer, dupliquer, archiver, supprimer avec confirmation, exporter JSON), boutons « Nouveau projet » et « Importer ». Lien « Restaurer une version » (snapshots).
2. **Saisie** : nom, dates de début/fin globales (facultatives), grande zone de texte, « Analyser mon projet ». Possibilité de **passer l'analyse** et de partir d'un projet vide.
3. **Validation** : texte source à gauche, grille à droite (§7.4), « Générer les RoadMaps ».
4. **Éditeur** : barre d'outils (Undo/Redo, ajout activité/jalon/phase/lot, échelle, zoom, ajuster, aller à la date, calage, thème Corporate/Moderne, export, impression), onglets des vues, zone de travail, panneau de propriétés à droite (repliable), barre d'état (état de sauvegarde, nombre d'éléments, alertes). Réanalyser un nouveau texte dans un projet existant **ajoute** les éléments après validation, sans écraser l'existant ; le texte est ajouté à `sources`. Dans la grille, un élément dont le nom normalisé correspond à un élément existant est signalé « doublon possible » avec les actions *ajouter quand même* / *fusionner avec l'existant* (la fusion ne remplace que les champs vides de l'existant, sauf choix explicite) **[Proposé]**.

## 10. Export et impression

- **SVG** : le SVG de la vue courante, styles en ligne, polices incorporées (sous-ensemble) ou textes conservés en `<text>` avec repli sur police système ; **tout le diagramme**, pas seulement la partie visible.
- **PNG** : à partir du même SVG, échelle ×2 ou ×3, fond blanc / transparent / couleur.
- **JSON** : `{ format: 'roadmap-studio', schemaVersion, exportedAt, project, settings }` — réimportable (§5.6).
- **Impression** : feuille de style d'impression de la vue courante (paysage par défaut) ; le PDF propre multipage reste en phase 2.
- Fidélité : export = rendu du même `layout` + `renderer` que l'écran, sans éléments d'interface (poignées, sélection).

## 11. Qualité et tests

- Unitaires (vitest) : calendrier ouvré (fériés vaudois 2026–2030 dont Pâques, Pentecôte, Jeûne fédéral ; ajout/comptage de jours ouvrés), échelle temporelle (date↔x, calage, toutes unités), commandes + Undo/Redo, intégrité / cycles, migrations, validation d'import, **analyseur** (jeu de tests §7.4), layouts (snapshots de scènes).
- E2E (playwright) sur le build : créer un projet depuis le texte d'exemple, valider, glisser une barre de 10 jours ouvrés par-dessus un week-end et un férié (ex. lundi de Pâques) → dates et durée attendues, redimensionner, déplacer vers un autre lot, Undo/Redo, recharger la page → données présentes, export/import JSON aller-retour identique.
- Accessibilité de base : tout ce qui se fait au glisser est aussi faisable au panneau (clavier).
- Erreurs : aucune exception silencieuse ; erreurs de sauvegarde visibles ; un « error boundary » proposant l'export de secours.

## 12. Ce qui est laissé au développeur

- Structure exacte des dossiers et découpage des composants.
- Bibliothèque de composants UI headless, icônes.
- Détails graphiques des thèmes (dans le cadre du §8.4, maquette à valider).
- Stratégie de virtualisation et optimisations de rendu.
- Formulations exactes des messages d'alerte.
- Ordre de livraison interne, à condition que chaque étape soit utilisable (ordre suggéré : domaine + échelle → store/historique/persistance → Gantt éditable → panneau → tableau de bord → analyse + validation → Chronologie → Exécutive → thèmes → exports → déploiement, le déploiement Pages étant mis en place dès le début pour tester en conditions réelles).

## Annexe A — Résultats attendus de l'analyseur sur les exemples du CDC

Ces deux cas sont les tests d'acceptation de l'analyseur et le point de départ des tests e2e. « Déduite » = `origin: 'inferred'` + issue `inferred_year`.

### A.1 Exemple « migration »

> Le projet de migration débute en janvier 2027. La phase de préparation se déroule durant le mois de janvier. La migration technique est prévue en février et mars. Les tests de non-régression auront lieu en avril. Un jalon de validation métier est prévu fin avril. La mise en production est planifiée en mai 2027. Le suivi post-production se poursuivra pendant deux semaines.

| Élément | Type | Début | Fin | Précision | Certitude | Alertes |
|---|---|---|---|---|---|---|
| Nom du projet : « Migration » | — | | | | | confiance moyenne |
| Début de projet proposé : 01.01.2027 | bornes projet | 01.01.2027 | | month | firm | à confirmer dans la grille |
| Préparation | groupe `phase` + activité dans ce groupe | 01.01.2027 | 31.01.2027 | month | firm | année déduite |
| Migration technique | activité | 01.02.2027 | 31.03.2027 | month | firm | année déduite |
| Tests de non-régression | activité | 01.04.2027 | 30.04.2027 | month | firm | année déduite |
| Validation métier | jalon (mot « jalon » + « validation »), placé au 30.04.2027 | 21.04.2027 | 30.04.2027 | month_part | estimated | année déduite |
| Mise en production | jalon (« mise en production »), placé au 31.05.2027 | 01.05.2027 | 31.05.2027 | month | firm | `imprecise_date` |
| Suivi post-production | activité **non planifiée**, note « 2 semaines (10 j. ouvrés) après la mise en production » ; une fois posée sur le Gantt, elle prend 10 jours ouvrés | — | — | | | `missing_date` (ancrage imprécis) |

Dépendances : **aucune** (pas de formulation explicite). Jalons majeurs par défaut : Validation métier, Mise en production.

### A.2 Exemple « SAGA 25.4 »

> Le projet SAGA 25.4 comprend une phase de préparation en janvier 2027. Les développements PIC sont prévus en février et mars. Les tests de non-régression auront lieu en avril. La validation métier est attendue fin avril. La mise en production est prévue en mai 2027.

| Élément | Type | Début | Fin | Précision | Certitude | Alertes |
|---|---|---|---|---|---|---|
| Nom du projet : « SAGA 25.4 » | — | | | | | |
| Préparation | groupe `phase` + activité | 01.01.2027 | 31.01.2027 | month | firm | |
| Développements PIC | activité | 01.02.2027 | 31.03.2027 | month | firm | année déduite |
| Tests de non-régression | activité | 01.04.2027 | 30.04.2027 | month | firm | année déduite |
| Validation métier | jalon (« validation » + période courte), placé au 30.04.2027 | 21.04.2027 | 30.04.2027 | month_part | estimated | année déduite |
| Mise en production | jalon, placé au 31.05.2027 | 01.05.2027 | 31.05.2027 | month | firm | `imprecise_date` |

Dépendances : aucune. Note : « 25.4 » est un numéro de version, pas une date — l'analyseur ne doit pas le lire comme le 25 avril (règle : une date jour.mois sans année n'est reconnue qu'avec un mot de contexte « le », « au », « du », « dès » ou un jour de semaine) **[Proposé]**.
