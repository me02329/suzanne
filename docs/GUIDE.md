# Guide : quel outil pour quelle situation

Ce guide part des situations de la vie courante et dit, pour chacune, comment la
noter dans Suzanne.

_Affiché dans l'app (Réglages › Guide) ; source : `docs/GUIDE.md`, un seul texte._

## Les briques, en une phrase chacune

| Brique | Sert à | Crée des opérations ? |
|---|---|---|
| **Opération** | Ce qui s'est passé : une dépense, une rentrée, un virement entre tes comptes. | — |
| **Virement** | Déplacer de l'argent entre deux de *tes* comptes (livret, prêt, espèces, PEA…). Ni dépense ni revenu. | — |
| **[Récurrent](/schedule)** | Ce qui revient à date fixe (loyer, abonnement, salaire, mensualité, épargne programmée). | Oui, sauf sur un compte synchronisé : il y attend la banque. |
| **[Facture attendue](/schedule)** | Une échéance au montant variable (électricité, impôts) que tu veux voir arriver. | Non : elle reconnaît l'opération quand elle arrive. |
| **[Budget](/budgets)** | Une limite de dépense par catégorie et par mois. | Non. |
| **[Alerte](/alerts)** | Être prévenu : solde trop bas, grosse opération, relevé oublié, objectif en retard. | Non. |
| **[Règle](/rules)** | Catégoriser (ou taguer) automatiquement d'après le libellé. | Non : elle complète les opérations importées. |
| **[Tag](/tags)** | Un 2e classement transversal (voyage, travaux, travail). | Non. |
| **[Objectif](/goals)** | Mettre de côté pour un projet, sur un compte d'épargne. | Oui, quand tu verses. |
| **[Prêt](/loans)** | Un compte par prêt : ce que tu dois, ou ce qu'on te doit. | Oui, à la saisie guidée. |

> **Règle d'or.** Une opération est soit une **dépense**, soit une **rentrée**,
> soit un **virement entre tes comptes**. Tout ce qui ne fait que déplacer ton
> argent (vers un livret, un prêt, ton PEA, ta poche) est un virement : il ne
> gonfle ni tes dépenses ni tes revenus.

## Que veux-tu prévoir ?

Ce qui revient se règle au même endroit : [Échéances](/schedule) › **Ajouter une
échéance**. Tu dis seulement si le montant est fixe ou s'il change.

| Ton besoin | Exemple | L'outil |
|---|---|---|
| Un montant **fixe** qui revient | loyer, abonnement, salaire | un [récurrent](/schedule) |
| Une facture au montant **variable** | électricité, eau, impôts | une [facture attendue](/schedule) |
| Une **limite** à ne pas dépasser | courses, sorties | un [budget](/budgets) |
| Une grosse dépense à **étaler** | assurance annuelle, cadeaux | une [provision](/budgets) |
| Un **projet** à financer | voyage, apport | un [objectif](/goals) |
| Savoir ce qu'il va te **rester** | jusqu'à la paie | les [prévisions](/forecast) |

Une provision met de l'argent de côté **sur le papier** : aucun virement n'est
fait. Un objectif, lui, est lié à un vrai compte d'épargne si tu le souhaites.
Lier un compte ne remplit pas l'objectif : indique la part du solde que tu lui
réserves, avec **Affecter ce que j'ai déjà**.

## Avec la synchronisation bancaire

Sur un compte synchronisé, **la banque fait foi** : les opérations arrivent
seules, avec la vraie date et le vrai montant. Suzanne évite les doublons :

- une opération déjà présente (saisie à la main, import, récurrent) au même
  montant, à quelques jours près, peut être reconnue grâce à son libellé.
  Les cas ambigus restent à examiner.
- un **récurrent** sur ce compte n'invente plus l'opération d'avance : il
  **attend la banque**, puis reconnaît l'opération arrivée et la complète (sa
  catégorie ; ou, pour une mensualité de prêt, la transforme en virement vers le
  prêt). Sans confirmation, elle reste en attente, même après cinq jours.
  Dans [À vérifier](/anomalies), examine les opérations candidates et rattache
  celle qui convient ou passe l’échéance. Vérifie le contrat et le libellé
  avant de transformer une sortie en virement vers un prêt.
- un virement entre deux comptes synchronisés arrive en deux morceaux : ils sont
  **reliés** automatiquement quand le libellé le dit (« VIR… »), sinon proposés
  dans [À vérifier](/anomalies) › Virements à relier.

