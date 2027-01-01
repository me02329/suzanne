# ADR 0015 — Remplacer les données d'un profil en gardant la synchro

Décision du 1er janvier 2027, en complément de l'ADR 0005.

## Contexte

L'import d'une sauvegarde ne fait que compléter : une opération reconnue n'est jamais modifiée.
Un export corrigé hors de l'application (libellés, catégories, tags) n'avait donc aucun effet
dans son profil d'origine, et l'importer dans un nouveau profil obligeait à reconnecter la
banque. Restaurer une sauvegarde ne ramenait pas non plus à l'état exact d'une date.

## Décision

`POST /users/:id/replace/import.json` et `POST /users/:id/backups/:id/replace` : le fichier fait
foi. Dans une seule transaction SQL (`backend/src/lib/replaceProfile.ts`) : sauvegarde de l'état
actuel, effacement des données que l'export contient, import habituel, puis remise en place de
ce qu'il ne contient pas.

- **Adresse à part**, pas une option de l'import : un serveur plus ancien ignorerait l'option et
  fusionnerait en silence.
- **Fichier complet exigé** : un export partiel ou limité à une période est refusé, et une ligne
  illisible annule tout.
- **Synchro** : connexions et liens restent. Un compte est retrouvé par son uid, sinon par son
  nom et sa devise (`matchAccounts`, partagé avec l'écran qui l'annonce). Sans équivalent, le lien
  est détaché et signalé.
- **Reprise** : `last_sync_at` recule jusqu'à la dernière opération bancaire du fichier. Sinon,
  les opérations arrivées après l'export manqueraient pour toujours. Celles relues en trop
  sont reconnues à leur empreinte.
- **Corbeille et « ce n'est pas un doublon »** : conservés. Sans l'empreinte d'une opération
  supprimée, la synchro la ramènerait.
- **Verrou** : pas de remplacement pendant une synchro, ni l'inverse (`lib/bankLock.ts`).

## Conséquences

- Les saisies et corrections manuelles faites après l'export disparaissent du profil ; elles
  restent dans la sauvegarde créée juste avant, que « Revenir à cet état » remet en place.
- Le nom du profil et les réglages absents de l'export (heures de synchro, répartition cible) ne
  changent pas.
- Une opération supprimée définitivement de la corbeille peut revenir si la reprise de synchro
  remonte jusqu'à elle.
