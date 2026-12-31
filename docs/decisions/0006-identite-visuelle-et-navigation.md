# ADR 0006 — Identité visuelle « carnet de comptes » et navigation en 7 sections

- Date : 13 novembre 2026
- Statut : accepté

## Contexte

L'interface était un clone visuel d'une plateforme de trading (« Binance-inspired »), avec
21 entrées de menu, des formulaires au-dessus du contenu et une expérience mobile pauvre.

## Décision

- Identité papier/encre, un seul accent « surligneur », Fraunces / Instrument Sans /
  JetBrains Mono ; règles dans `docs/DESIGN.md` (contenu d'abord, une action principale par
  écran, ≤ 2 actions de ligne + menu ⋯, mobile prioritaire).
- 7 sections (Accueil, Opérations, Patrimoine, Planifier, Analyse, Assistant, Réglages) avec
  onglets ; chaque page garde son URL. Barre d'onglets mobile avec ajout rapide.

## Conséquences

Styles par page dans `styles/pages/` ; `global.css` en cours d'allègement. Contrôle de
débordement mobile automatisé (`tools/screenshots.mjs`).

## Révision — novembre 2026 : une question par section

Les sections ont été réorganisées autour d'une question chacune, pour que chaque
écran ait une place évidente :

| Section | Question | Onglets |
|---|---|---|
| Accueil | « Ça va ? » | Aperçu (avec la feuille de route), Alertes |
| Opérations | « Que s'est-il passé, et comment je le range ? » | Journal, À vérifier, Catégories, Règles, Tags |
| Comptes | « Où est mon argent ? » | Comptes, Placements, Prêts |
| Analyse | « Qu'est-ce que ça dit ? » (plusieurs comptes) | Statistiques, Patrimoine, Diversification, Santé |
| Planifier | « Qu'est-ce qui arrive, où je vais ? » | Budgets, Récurrents, Factures, Prévisions, Objectifs, Simulateur |
| Assistant | — | Assistant |
| Réglages | Configuration | Données (synchro bancaire, import, export, sauvegardes), Profils, Préférences |

Une fiche de compte reste dans Comptes même quand elle montre des analyses
propres à ce compte (performance, heatmap d'un PEA) : Analyse agrège plusieurs
comptes. Les URL ne changent pas (`/bank` mène à Données).

## Révision — 31 décembre 2026 : n'afficher que les pages qui servent

26 onglets étaient visibles en permanence, même sans placement ni prêt. Première
étape de l'issue n° 4 :

- Placements, Prêts et Partage ne sont dans le menu que si le profil s'en sert
  (`frontend/src/lib/features.ts`), si on l'a demandé, ou tant que la page est ouverte.
  Dans le doute (état non lu), tout reste affiché.
- Rien ne disparaît en silence : « Autres fonctions » à côté des onglets, page
  Réglages › Fonctions, et recherche des pages par nom ou mot courant
  (`frontend/src/lib/pages.ts`). Les URL ne changent pas.
- Le choix « Afficher » est un réglage de pilotage du profil (`kind: 'show'`, ADR 0014) :
  il suit le profil d'un appareil à l'autre et dans les sauvegardes.
- Pas de mode simple / expert : on ne saurait pas dans lequel se trouve ce qu'on
  cherche, et il y aurait deux interfaces à entretenir.

## Révision — 31 décembre 2026 : regrouper les vues d'un même sujet

Suite de l'issue n° 4 : 13 onglets pour un profil simple, 16 au plus.

| Section | Onglets (et leurs vues) |
|---|---|
| Accueil | Aperçu |
| Opérations | Journal, À vérifier, Classement (Catégories, Règles, Tags), Partage |
| Comptes | Comptes, Placements, Prêts |
| Planifier | Budgets, Échéances, Prévisions (Prochains mois, Simulateur), Objectifs |
| Analyse | Dépenses et épargne (Statistiques, Santé), Patrimoine (Évolution, Diversification) |
| Réglages | Données, Préférences (Général, Profils, Fonctions) |

- Une vue reste une page, avec son URL, son titre et sa place dans la recherche : le
  regroupement est un attribut de `navSections` (`group`), pas une fusion de code.
- Seuls Récurrents et Factures ont réellement fusionné, dans Échéances (`/schedule`). La
  question « montant fixe ou variable ? » est posée à l'ajout. `/recurring` et `/bills`
  redirigent vers la bonne liste ; les deux modèles de données ne changent pas.
- L'assistant et le guide s'ouvrent depuis l'en-tête de toute page, les alertes depuis
  l'accueil. La barre du bas porte les six sections, sans menu « Plus ».
- L'accueil commence par trois blocs : ce que je peux dépenser, ce qui arrive, ce que je
  dois regarder. L'ordre et les blocs masqués restent un réglage de pilotage (ADR 0014).
