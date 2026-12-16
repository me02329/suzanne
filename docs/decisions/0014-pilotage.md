# ADR 0014 — Prévisions et décisions du foyer

Le profil reste la frontière de données. Le foyer désigne deux participants à l’intérieur de ce profil. Les quotes-parts et avances restent des annotations, sans écriture comptable. Une régularisation proposée ne déclenche aucun ordre bancaire.

Les réglages par profil sont stockés sous la clé `planning.<id>`. Le serveur valide chaque modification avec Zod, vérifie les références par UID et refuse les écritures concurrentes sur une version périmée. L’export complet inclut ces réglages. L’import conserve les réglages existants et vérifie les références. Lors d’un déplacement, une divergence annule la fusion.

Le serveur fournit les flux du grand livre et les soldes issus des ancres. Les calculs de scénarios, échéanciers, répartition et suggestions sont purs dans shared. Une projection ne modifie aucun solde. Les comptes reliés attendent la confirmation bancaire, y compris si la connexion expire. Les décisions ambiguës restent à vérifier. Les mensualités configurées utilisent un virement pour le capital et une dépense pour les frais dans une seule transaction SQL.

Les recommandations sont recalculées à l’ouverture, après chaque actualisation, sans envoi à un service externe. Les deux modes utilisent les mêmes routes et le même code.
