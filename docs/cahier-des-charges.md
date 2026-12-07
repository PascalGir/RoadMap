# ROADMAP STUDIO — CAHIER DES CHARGES DE DÉVELOPPEMENT

## 1. Vision du projet

Développer une application web appelée **RoadMap Studio**, permettant de transformer des informations saisies en texte libre en plusieurs RoadMaps professionnelles, interactives et entièrement modifiables.

L'application doit permettre de gérer des projets informatiques, des migrations, des releases, des plans de déploiement, des projets transverses et des feuilles de route stratégiques.

L'utilisateur fournit les éléments de son projet :
- Description générale.
- Activités.
- Phases.
- Dates de début et de fin.
- Périodes.
- Jalons.
- Livrables.
- Responsables.
- Dépendances.
- Liens externes.

L'application analyse les informations, les structure et génère plusieurs présentations graphiques différentes.

L'utilisateur choisit ensuite sa présentation, modifie directement les éléments sur le diagramme, sauvegarde son projet et exporte le résultat.

**Objectif central : obtenir un véritable outil de création et d'édition de RoadMaps, et non un simple générateur d'images.**

## 2. Deux modes graphiques

L'application doit proposer deux univers visuels distincts, accessibles à tout moment.

### Mode Corporate

Destiné aux présentations professionnelles, aux responsables de projets, aux directions et aux comités de pilotage.

Caractéristiques :
- Design sobre et élégant.
- Fond clair.
- Palette de couleurs maîtrisée.
- Typographie professionnelle.
- Barres et jalons clairement identifiables.
- Informations hiérarchisées.
- Peu d'éléments décoratifs.
- Excellente lisibilité.
- Présentation adaptée aux exports PDF et PowerPoint (via SVG ou image).

### Mode Moderne

Destiné aux présentations graphiques et aux ateliers de travail.

Caractéristiques :
- Design dynamique.
- Couleurs plus expressives.
- Blocs arrondis.
- Phases représentées visuellement.
- Jalons mis en évidence.
- Cartes et éléments graphiques.
- Possibilité d'utiliser des pictogrammes.
- Présentation plus visuelle et attractive.

Les deux modes doivent utiliser exactement les mêmes données.

Changer de thème ne doit jamais modifier le contenu ou la structure du projet.

L'utilisateur doit pouvoir changer de thème à tout moment.

## 3. Génération de plusieurs représentations

Pour chaque projet, proposer au minimum six modèles.

1. Gantt : activités, durées, chevauchements, jalons et dépendances.
2. Chronologie : frise horizontale avec événements et dates importantes.
3. RoadMap par phases : regroupement par étapes du projet.
4. RoadMap par lots : plusieurs domaines de travail parallèles.
5. RoadMap stratégique : vision mensuelle, trimestrielle ou semestrielle.
6. RoadMap exécutive : présentation synthétique destinée à la direction.

Chaque modèle doit être disponible en mode Corporate et Moderne.

L'utilisateur doit pouvoir comparer les différentes propositions avant de sélectionner son modèle.

Une modification apportée dans une représentation doit être répercutée dans toutes les autres.

## 4. Éditeur graphique avancé — FONCTIONNALITÉ PRIORITAIRE

Développer un véritable éditeur graphique interactif.

L'utilisateur doit pouvoir manipuler les éléments directement sur la RoadMap.

### 4.1 Déplacement des activités

- Glisser une activité horizontalement pour modifier sa date de début.
- Glisser une activité verticalement pour la déplacer vers un autre lot ou une autre catégorie.
- Conserver sa durée lors d'un déplacement horizontal.
- Afficher visuellement les nouvelles dates pendant le déplacement.
- Prévoir un système d'alignement automatique sur les jours, semaines ou mois.
- Permettre de désactiver l'alignement automatique pour les ajustements fins.

### 4.2 Modification des durées

- Redimensionner une barre depuis son extrémité gauche ou droite.
- Modifier la date de début ou de fin.
- Afficher les dates pendant le redimensionnement.
- Recalculer automatiquement la durée.
- Vérifier la cohérence des dates.

### 4.3 Manipulation des jalons

- Déplacer un jalon directement sur la frise.
- Modifier sa date par glisser-déposer.
- Modifier son libellé.
- Changer sa catégorie.
- Modifier sa couleur et son apparence.
- Associer un lien ou une documentation.

