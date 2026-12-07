# RoadMap Studio

Éditeur de roadmaps qui fonctionne entièrement dans le navigateur et se publie sur GitHub Pages. Aucun serveur, aucune clé d'API.

**Version actuelle (phase 1 complète : plans 1, 2 et 3)** : trois vues sur les mêmes données — Gantt, Chronologie, Exécutive (comité de pilotage, 16:9) — en thème Corporate ou Moderne, comparables côte à côte ; export PNG / SVG fidèle à l'écran et impression ; analyse d'un texte libre (compte rendu, planning) en phases, activités, jalons, dates, responsables, liens et dépendances explicites, avec grille de validation avant génération — sans jamais inventer de date ; réanalyse d'un texte pour compléter un projet existant (doublons signalés, fusion au choix) ; tableau de bord des projets, éditeur Gantt interactif (glisser, redimensionner, changer de phase ou de lot, panneau de propriétés, Annuler/Rétablir), durées en jours ouvrés avec le calendrier vaudois, dépendances fin → début, sauvegarde automatique, copies de secours, export/import JSON.

À venir (phase 2 du cahier des charges) : vues Par phases, Par lots et Stratégique, PDF multipage, dépendances avancées, plusieurs roadmaps par projet.

## Où sont mes données ?

Les projets sont enregistrés **dans le navigateur, sur cet appareil** (IndexedDB). Ils ne quittent jamais votre poste.

- Pour sauvegarder ou transférer un projet : bouton **Exporter** (tableau de bord) ou **Exporter JSON** (éditeur), puis **Importer** sur l'autre poste.
- Une copie de secours est conservée à chaque ouverture d'un projet et toutes les 10 minutes de travail (10 dernières). Tableau de bord → **Restaurer une version**.
- Vider les données du site dans le navigateur efface les projets : exportez-les avant.

## Utilisation rapide

- **Glisser** une barre : déplace l'activité en conservant sa durée en jours ouvrés. Maintenir **Alt** pour désactiver le calage.
- **Poignées** aux extrémités d'une barre sélectionnée : modifier le début ou la fin.
- **Glisser verticalement** : changer de phase ou de lot (selon « Regrouper »).
- **Échap** annule un glisser en cours. **Ctrl+Z / Ctrl+Y** : annuler / rétablir. **Ctrl+D** : dupliquer. **Suppr** : supprimer.
- Les éléments sans dates apparaissent dans **Non planifié** : glissez-les sur le calendrier.

## Développement

```bash
npm install
npm run dev        # http://localhost:5173/RoadMap/
npm test           # tests unitaires (vitest)
npm run lint
npm run build && npm run test:e2e   # tests de bout en bout (Playwright)
```

Si le téléchargement du navigateur de test est bloqué, Playwright peut utiliser un Chrome installé :
`PW_CHROMIUM_PATH=/usr/bin/google-chrome npm run test:e2e`.

## Déploiement

Chaque push sur `main` lance `.github/workflows/deploy.yml` : lint, tests, build, tests e2e, puis publication sur GitHub Pages.
À faire une seule fois dans GitHub : *Settings → Pages → Build and deployment → Source* : **GitHub Actions**.

## Documents

- Cahier des charges : `docs/cahier-des-charges.md`
- Conception : `docs/superpowers/specs/2026-12-06-roadmap-studio-design.md`
- Plan 1 : `docs/superpowers/plans/2026-12-07-plan1-socle-editeur-gantt.md`
- Plan 2 : `docs/superpowers/plans/2026-12-07-plan2-analyse-validation.md`
- Plan 3 : `docs/superpowers/plans/2026-12-07-plan3-vues-themes-exports.md`