**À faire une fois :** des [règles](/rules) pour les libellés fréquents
(« PRLV EDF » → Énergie), des [factures attendues](/schedule) pour ce qui varie,
des [récurrents](/schedule) pour ce qui est fixe.

**À faire de temps en temps :** passer dans [À vérifier](/anomalies) (sans
catégorie, doublons probables, virements à relier).

## Situations courantes

### Salaire, loyer, abonnements

- **Montant fixe, date fixe** → [Récurrent](/schedule) (revenu ou dépense).
  Il alimente les [Prévisions](/forecast) et, sur un compte non synchronisé,
  crée l'opération à la date.
- **Montant qui varie** (électricité, eau, impôts) → [Facture
  attendue](/schedule) avec une fourchette (min – max) et un mot du libellé : elle
  se coche seule quand l'opération arrive, et le tableau de bord signale un
  retard.

### Mensualité de prêt (immobilier, auto, conso)

1. Crée le prêt dans [Prêts](/loans) (ou un compte de type « Emprunt » avec le
   capital restant dû en solde initial négatif).
2. Crée un [récurrent](/schedule) de type **Virement**, depuis ton compte
   courant **vers le compte du prêt**, au montant de la mensualité.
3. Si le prélèvement comprend des intérêts ou une assurance, ouvre **Tableau
   d’amortissement** dans les prêts et remplis-le : par calcul (taux fixe), ou
   avec le tableau de ta banque. Une ligne par mois, par exemple
   `05/01/2027;650;120;30` pour 650 de capital, 120 d’intérêts et 30
   d’assurance. Seuls les 650 réduisent la dette. Sans tableau, Suzanne traite
   le virement entier comme du capital.
4. Après un remboursement anticipé, enregistre le virement de capital et
   remplace le tableau par les échéances restantes du prêteur.

Une mensualité déjà arrivée comme une dépense ? Menu **⋯** de l'opération ›
**Rattacher à un prêt** (ou, depuis le prêt : **Rattacher une opération**). Tu
peux indiquer la part **intérêts et assurance** (tableau d'amortissement) : elle
reste une vraie dépense, le reste rembourse le capital. Le solde de ton compte
ne change pas.

### Prêt entre proches

[Prêts](/loans) › Nouveau prêt :

- **On m'a prêté de l'argent** → le compte du prêt descend sous zéro, l'argent
  arrive sur ton compte (virement).
- **Quelqu'un a payé un achat pour moi** → la dépense est bien la tienne (avec
  sa catégorie), la dette se crée sans virement.
- **J'ai prêté de l'argent** → « Prêt accordé » : ce qu'on te doit.

Remboursement : **Enregistrer un remboursement** sur le prêt, ou **Rattacher
une opération** si le virement est déjà arrivé par la banque. Soldé, le prêt
peut être archivé.

### Virement entre mes comptes (livret, autre banque, PEA)

- Saisie à la main : type **Virement**, compte de départ et d'arrivée.
- Arrivé en deux opérations (une sortie, une entrée) : sélectionne les deux dans
  le [Journal](/transactions) › **Lier en virement**, ou utilise la proposition
  dans [À vérifier](/anomalies).
- Épargne programmée → [récurrent](/schedule) de type Virement vers le livret.

### Carte titres-restaurant (Edenred, Swile, Pluxee…)

1. Dans [Comptes](/accounts), ajoute un compte de type **Titres-restaurant**. Solde
   de départ : ce qu'il y avait sur la carte le jour où ton historique commence.
2. **Recharge** → un revenu sur ce compte, du montant total, dans une catégorie à
   part (« Titres-restaurant »), pas dans « Salaire ». Ta part a déjà été retirée de
   ton salaire net : rien n'est compté deux fois. Le montant change selon les jours
   travaillés : saisis-le quand il arrive.
3. **Achat** → une dépense sur ce compte, dans Courses ou Restaurants : tes budgets
   la comptent.
4. **Ticket de caisse payé avec deux cartes** → deux dépenses, une par compte.

Ce compte est dans ton patrimoine, mais pas dans l'argent disponible : il ne paie ni
loyer ni factures. Sa fiche montre ce que tu peux encore utiliser aujourd'hui (25 €
par jour) et ce qui expire. Les titres d'une année servent jusqu'à la fin de février
suivant ; l'accueil te le rappelle en janvier et en février.

