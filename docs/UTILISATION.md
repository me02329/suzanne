# Guide d'utilisation — suzanne

Ce guide explique comment utiliser suzanne au quotidien pour suivre comptes, dépenses, revenus et budgets. Il s'adresse à l'utilisateur final ; pour l'installation, le déploiement et l'API, voir le [README](../README.md).

Situation par situation (mensualité de prêt, virement entre tes comptes, remboursement, synchro bancaire…), voir aussi le [guide des cas d'usage](GUIDE.md), affiché dans l'app par le bouton « ? », en haut de chaque page.

## Sommaire

1. [Accès à l'application](#1-accès-à-lapplication)
2. [Les concepts clés](#2-les-concepts-clés)
3. [Première configuration](#3-première-configuration)
4. [Le rythme mensuel](#4-le-rythme-mensuel)
5. [Saisir et corriger les opérations](#5-saisir-et-corriger-les-opérations)
6. [Lire le tableau de bord](#6-lire-le-tableau-de-bord)
7. [Prévisions et santé financière](#7-prévisions-et-santé-financière)
8. [Utiliser les statistiques](#8-utiliser-les-statistiques)
9. [Budgets, échéances et objectifs](#9-budgets-échéances-et-objectifs)
10. [Import, règles et exports](#10-import-règles-et-exports)
11. [Multi-utilisateurs, recherche et assistant](#11-multi-utilisateurs-recherche-et-assistant)
12. [Bonnes pratiques](#12-bonnes-pratiques)
13. [Questions fréquentes](#13-questions-fréquentes)

---

## 1. Accès à l'application

suzanne est accessible à l'URL de ton instance, par exemple :

```txt
http://localhost:5174
```

En production, utilise l'adresse configurée derrière ton VPN ou ton reverse-proxy.

Il n'y a **pas de page de connexion**. Si tu atteins l'application, tu peux consulter et modifier les données. L'instance doit donc rester privée.

## 2. Les concepts clés

| Terme | Ce que c'est | Où le gérer |
|---|---|---|
| **Compte** | Support où passent les flux : compte courant, livret, espèces, titres-restaurant, crédit, emprunt, etc. | *Comptes* |
| **Opération** | Mouvement daté : dépense, revenu ou virement entre comptes. | *Journal* |
| **Catégorie** | Poste de classement d'une dépense ou d'un revenu. | *Catégories* |
| **Tag** | Étiquette libre, multi-valeurs, utile pour croiser les opérations sans changer la catégorie. | *Tags* |
| **Budget** | Limite mensuelle associée à une catégorie. | *Budgets* |
| **Relevé de solde** | Solde réel d'un compte à une date donnée. | *Comptes* |
| **Récurrent** | Échéance à **montant fixe** : Suzanne génère l'opération. | *Échéances* |
| **Facture attendue** | Échéance à **montant variable**, avec une fourchette (ex : électricité 80–130 €), rapprochée automatiquement des opérations réelles. | *Échéances* |
| **Objectif** | Réserve ou projet d'épargne avec cible, progression et historique des versements. | *Objectifs* |
| **Pointage** | Marque une opération comme rapprochée du relevé bancaire (✓). | *Journal* et détail d'un compte |
| **Règle** | Mot du libellé qui classe ou tague une opération à l'import et à la synchronisation. | *Règles* |
| **Partage** | Dépenses communes d'un foyer : qui a payé, qui doit combien. | *Partage* |

Les dépenses diminuent le solde, les revenus l'augmentent, et les virements déplacent de l'argent d'un compte vers un autre.

## 3. Première configuration

1. **Utilisateurs** — crée ou sélectionne ton profil.
2. **Comptes** — ajoute tes comptes principaux : compte courant, épargne, espèces, crédits ou emprunts. Renseigne la devise, le solde initial et sa date.
3. **Catégories et tags** — vérifie les catégories de départ, puis ajoute les tags qui te serviront à filtrer autrement : perso/pro, vacances, enfant, remboursable, etc.
4. **Journal** — commence par le mois courant ou importe ton historique via CSV.
5. **Budgets** — définis les limites mensuelles des catégories importantes.
6. **Échéances** — saisis les revenus et charges qui reviennent pour alimenter les abonnements, la santé financière et les prévisions.
7. **Relevés de solde** — saisis les soldes réels si tu veux fiabiliser le suivi patrimonial.

Le seed crée un utilisateur, un compte courant et un jeu de catégories de base. Tu peux tout adapter ensuite.

## 4. Le rythme mensuel

Un cycle simple fonctionne bien :

1. En début de mois, vérifier les **récurrents** et générer les opérations prévues.
2. Ajouter ou importer les **opérations** au fil de l'eau.
3. Corriger rapidement les comptes et catégories dans la table.
4. Jeter un œil aux **factures attendues** : tout est payé ? dans la fourchette ? en retard ?
5. Consulter le **tableau de bord** pour voir revenus, dépenses et net du mois.
6. Ajuster les **budgets** si une catégorie dépasse son rythme normal.
7. En fin de mois, **pointer** les opérations contre le relevé bancaire et saisir les **relevés de solde** pour rapprocher l'application du réel.

## 5. Saisir et corriger les opérations

Dans **Journal**, la barre du haut sert à créer une opération :

- **Dépense** — compte, catégorie, montant, date et description.
- **Revenu** — même logique, avec des catégories de type revenu.
- **Virement** — compte source, compte destination, montant source et conversion éventuelle côté backend si les devises diffèrent.
- **Tags** — plusieurs tags peuvent être associés à la même opération.

La table du mois permet ensuite de travailler vite :

- clique directement sur la colonne **Compte** pour changer le compte ;
- clique directement sur la colonne **Catégorie** pour reclasser l'opération ;
- clique sur une ligne pour ouvrir le détail de l'opération (d'où **Modifier**) ;
- le rond à droite pointe / dépointe ; le menu **⋯** regroupe modifier, copier, ventiler, rembourser, pièces jointes et supprimer ;
- coche plusieurs opérations pour ouvrir **Modifier la sélection** (compte ou catégorie en lot) ou **Pointer / Dépointer** la sélection ;
- lie une opération à un récurrent pour garder une trace de son origine.

La recherche filtre par date, description, compte, catégorie ou montant. Les filtres permettent de limiter par type d'opération, groupe de comptes, tag et statut de pointage (pointées / non pointées).

### Ventiler une opération

Une dépense unique peut se répartir sur **plusieurs catégories** (ex : courses 80 € → nourriture 60 €, ménager 20 €). Le bouton **Ventiler** ouvre l'éditeur : la première ligne reprend la catégorie et le montant courants, le bouton **solde** complète une ligne avec le restant. La somme des lignes doit égaler le montant de l'opération.

### Enregistrer un remboursement

Sur une **dépense**, le bouton remboursement crée le revenu lié (ex : remboursement mutuelle, participation d'un ami). Sur un **revenu**, il permet de le rattacher à une ou plusieurs dépenses existantes (allocation partielle possible). Dans les statistiques et le tableau de bord, un remboursement lié compte comme **dépense négative** — il vient en déduction de la catégorie d'origine plutôt que de gonfler les revenus. Les soldes de comptes, eux, reflètent bien l'argent réellement entré.

### Pointer les opérations (rapprochement bancaire)

Le bouton ✓ marque une opération comme **pointée**, c'est-à-dire vérifiée contre le relevé bancaire. Pointe au fil de l'eau ou en lot (sélection multiple → **Pointer**). Le rapprochement complet se fait depuis le détail du compte (voir section suivante).

## 6. Lire le tableau de bord

L'accueil commence par trois blocs, valables aujourd'hui :

- **ce que tu peux dépenser** jusqu'à la prochaine paie, et ce qu'il reste des budgets du mois ;
- **À venir** : factures en retard et échéances des 14 prochains jours ;
- **À regarder** : alertes, opérations à classer, suggestions. Vide, il dit « Rien à signaler ».

**Personnaliser l'accueil**, en bas de page, masque ou réordonne ces blocs.

La suite est centrée sur le mois sélectionné dans la barre supérieure. Tu y retrouves :

- les totaux **revenus**, **dépenses** et **net** ;
- le solde estimé et le patrimoine net selon les comptes ;
- les comptes groupés par type : liquidités, livrets, investissements, crypto, passifs, autres ;
- les abonnements actifs et leur coût par cadence ;
- la ventilation des dépenses par catégorie ;
- les flux mensuels et annuels.

La devise d'affichage se choisit dans le menu latéral (sur mobile : Réglages › Préférences). Les montants sont convertis pour les vues de reporting quand les comptes utilisent plusieurs devises.

Depuis la page **Comptes**, clique sur un compte pour ouvrir son détail : historique de solde, mouvements récents, relevés de solde et plafond restant pour les livrets réglementés en euros.

### Rapprochement bancaire

Le détail d'un compte affiche aussi le **solde pointé** : solde initial + opérations pointées uniquement, dans la devise du compte. Le panneau **Rapprochement bancaire** permet de saisir le solde de ton relevé : quand l'écart avec le solde pointé est nul, le compte est rapproché. Sinon, l'écart affiché t'indique ce qui manque — pointe les mouvements récents directement depuis la liste, ou repère une opération manquante ou en double.

## 7. Prévisions et santé financière

### Prévisions

La vue **Planifier › Prévisions › Prochains mois** projette le solde liquide sur 30 jours, 60 jours, 90 jours, 6 mois ou 12 mois.

Il se base sur :

- le solde des comptes liquides ;
- les récurrents actifs qui impactent ces comptes ;
- les échéances d'objectifs présentes dans l'horizon.

Il sert surtout à repérer une baisse future : salaire attendu, loyer, abonnements, assurances, échéances annuelles.

### Santé financière

La vue **Analyse › Dépenses et épargne › Santé** donne des ratios synthétiques :

- taux d'épargne courant et moyen ;
- fonds d'urgence exprimé en mois de dépenses ;
- part des récurrents dans les revenus ;
- charges fixes vs variables ;
- budgets dépassés ou tenus.

Ces indicateurs ne remplacent pas le détail des opérations : ils donnent une lecture rapide de la tendance.

## 8. Utiliser les statistiques

La vue **Analyse › Dépenses et épargne › Statistiques** analyse les dépenses sur une plage longue : 3 mois, 6 mois, 12 mois, 2 ans ou tout l'historique.

Il affiche :

- la répartition par catégorie ;
- les principaux marchands, basés sur la description ;
- le tableau **Par catégorie et par mois** : chaque catégorie, mois par mois, avec total et moyenne des mois complets. Une catégorie ouvre son historique en barres et les opérations du mois choisi ;
- l'évolution mensuelle des dépenses, incluant les opérations non catégorisées ;
- les montants catégorisés et non catégorisés.

L'option **Répartir seulement les dépenses avec catégorie** s'applique aux analyses par catégorie et marchand. Le graphique d'évolution mensuelle reste volontairement basé sur toutes les dépenses pour refléter le niveau réel de sortie d'argent.

## 9. Budgets, échéances et objectifs

### Budgets

Associe une limite mensuelle à une catégorie. Le suivi se base sur les opérations du mois sélectionné. Les budgets sont utiles pour les postes variables : courses, restaurants, loisirs, shopping.

### Échéances

Tout ce qui revient est dans **Planifier › Échéances**. **Ajouter une échéance** demande seulement si le montant est toujours le même (un récurrent) ou s'il change (une facture attendue).

#### Montant fixe : les récurrents

Crée les charges et revenus réguliers : loyer, abonnements, salaire, assurances. Le bouton de génération crée les opérations attendues sur les comptes non synchronisés. Sur un compte lié à la banque, une échéance reste en attente jusqu’au rapprochement ou à la décision de la passer. Consulte **À vérifier** pour les rapprochements ambigus. Une opération réelle peut ensuite être liée à son récurrent.

La page regroupe aussi les abonnements par cadence : hebdomadaire, mensuelle, annuelle. Cela évite de lisser artificiellement une dépense annuelle dans un mois où elle ne passe pas réellement.

#### Montant variable : les factures attendues

Les récurrents créent des opérations à montant fixe ; les **factures attendues** font l'inverse : elles surveillent que les vraies opérations arrivent bien. Une facture définit :

- un nom et une **fourchette de montant** (ex : électricité 80–130 €) — idéale pour les charges variables ;
- une **première échéance** qui ancre la cadence (mensuelle, trimestrielle, semestrielle, annuelle) et le jour attendu dans le mois ;
- un **mot du libellé bancaire** : la facture est payée quand une dépense du mois le contient (ex : `EDF`). S'il est vide, Suzanne cherche le nom de la facture. Compte et catégorie peuvent restreindre la recherche.

Chaque mois dû, le bloc **Montant variable** affiche le statut : **payée** (dans la fourchette), **payée hors fourchette** (montant anormal à vérifier), **à venir**, ou **en retard** (échéance dépassée sans paiement). Il résume aussi le mois : factures payées sur attendues, total payé et reste à payer.

Si une facture payée n'est pas détectée, ajuste ce mot pour qu'il corresponde au libellé bancaire réel de l'opération.

### Objectifs

Utilise les objectifs pour suivre une réserve ou un projet : vacances, matelas de sécurité, achat prévu. Chaque objectif a un montant cible, un montant courant, une couleur et éventuellement une échéance.

Le bouton **Verser** enregistre une contribution : si l'objectif est lié à un compte, un virement peut être créé depuis un compte source ; sinon seul le compteur progresse. Chaque versement est conservé dans l'**historique** (bouton dédié) : date, montant, libellé et lien vers le virement éventuel. Un versement peut être annulé depuis cet historique — la progression est décrémentée, mais le virement comptable reste dans les opérations (à supprimer là-bas si besoin).

### Partager les dépenses du foyer

Dans **Opérations › Partage**, indique les deux personnes et leur part (à la main ou selon les revenus), puis choisis les dépenses communes et qui les a payées. Suzanne calcule qui doit quoi pour le mois affiché. Aucun virement n'est déclenché.

### Suivre une avance

Tu as payé pour quelqu'un ? Dans **Opérations › À vérifier**, **Suivre une avance** note la personne, le montant et la date prévue. Les remboursements liés à la dépense sont déduits.

## 10. Import, règles et exports

### Import CSV

Dans **Réglages › Données**, clique sur **Fichier CSV de ta banque**, choisis le compte, puis vérifie les colonnes détectées et l'aperçu avant de valider. Les relevés OFX et QIF s'importent au même endroit ; les doublons sont ignorés.

Les règles s'appliquent aux libellés reconnus.

### Règles

Une règle associe un mot du libellé à une catégorie, à un tag ou aux deux. Exemple : `carrefour` → Courses, `netflix` → Abonnements. **Seulement pour un compte ou un montant** la limite à un compte, un sens et une fourchette ; elle passe alors avant les règles simples. **Appliquer à l'existant** rejoue les règles simples sur les opérations déjà là.

### Exports

Les raccourcis disponibles :

- **Sauvegarde complète** — export JSON réimportable de toutes les données (y compris factures attendues, versements d'objectifs et statut de pointage) ;
- **Opérations en CSV** — historique exploitable dans un tableur ;
- **Export sur mesure** — choix des entités et de la plage de dates.

Restaurer une sauvegarde n'écrase rien et ne crée pas de doublon : seules les données absentes sont recréées. Pour retrouver l'état exact d'une date, choisis **Revenir à cet état** dans le menu de la sauvegarde, ou **Restaurer dans un nouveau profil** pour garder aussi le profil actuel.

### Remplacer les données d'un profil

Dans **Restaurer un export JSON**, l'option **Remplacer les données de ce profil** lui donne exactement le contenu du fichier (une sauvegarde complète, par exemple corrigée hors de Suzanne). Les connexions bancaires restent : la synchro continue pour chaque compte retrouvé dans le fichier, par son identité ou par son nom. Les autres sont signalés avant de confirmer, et à associer de nouveau. L'état précédent est enregistré dans tes sauvegardes.

## 11. Multi-utilisateurs, recherche et assistant

Le sélecteur de profil du menu latéral (sur mobile : Réglages › Préférences) change le profil courant. Chaque utilisateur a ses propres comptes, catégories, opérations, budgets et objectifs.

La recherche globale permet de retrouver rapidement :

- une opération ;
- un compte ;
- une catégorie ;
- un objectif ;
- une page de l'app, par son nom ou par un mot courant : « emprunt », « exporter », « abonnement »…

Cliquer sur un résultat t'amène dans l'onglet concerné.

Certains onglets réunissent plusieurs vues d'un même sujet, à choisir juste dessous : **Classement** (catégories, règles, tags), **Prévisions** (prochains mois, simulateur), **Dépenses et épargne** (statistiques, santé), **Patrimoine** (évolution, diversification), **Préférences** (général, profils, fonctions).

**Placements**, **Prêts** et **Partage** n'apparaissent dans le menu que s'ils servent : un compte de placement ou une position, un emprunt ou un prêt accordé, un partage réglé. Pour en afficher un avant, ouvre **Réglages › Préférences › Fonctions** (ou « Autres fonctions », à droite des onglets), qui liste aussi toutes les pages et leur rôle. La recherche et les anciens liens les ouvrent dans tous les cas.

L'**assistant IA** s'ouvre avec le bouton ✦ en haut de chaque page. Il est optionnel. Il peut analyser les données, chercher des opérations et proposer certaines actions. Les écritures ne sont pas appliquées directement : l'interface demande toujours une confirmation.

Ta question et les données utiles pour y répondre (comptes, montants, libellés) sont envoyées au fournisseur d'IA que tu as choisi. La configuration se fait via les variables d'environnement ou dans **Réglages › Préférences**. Si aucune clé n'est configurée, l'application reste utilisable sans assistant.

## 12. Bonnes pratiques

- **Catégorise régulièrement.** Les statistiques et budgets deviennent utiles seulement si les opérations sont classées.
- **Utilise des descriptions stables.** Des libellés cohérents améliorent les règles et le top marchands.
- **Garde les virements comme virements.** Ne les saisis pas comme dépense + revenu, sinon les graphiques de flux seront faussés.
- **Saisis les relevés de solde à date fixe.** Une fin de mois régulière rend le suivi de solde plus lisible.
- **Pointe contre le relevé, pas de mémoire.** Le rapprochement ne vaut que si chaque ✓ correspond à une ligne réellement vue sur le relevé bancaire.
- **Donne un mot fiable à chaque facture attendue.** Reprends le libellé bancaire réel (ex : `EDF`, `SAUR`) plutôt qu'un nom générique.
- **Sauvegarde en JSON avant les grosses opérations.** C'est le moyen le plus simple de conserver une copie complète.
- **Utilise les tags pour les axes secondaires.** Une opération garde une seule catégorie, mais peut avoir plusieurs tags.
- **Vérifie les prévisions après avoir modifié les récurrents.** C'est là que les charges fixes oubliées se voient le plus vite.
- **Ne supprime pas trop vite les catégories.** Recategorise d'abord les opérations qui les utilisent.

## 13. Questions fréquentes

**Pourquoi une opération n'apparaît-elle pas dans le mois courant ?**
Vérifie la date de l'opération et le mois sélectionné dans la barre supérieure.

**Pourquoi le graphique mensuel des statistiques ne correspond-il pas au total catégorisé ?**
Le graphique mensuel inclut toutes les dépenses, même sans catégorie. Le total catégorisé dépend de l'option d'exclusion des non-catégorisées.

**Comment corriger rapidement plusieurs opérations importées ?**
Coche les lignes concernées dans *Journal*, clique sur **Modifier la sélection**, puis applique un compte ou une catégorie commune.

**Les virements doivent-ils avoir une catégorie ?**
Non. Un virement représente un mouvement entre tes propres comptes. Il est affiché à part et n'entre pas dans les dépenses catégorisées.

**Quelle différence entre un récurrent et une facture attendue ?**
Sur un compte non synchronisé, le récurrent **crée** des opérations à montant fixe (loyer, abonnement). La facture attendue **vérifie** que les vraies opérations arrivent, avec une fourchette pour les montants variables (électricité, eau). Les deux se complètent.

**Pourquoi une facture reste-t-elle « en retard » alors que je l'ai payée ?**
Le rapprochement se fait sur la description des dépenses du mois : vérifie que le mot indiqué sur la facture (ou son nom) apparaît bien dans le libellé de l'opération, et que les filtres compte/catégorie de la facture ne l'excluent pas.

**Un remboursement doit-il être saisi comme revenu ?**
Oui, mais lié à sa dépense (bouton remboursement). Il sera alors déduit de la catégorie d'origine dans les analyses au lieu d'apparaître comme un revenu, tout en créditant normalement le compte.

**Puis-je exposer l'application publiquement ?**
Non, pas telle quelle. suzanne n'a pas d'authentification intégrée. Elle doit rester derrière un VPN, un reverse-proxy authentifié ou une interface privée.