Les jalons doivent avoir une représentation graphique distincte des activités.

### 4.4 Création et suppression

Prévoir :
- Ajouter une activité.
- Ajouter une sous-activité.
- Ajouter une phase.
- Ajouter un lot.
- Ajouter un jalon.
- Dupliquer un élément.
- Supprimer un élément.
- Déplacer un élément vers un autre groupe.

### 4.5 Dépendances

Permettre de créer des relations entre les activités.

Types de dépendances :
- Fin vers début.
- Début vers début.
- Fin vers fin.
- Début vers fin.

Afficher graphiquement les dépendances sur les diagrammes qui les supportent.

Prévoir la détection des incohérences et des cycles de dépendances.

### 4.6 Sélection et modification

Au clic sur un élément, ouvrir un panneau latéral de propriétés permettant de modifier :
- Nom.
- Description.
- Date de début.
- Date de fin.
- Durée.
- Responsable.
- Statut.
- Priorité.
- Catégorie.
- Couleur.
- Liens.
- Commentaires.

Le panneau latéral ne doit pas remplacer la manipulation directe : il constitue une seconde méthode d'édition.

### 4.7 Historique des modifications

Prévoir :
- Annuler (Undo).
- Rétablir (Redo).
- Sauvegarde automatique.
- Confirmation avant suppression d'éléments importants.
- Indication des modifications non encore sauvegardées.

## 5. Échelle temporelle

L'utilisateur doit pouvoir choisir :
- Jour.
- Semaine.
- Mois.
- Trimestre.
- Semestre.
- Année.

Prévoir :
- Zoom avant.
- Zoom arrière.
- Déplacement horizontal dans le calendrier.
- Ajustement automatique à l'ensemble du projet.
- Navigation vers une date.
- Affichage de la date du jour lorsque pertinent.

## 6. Analyse intelligente du texte

L'utilisateur saisit un texte libre.

Exemple :

« Le projet SAGA 25.4 comprend une phase de préparation en janvier 2027. Les développements PIC sont prévus en février et mars. Les tests de non-régression auront lieu en avril. La validation métier est attendue fin avril. La mise en production est prévue en mai 2027. »

L'application doit extraire :
- Le nom du projet.
- Les phases.
- Les activités.
- Les dates.
- Les périodes.
- Les jalons.
- Les livrables.
- Les responsables.
- Les liens.
- Les dépendances explicitement identifiables.

Avant de générer les RoadMaps, présenter une grille de validation permettant de corriger les données extraites.

Règles :
- Ne jamais inventer une date.
- Signaler les dates imprécises.
- Distinguer une date ferme d'une estimation.
- Ne pas déduire une dépendance sans justification.
- Conserver les informations originales.
- Signaler les contradictions.
- Autoriser les activités sans date précise.

La première version doit disposer d'un moteur d'analyse local sans clé API obligatoire.

Prévoir une architecture permettant d'intégrer ultérieurement un moteur IA.

## 7. Gestion des données

Définir une structure de données centrale indépendante de la représentation graphique.

Chaque activité doit notamment disposer de :
- Identifiant unique.
- Nom.
- Description.
- Type.
- Date de début.
- Date de fin.
- Durée.
- Groupe ou phase.
- Responsable.
- Statut.
- Priorité.
- Couleur.
- Dépendances.
- Liens.
- Commentaires.

Chaque jalon doit disposer de :
- Identifiant unique.
- Nom.
- Description.
- Date.
- Catégorie.
- Responsable.
- Statut.
- Couleur.
- Liens.

Les données doivent être communes à toutes les représentations graphiques.

Ne jamais stocker séparément une version des activités pour chaque modèle graphique.

Les préférences d'affichage et les données du projet doivent être distinctes.

## 8. Gestion des projets

Prévoir un tableau de bord comprenant :
- Créer un projet.
- Ouvrir un projet.
- Modifier le nom.
- Dupliquer.
- Archiver.
- Supprimer.
- Importer.
- Exporter.

Prévoir plusieurs RoadMaps pour un même projet.

Exemple :
- RoadMap globale.
- RoadMap technique.
- RoadMap métier.
- RoadMap déploiement.

Permettre de créer plusieurs variantes visuelles à partir des mêmes données.

## 9. Exportation

Prévoir les exports suivants :

PNG :
- Haute résolution.
- Fond personnalisable.
- Qualité adaptée aux présentations.