**Changement de carte** (MyEdenred vers Edenred+, par exemple) : un seul compte
suffit. Si tu n'as que l'historique de la nouvelle, commence à sa première date. Le
solde transféré de l'ancienne (« Solde MyEdenred ») se saisit comme une recharge.

### Un achat remboursé (retour, mutuelle, ami qui rembourse)

Sur la rentrée : menu **⋯** › **Lier à des dépenses** (ou, sur la dépense :
**Rembourser…**). La dépense est réduite d'autant dans sa catégorie ; une
rentrée peut rembourser plusieurs dépenses. Pour lier vite : sélectionne la
dépense et la rentrée dans le Journal › **Lier le remboursement**.

### J'avance une dépense pour d'autres (restaurant, cadeau commun)

Saisis la dépense entière, puis lie chaque remboursement reçu à cette dépense
(ci-dessus) : ta part réelle reste dans tes dépenses. Si on ne te rembourse pas
vite, ouvre **Remboursements attendus** dans [À vérifier](/anomalies).
Indique le montant total à récupérer et la date prévue. Suzanne déduit les
remboursements déjà liés. Tu peux examiner les rentrées du même montant.

### Un ticket avec plusieurs catégories (courses + maison)

Menu **⋯** › **Ventiler** : une opération, plusieurs lignes (catégorie,
montant, note). Le total reste celui du ticket.

### Retrait d'espèces

Un compte **Espèces** et un virement du compte courant vers lui. Les achats en
liquide se saisissent ensuite sur le compte Espèces. Sans compte Espèces, le
retrait seul serait compté comme une dépense « inconnue ».

### Placements (PEA, compte-titres, crypto, assurance-vie)

Le versement depuis le compte courant est un **virement** vers le compte de
placement. Les achats et ventes de titres se saisissent comme des **ordres**
dans [Placements](/investments) (quantité, cours, frais) : la valeur suit les
cours. Le rendement de ton épargne (Patrimoine) neutralise les versements.

### Compte professionnel / société

Coche « professionnel » sur le compte. Ses mouvements restent hors de tes
dépenses personnelles ; ce que la société te verse (salaire, dividendes) reste
un revenu personnel.

## Les liens entre opérations

| Tu veux relier… | Comment | Effet |
|---|---|---|
| une **sortie** et une **entrée** sur deux de tes comptes | Journal : sélectionner les deux › Lier en virement (ou À vérifier) | un seul virement, ni dépense ni revenu |
| une **rentrée** et la **dépense** qu'elle rembourse | menu ⋯ › Lier à des dépenses / Rembourser… | la dépense diminue dans sa catégorie |
| une **mensualité** et un **prêt** | menu ⋯ › Rattacher à un prêt | le reste dû baisse ; intérêts à part |
| une **opération** et un **récurrent** | menu ⋯ › Lier à une récurrence | l'échéance est considérée comme passée |
| deux opérations **identiques** | À vérifier › Doublons probables | supprimer la copie, ou « pas un doublon » |

## Préparer le mois

- [À vérifier](/anomalies) regroupe les **suggestions** : opérations à rattacher
  à un récurrent, hausses de tarif, règles, paiements réguliers, factures,
  dépenses annuelles. Rien n'est créé sans ton accord. Tu peux défaire les
  derniers rattachements automatiques tant que les opérations n'ont pas changé.
- [Prévisions](/forecast) montre d'abord la trajectoire de tous tes comptes
  disponibles, avec les récurrents. En dessous, **Disponible d'ici le…** répond
  pour un seul compte : ce qui restera après tes charges et tes dépenses
  courantes. Trois façons d'estimer :
  - **Habituel** : la dépense courante d'un jour ordinaire, sur tes trois
    derniers mois complets ;
  - **Prudent** : celle de ton mois le plus cher, sans compter les rentrées ;
  - **Charges fixes seulement** : sans les factures variables ni les dépenses courantes.
- Carte à débit différé : indique le compte prélevé, le dernier jour des achats
  pris en compte et le jour du prélèvement.
- [L’accueil](/dashboard) répond à trois questions : ce que tu peux dépenser, ce
  qui arrive, ce que tu dois regarder. En bas, **Personnaliser l’accueil** choisit
  ces blocs et leur ordre.
- Plus bas sur l’accueil, consulte le bilan du mois passé et marque-le comme
  vérifié. C'est un simple repère : tu peux toujours corriger ce mois.

## Classer automatiquement avec les règles

[Règles](/rules) › Nouvelle règle : un mot du libellé (« CARREFOUR ») suffit à
classer l'opération, à lui ajouter un tag, ou les deux.

