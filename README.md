# RoadMap Studio

Éditeur de roadmaps (Gantt, chronologie, vue exécutive) qui fonctionne entièrement dans le navigateur et se publie sur GitHub Pages.

- Conception : `docs/superpowers/specs/2026-12-06-roadmap-studio-design.md`
- Cahier des charges : `docs/cahier-des-charges.md`

## Développement

```bash
npm install
npm run dev        # http://localhost:5173/RoadMap/
npm test           # tests unitaires (vitest)
npm run build && npm run test:e2e   # tests de bout en bout (Playwright)
```

## Déploiement

Chaque push sur `main` lance le workflow `.github/workflows/deploy.yml` (lint, tests, build, e2e, publication).
Une seule fois : dans GitHub, *Settings → Pages → Build and deployment → Source* : **GitHub Actions**.