SVG :
- Format vectoriel.
- Conservation des textes et éléments graphiques.
- Réutilisation dans d'autres outils.

PDF :
- Format A4, A3 et personnalisable.
- Portrait ou paysage.
- Gestion multipage.
- Adaptation automatique du contenu.
- Bonne lisibilité des dates et libellés.

JSON :
- Export intégral des données.
- Configuration graphique.
- Paramètres.
- Liens.
- Informations de projet.
- Possibilité de réimporter et de reprendre les modifications.

Prévoir une fonction d'impression.

L'export doit reproduire fidèlement le modèle graphique sélectionné.

## 10. Technologies

Application statique compatible GitHub Pages.

Stack recommandée :
- React.
- TypeScript.
- Vite.
- CSS moderne.
- Bibliothèque de diagrammes adaptée au Gantt et aux interactions.
- IndexedDB pour les sauvegardes locales.
- JSON pour les échanges.
- GitHub Actions pour le déploiement.

Étudier les bibliothèques existantes pour le drag-and-drop, les diagrammes temporels et l'export.

Ne pas réinventer inutilement les fonctionnalités déjà disponibles dans des bibliothèques fiables.

L'application doit fonctionner sans backend obligatoire.

Ne jamais placer une clé API secrète dans le code publié sur GitHub Pages.

## 11. Ergonomie générale

Interface organisée autour de quatre espaces :

1. Tableau de bord.
2. Saisie et analyse du projet.
3. Validation des informations.
4. Éditeur de RoadMap.

Dans l'éditeur, prévoir :
- Une barre d'outils supérieure.
- Une navigation entre les modèles.
- Un sélecteur Corporate / Moderne.
- Une zone centrale de travail.
- Un panneau de propriétés.
- Une barre d'état.
- Les fonctions Undo / Redo.
- Les fonctions Sauvegarder / Exporter.

Interface responsive avec priorité à l'utilisation sur ordinateur.

## 12. Sécurité et fiabilité

- Vérifier la validité des dates.
- Éviter les pertes de données.
- Gérer les erreurs de sauvegarde.
- Vérifier les imports JSON.
- Prévoir une confirmation avant suppression.
- Gérer les chevauchements.
- Vérifier les dépendances circulaires.
- Prévoir des tests automatisés des fonctionnalités principales.

Les manipulations doivent être fluides, précises et prévisibles.

## 13. Plan de développement

### Phase 1 — MVP fonctionnel

Développer :
- Interface générale.
- Tableau de bord.
- Saisie du texte.
- Analyse locale.
- Validation des informations.
- Trois représentations graphiques.
- Deux thèmes visuels.
- Édition avancée par glisser-déposer.
- Modification des dates et durées.
- Gestion des jalons.
- Sauvegarde IndexedDB.
- Export PNG, SVG et JSON.

### Phase 2 — Version avancée

Ajouter :
- Les six représentations.
- Gestion complète des dépendances.
- Édition des groupes et lots.
- Undo / Redo.
- Zoom temporel.
- Export PDF multipage.
- Personnalisation avancée.
- Plusieurs RoadMaps par projet.
- Duplication et comparaison des modèles.

### Phase 3 — Intelligence et évolutions

Ajouter :
- Analyse IA du texte.
- Suggestions d'organisation.
- Détection des incohérences.
- Suggestions de jalons manquants.
- Génération de variantes de planning.
- Import de données provenant de fichiers.

## 14. Consignes de développement

Développer une application réellement fonctionnelle.

Ne pas produire uniquement une maquette.

Ne pas utiliser de données fictives comme substitut aux fonctionnalités demandées.

Tous les boutons doivent être opérationnels.

Toutes les modifications doivent être persistantes.

Toutes les vues doivent partager la même source de données.

Le drag-and-drop doit être réellement opérationnel, et pas simplement simulé.

Commencer par présenter l'architecture technique et le modèle de données.

Ensuite développer progressivement les fonctionnalités, tester les interactions et vérifier le fonctionnement sur GitHub Pages.

Privilégier la qualité de l'éditeur graphique, la fiabilité des sauvegardes et la facilité de modification.

**Résultat attendu : un outil professionnel qui transforme un texte en plusieurs RoadMaps, permet de choisir librement leur apparence et offre une édition graphique directe, complète et intuitive.**