- Pour une exception, coche **Seulement pour un compte ou un montant**. Ces
  règles passent avant les autres ; si deux conviennent, la priorité la plus
  élevée gagne.
- Les règles agissent sur les prochains imports et sur la synchronisation.
  **Appliquer à l'existant** classe aussi les opérations sans catégorie, avec
  les règles simples seulement. Ce que tu as déjà classé ne change pas.

## Partager les dépenses du foyer

Dans [Partage](/sharing), indique les deux personnes et la part de chacune (tu
peux la calculer selon vos revenus, qui ne sont pas conservés). Choisis ensuite
les dépenses communes et qui les a payées. Suzanne calcule qui doit quoi pour le
mois affiché. Aucun virement n'est déclenché.

## Importer, sauvegarder, restaurer

Tout est dans [Données](/tools).

- **Importer** : choisis le compte, puis le fichier de ta banque (CSV, OFX ou
  QIF). Les opérations déjà présentes sont ignorées.
- **Sauvegarde** : une par jour automatiquement, ou à la demande.
- **Restaurer** recrée ce qui a disparu. Ce que tu as modifié depuis n'est pas
  remis comme avant : rien n'est écrasé.
- **Remplacer les données de ce profil** (en restaurant un export) ou **Revenir
  à cet état** (sur une sauvegarde) : le profil prend exactement ce contenu. Tes
  connexions bancaires restent, et l'état d'avant est gardé en sauvegarde.
- **Restaurer dans un nouveau profil** : pour retrouver tes données telles
  qu'elles étaient, sans toucher au profil actuel.

## L’assistant et tes données

L'[assistant](/assistant) s'ouvre avec le bouton ✦ en haut de chaque page. Il est facultatif : il ne marche qu'avec une clé, ajoutée
dans [Préférences](/settings). Ta question et les données utiles pour y répondre
(comptes, montants, libellés) sont alors envoyées au fournisseur d'IA choisi.
Sans clé, rien n'est envoyé. Il ne modifie rien sans ta confirmation.

## Alertes : lesquelles poser

- **Solde de compte** sous un seuil → éviter le découvert (compte courant).
- **Montant d'opération** au-dessus d'un seuil → repérer une grosse dépense
  inattendue.
- **Relevé manquant** → penser à saisir un relevé (comptes non synchronisés).
- **Objectif en retard** → l'épargne d'un projet prend du retard.

Suzanne surveille seule tes budgets et tes accès bancaires : ce sont les alertes
automatiques. Aucune alerte ne crée ni ne bloque quoi que ce soit : elles
s'affichent sur l'accueil, dans **À regarder**. **Mes alertes** y ouvre la page
[Alertes](/alerts), pour les régler.

## Quand quelque chose ne colle pas

- **Je ne trouve pas une page** (Prêts, Placements, Partage…) → ces trois-là
  n'apparaissent dans le menu que si tu t'en sers. Tape son nom dans la recherche,
  ou affiche-la depuis [Fonctions](/features), qui liste toutes les pages.
- **« Ton serveur Suzanne est plus ancien que l'app »** → l'app du téléphone a été
  mise à jour avant le serveur. Mets le serveur à jour : le bloc manquant revient,
  le reste marche en attendant.
- **Le solde ne correspond pas à la banque** → saisis un **relevé** (solde à une
  date) sur le compte : le rapprochement montre l'écart et les opérations
  non pointées. Sur un compte synchronisé, le relevé est automatique.
- **Une dépense compte deux fois** → [À vérifier](/anomalies) › Doublons
  probables.
- **Une mensualité de prêt gonfle mes dépenses** → Rattacher à un prêt (ci-dessus).
- **Un virement interne gonfle mes dépenses et mes revenus** → Lier en virement.
- **Beaucoup d'opérations sans catégorie** → À vérifier › accepter les
  propositions, puis créer une [règle](/rules) pour la prochaine fois.
- **Un compte fermé** → archive-le : il disparaît des listes, l'historique
  reste.

## Sur le téléphone (app Android)

Chaque profil vit **sur le serveur** ou **sur le téléphone** (Réglages ›
Profils). Sur le téléphone : aucune connexion nécessaire, mais pas de
synchronisation bancaire. On peut faire passer un profil d'un côté à l'autre
(Déplacer, Copier, Repartir de zéro) ; une sauvegarde est rangée dans
Téléchargements avant tout déplacement.
