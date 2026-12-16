# ADR 0013 — Vérifier les données avant de retirer le profil source

Décision du 16 décembre 2026, en complément de l’ADR 0012.

## Contexte

Deux appareils peuvent contenir une opération de même UID dont le montant a été corrigé sur un seul appareil. L’import habituel réutilise l’opération existante. Le décompte des éléments et la comparaison des UID laissaient alors passer la divergence.

## Décision

Le client demande la vérification du contenu avec `verify: true` sur `POST /profiles/import`. La création ou la reprise du profil, la fusion et sa vérification partagent une transaction SQL. La vérification compare les empreintes SHA-256 des éléments exportés après traduction des références locales en UID. Elle tient compte des occurrences identiques et des pièces jointes. Les données supplémentaires de la destination restent autorisées. Un conflit annule la fusion et conserve la source. Les imports de sauvegardes ordinaires restent additifs.

Après la vérification des UID et des décomptes de l’ADR 0012, le mode Déplacer appelle `POST /users/:user_id/complete-transfer` avec l’empreinte de l’export vérifié. La source recalcule cette empreinte et ne retire le profil que si elle concorde, dans une même transaction sérialisable. Une version de serveur qui ignore ce protocole ne permet pas au nouveau client de supprimer la source.

## Conséquences

- Mettre à jour à la fois l’application et le serveur avant un déplacement.
- Un conflit demande de rapprocher les données des deux appareils. Aucun écrasement automatique.
- La vérification couvre les données de l’export v3. Les paramètres locaux, connexions bancaires et opérations de la corbeille restent exclus.
- Chaque côté effectue une nouvelle lecture complète. Les deux bases restent indépendantes et la copie préalable dans Téléchargements reste nécessaire en cas d’incident entre les deux validations.
