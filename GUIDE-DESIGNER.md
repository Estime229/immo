# Ekaaro — Guide de prise en main pour le designer

Bienvenue. Ce document te donne ce qu'il faut pour comprendre **ce qu'est Ekaaro, qui l'utilise, comment les parcours s'enchaînent et comment le design est construit**, avant d'ouvrir le moindre écran. Il décrit l'état réel du code (front Nuxt) ; quand une partie est une maquette ou n'est pas encore faite, c'est dit.

> Le dépôt s'appelle `im`, le produit s'appelle **Ekaaro** (« Immo » dans certains noms de fichiers). Ce sont la même chose.

---

## 1. Le produit en 30 secondes

**Ekaaro est une plateforme béninoise de gestion locative** : Cotonou, Abomey-Calavi, Porto-Novo, Parakou… Montants en **FCFA**, paiement par **Mobile Money**.

Elle met en relation :

- des **locataires** qui cherchent et louent un logement (au mois ou à la nuit) ;
- des **propriétaires, agents et agences** qui publient et gèrent leurs biens ;
- des **artisans** que les propriétaires mandatent pour les réparations ;
- une **équipe Ekaaro (admin)** qui vérifie les identités, modère et arbitre les litiges.

**Le motif signature : le séquestre.** La caution (et l'argent d'une intervention d'artisan) n'est pas versée directement à l'autre partie : Ekaaro la garde. Chaque montant immobilisé doit être **justifié à l'écran** (composant `FeedbackEscrowNotice`, couleur terracotta). C'est le cœur de la promesse de confiance — à garder en tête dans tout écran qui touche à l'argent.

**Principe de confiance n°2 : tout le monde est vérifié.** Les propriétaires ne peuvent publier, et les locataires ne peuvent candidater/réserver, qu'après vérification d'identité (KYC). Beaucoup d'écrans ont donc un état « verrouillé » (cadenas) qui renvoie vers la vérification.

---

## 2. Les 4 espaces (et leurs rôles)

L'application est découpée en espaces, chacun avec **son layout, son menu et sa barre d'onglets mobile**.

| Espace | URL | Pour qui | Layout |
|---|---|---|---|
| **Public** | `/`, `/recherche`, `/biens/:id`, `/vitrine/:id`, `/louer`, `/faq`, `/contact`, `/legal` | Visiteurs, tout le monde | `default` (en-tête + pied de page + onglets publics) |
| **Locataire** | `/locataire/*` | Rôle `tenant` | `locataire` |
| **Pro** | `/pro/*` | Rôles `landlord` (propriétaire), `agent`, `agency` | `pro` |
| **Artisan** | `/artisan/*` | Rôle `artisan` | `artisan` |
| **Admin** | `/admin/*` | Équipe Ekaaro, avec niveaux de permission | `admin` |

Pages hors espaces : `/connexion` (connexion + inscription), `/kyc` (vérification d'identité), `/payment/return` (retour du paiement), `/invite/:token` (invitation d'équipe), `/design-system` (**vitrine vivante des composants** — ouvre-la en premier, voir §8).

### Règles d'accès utiles à connaître
- Un utilisateur **non connecté** qui ouvre `/locataire`, `/pro`, `/artisan` ou `/kyc` est renvoyé vers `/connexion`, puis ramené à la page demandée après connexion.
- Un compte peut avoir **plusieurs rôles** (ex. locataire + propriétaire). S'il ouvre un espace dont il a le rôle sans qu'il soit actif, l'app **bascule** automatiquement ; s'il n'a pas le rôle, il retourne dans son espace.
- L'espace locataire est ouvert à tous les comptes connectés (un propriétaire peut aussi louer).
- Un propriétaire peut avoir un **contexte d'équipe** : bascule « Mon espace / équipe de … » dans l'en-tête pro, avec un écran de transition (`SpaceSwitchOverlay`) pendant le rechargement.

---

## 3. Le flow global (vue d'ensemble)

```
Visiteur ──► Recherche / fiche logement / vitrine
   │
   ▼
Connexion (e-mail → mot de passe ou code → inscription)
   │
   ▼
Création de compte (prénom, nom, rôle choisi : locataire / bailleur / artisan)
   │
   ▼
Vérification d'identité (KYC)  ──► examinée par l'équipe Ekaaro (admin)
   │
   ▼
Espace du rôle : Locataire / Pro / Artisan
```

### 3.1 Connexion et inscription (`/connexion`)
Un seul écran à étapes : `email` → (`password` **ou** `code`) → `signup` → (`forgot` en secours).
- On saisit l'e-mail ; selon le compte, on passe par mot de passe ou par **code à usage unique (OTP)**.
- Un compte qui a validé son code mais **n'a pas terminé « Créer votre compte »** y est renvoyé à la connexion suivante (sinon il resterait sans nom dans l'espace locataire).
- On arrive avec un rôle voulu via `?role=bailleur` (depuis la page « Louer votre bien »).
- Après connexion : redirection vers l'espace du rôle (`tenant → /locataire`, `landlord/agent/agency → /pro`, `artisan → /artisan`, `admin → /admin`) ou vers la page demandée (`?redirect=`).

### 3.2 Vérification d'identité — KYC (`/kyc`)
Parcours en **6 écrans avec barre de progression à 4 segments** : *Pièce d'identité → Justificatifs → Coordonnées → Vérification*.

`Intro → Pièce → Photos → Documents → Coordonnées → Récap → Envoyé`

- Types de pièce : CNI/CIP, passeport, permis, carte de séjour (recto + verso, ou une seule page pour le passeport).
- Justificatifs selon le rôle (ex. titre de propriété recommandé pour un bailleur ; IFU à 13 chiffres et RCCM pour une agence).
- Il n'y a **pas de bouton « soumettre le dossier »** côté API : l'équipe Ekaaro examine ce qui a été déposé. L'écran final « Envoyé » doit donc rassurer sans promettre un délai.
- Tant que le compte n'est pas vérifié : `VerificationGate`, `KycNotice` et `VerificationCard` s'affichent dans les espaces, et des actions sont verrouillées (cadenas).

---

## 4. Les parcours par espace

### 4.1 Locataire

Menu : **Tableau de bord**, puis groupes *Mon logement* (Mon bail, Mes réservations, État des lieux, Signalements), *Ma recherche* (Mes demandes, Mes visites, Mes candidatures, Favoris), *Compte* (Wallet, Messages, Profil, Guide).
Barre d'onglets mobile : **Accueil · Mon bail · Wallet · Messages · Menu**.

**Parcours « longue durée » (loyer mensuel)**
1. Recherche → fiche logement (`/biens/:id`).
2. **Demander une visite** (le propriétaire confirme, replanifie ou refuse) — ou **candidater** (message + date d'emménagement souhaitée). On peut aussi publier une **demande de logement** (budget, ville…) que les propriétaires voient.
3. Le propriétaire **accepte** la candidature → un **bail** est préparé (loyer, caution = 2 mois par défaut, avance).
4. Le locataire **signe le bail** (pad de signature).
5. Il **paie l'entrée** (avance + caution) depuis son **wallet** → la caution est mise sous séquestre.
6. **État des lieux d'entrée** (photos, signature des deux côtés).
7. Vie du bail : paiement des loyers, signalements, messages. Fin : préavis ou résiliation.

Phases d'un bail (à refléter dans les statuts/pastilles) : *Brouillon → À signer → Entrée à payer → Actif → Préavis donné → Terminé / Annulé*.

**Parcours « courte durée » (à la nuit)**
1. Fiche logement → sélecteur de dates (`DateRangePicker`) → total du séjour calculé par le serveur (devis).
2. Réservation en **attente de paiement avec compte à rebours** (le « hold » expire) → paiement.
3. Phases : *À payer → Confirmée → Séjour en cours → Terminé*, ou *Annulée/Expirée*. Prolongation et annulation possibles.

**Argent côté locataire** : le **wallet** se recharge (Mobile Money via un fournisseur de paiement, retour sur `/payment/return`) puis sert à payer loyers et réservations.

### 4.2 Pro (propriétaire / agent / agence)

Menu par métier : **Aperçu** · *Biens* (Mes biens, Tarifs et disponibilité, Documents) · *Activité locative* (Demandes, Visites, Candidatures, Réservations, Baux, États des lieux) · *Équipe et partenaires* (Équipe, Mandats, Artisans) · *Suivi* (Wallet, Signalements, Messages) · *Compte* (Profil, Guide).
Barre d'onglets mobile : **Aperçu · Biens · Demandes · Messages · Menu**.

**Parcours type**
1. Faire vérifier son compte (KYC). Tant que ce n'est pas fait, « Biens » et « Artisans » sont verrouillés (cadenas, page consultable mais boutons → fenêtre explicative).
2. **Publier un bien** (`/pro/biens/ajouter`) : un *bien* contient des *unités/logements* ; photos, loyer, caution, mode (au mois / à la nuit), équipements, carte (Leaflet).
3. Recevoir **demandes de visite** et **candidatures** → accepter / proposer un autre horaire / refuser.
4. **Créer un bail** (ou l'obtenir par acceptation d'une candidature) → attendre signature et paiement de l'entrée.
5. **État des lieux** (éditeur avec photos).
6. **Encaisser** : le loyer arrive sur le solde wallet, **retirable vers Mobile Money**.
7. **Signalements** du locataire : *Ouvert → Pris en charge → Résolu → Clôturé* ; on peut mandater un **artisan** pour une réparation.
8. Agences : inviter une **équipe**, gérer des **mandats** (⚠ mandats = écran encore en grande partie maquette).

### 4.3 Artisan

Menu : Aperçu · Mes missions · À faire · Facturation · Messages · Agences partenaires · Avis · Profil · Guide.
Barre d'onglets mobile : **Aperçu · Missions · Messages · Factures · Menu**.

**Cycle d'une intervention** (le plus complexe du produit, à bien lire) :

`En négociation (offre/contre-offre) → Offre acceptée, à payer → Payée, intervention en cours → Terminée, sous garantie → Clôturée`
branches : **Litige en cours**, **Annulée** (seulement tant que la demande est encore ouverte).

- Le propriétaire paie via une **fenêtre de récapitulatif** (`PayInterventionModal`) : montant total, part versée tout de suite, **part retenue en garantie** (% et durée), solde après paiement.
- L'artisan peut **terminer** la mission, **retirer** de l'argent, ouvrir/répondre à un **litige**.
- ⚠ Le planning artisan (blocage de disponibilité) est une **maquette** : pas d'API derrière.

### 4.4 Admin

Menu : Aperçu · *Modération* (Vérifications KYC, Biens & annonces, Litiges, Maintenance) · *Comptes* (Utilisateurs, Messages de contact, Suppressions de compte) · *Finance* (Retraits & wallets, Paiements, Documents & exports) · *Plateforme* (Référentiels, Paramètres, Rôles & accès, Journal d'audit).
Les entrées visibles dépendent des **permissions** de l'admin. Des **pastilles** comptent les éléments « à traiter ».
**Les règles de design de l'admin sont dans [ADMIN-DESIGN.md](ADMIN-DESIGN.md)** — c'est le document le plus précis du dépôt sur les états, confirmations et flows : lis-le en entier.

---

## 5. Le vocabulaire métier (à utiliser tel quel dans les maquettes)

| Terme | Sens |
|---|---|
| **Bien** / **Unité (logement)** | Un bien (immeuble, villa) contient une ou plusieurs unités louables. On loue des unités. |
| **Annonce / vitrine** | La vitrine est la page publique d'un propriétaire qui regroupe ses annonces. |
| **Demande** | Besoin de logement publié par un locataire (budget, ville, chambres). |
| **Visite** | Rendez-vous demandé par un locataire : *en attente, confirmée, refusée, annulée, réalisée*. |
| **Candidature** | Dossier d'un locataire pour un logement : *En attente, Retenue, Non retenue, Retirée*. |
| **Bail** | Contrat longue durée, signé dans l'app. |
| **Réservation / séjour** | Location à la nuit. |
| **EDL (état des lieux)** | Constat photo d'entrée/sortie, signé par les deux parties. |
| **Wallet** | Portefeuille Ekaaro : solde disponible + montants immobilisés. |
| **Séquestre / immobilisé** | Argent gardé par Ekaaro (caution, garantie d'intervention). Toujours expliqué à l'écran. |
| **Signalement** | Problème signalé par un locataire (plomberie, électricité, nuisance…). |
| **Mandat** | Délégation d'un propriétaire à un agent. |
| **Équipe** | Membres invités sur le compte d'une agence. |
| **KYC** | Vérification d'identité. |
| **FCFA / F** | Monnaie. Format : `75 000 F` (espace insécable). |

Ton éditorial : français, on **vouvoie** l'utilisateur (« Renseignez votre prénom »). Phrases courtes, concrètes, qui disent la **conséquence** (pas « Êtes-vous sûr ? »). **Jamais de chiffres, avis ou taux inventés** dans l'interface réelle.

---

## 6. Le design system

Source : `app/assets/css/main.css` (jetons Tailwind v4 dans `@theme`) + page vivante `/design-system`. Le design a été transcrit depuis le projet de design « Ekaaro — Refonte moderne interfaces immobilières ».

### Principes
- **Vert forêt = confiance, marque, validation.** **Terracotta = argent immobilisé, séquestre, actions chaudes secondaires.**
- **Neutres toujours « sable chaud »**, jamais de gris-bleu froid.
- Rayons généreux, proportionnels à la surface ; ombres douces.
- Chaque montant bloqué est justifié (encadré séquestre).

### Typographies
- **Bricolage Grotesque** (`font-display`) : titres, chiffres clés — **tracking négatif** toujours.
- **Nunito** (`font-body`) : texte courant.
- **Space Mono** (`font-mono`) : montants, identifiants, références, dates compactes.
- Échelle : hero 52 · title-1 32 · title-2 27 · title-3 22 · metric 25 · lead 16.5 · body 15 · body-sm 14 · caption 13 · micro 12 · label 11.5 (capitales espacées, couleur « faint »).

### Couleurs
| Famille | Rôle | Valeurs clés |
|---|---|---|
| **Green** 50→950 | Marque, actions primaires | 500 `#2b8a5c`, 600 `#1f6f4a`, 700 `#1a5d3e`, 900 `#123c29` |
| **Clay** (terracotta) | Séquestre, accent | 500 `#c77f3e`, 50 `#fdf6ec` (fond encadré séquestre) |
| **Sand** (neutres chauds) | Fonds, bordures, textes secondaires | page `#faf8f4`, bordure `#ddd4c4`, texte muted `#7d715d` |
| **Ink** | Texte principal | `#1a1714` |
| **Sémantique** | danger `#a23f26` / warn `#8a6116` / ok `#1f6f4a` / info `#2a6478` | chacun avec `-bg` et `-border` |

Dans les composants, on utilise les **alias sémantiques** (`--surface-card`, `--text-muted`, `--border-subtle`, `--text-money-locked`…) plutôt que les valeurs brutes.

### Rayons, ombres, mouvement
- Rayons : 7 / 11 / 14 / 18 / 20 / 22 / 30 px + pilule.
- Ombres : `hairline`, `card`, `raised`, `panel`, `overlay`, `action` (vert), `accent` (terracotta), `island` (île de navigation, teintée de vert).
- Mouvement : courbe `cubic-bezier(.2,.8,.3,1)` ; durées 0.16 / 0.22 / 0.35 s. Animations maison : `im-fade` (apparition), `im-rise`, `im-pop`, `im-shimmer` (squelettes), `im-sheet-up` (bottom sheet mobile), etc. Sur l'espace public, apparition au défilement via **GSAP** (directive `v-reveal`), **désactivée si l'utilisateur réduit les animations**.

### Refonte sur le modèle de Veep (décembre 2026, en cours)
Le site public a été redessiné en prenant exemple sur [Veep](https://veeep.surge.sh/) (autre produit 41DEVS) : **on reprend ses formes, pas ses couleurs ni sa police**. Ekaaro garde son vert, sa terracotta, ses neutres sable et ses polices.
- **Cartes** : blanches, rayon `rounded-card` (24 px), posées sur l'ombre `shadow-soft` **sans bordure** ; au survol, elles montent légèrement (`shadow-lift`).
- **Boutons** : tous en **pilule** (y compris `CoreButton` en `md` et `lg`). Le bouton principal d'un héros ou d'un appel à l'action porte l'ombre verte `shadow-cta`.
- **Titres de section** : grands (28 à 34 px, 40 à 64 px pour un héros), `font-extrabold`, avec **un mot ou un groupe de mots en vert** (`text-green-600`) : « Logements *à la nuit* », « Explorer *par ville* ».
- **Puces de filtre** : pilules blanches à bordure ; la puce active est **vert foncé plein** (`bg-green-900 text-white`).
- **Tuiles pastel** : `bg-tile-{green,clay,sky,sun,rose,sand}` avec leur encre `text-tile-…-ink`. Ce sont des teintes de la palette Ekaaro, pas des couleurs nouvelles.
- **Rythme de page** : héros en grande carte blanche (titre sur deux lignes dont la seconde en terracotta, sans photos, formes aux angles, trois écrans qui défilent avec points en bas), « Pourquoi Ekaaro » en deux discussions, étapes numérotées sur pastilles pastel, bloc pêche (`bg-clay-50`) pour les propriétaires, pied de page sombre avec grand logo et filigrane.
- **Ce qui nous distingue de Veep** (11/12/2026) : l'en-tête en île et la section « Pourquoi Ekaaro » en discussions, décrits ci-dessous. (Le 23/12/2026, le héros aux photos inclinées a laissé place au héros en carte. Un héros avec des photos glissées dans le titre avait été essayé puis écarté.)
- **En-tête : l'île** (`LayoutSiteHeader`). Une pilule **vert forêt** (`bg-green-950`, ombre `shadow-island`, liseré `ring-white/10` pour rester visible sur les sections sombres) qui flotte au-dessus de la page, centrée, sans barre pleine largeur. Elle porte toujours la recherche et change selon le moment, par des éléments qui s'ouvrent et se ferment en largeur (`LayoutIslandSlot`) :
  - **En haut de page** : logo, recherche, rubriques en liens (Explorer, Louer votre bien, Aide ; à partir de 1280 px), **un seul bouton d'action** crème à flèche terracotta (Se connecter ou Mon espace), puis le menu.
  - **Au défilement**, les rubriques et le texte du bouton d'action s'effacent ; la flèche reste.
  - **Le menu** s'ouvre en panneau vert déplié depuis la pilule (`im-island-open`) : rubriques en grand à gauche, compte à droite, langue et aide en pied.
  - **Sous `lg`**, la même île réduite : logo, résumé de recherche (ouvre la feuille de recherche) et avatar.
- **Choix nuit / mois de l’accueil** (23/12/2026) : deux cartes « Quelques nuits » / « Pour y habiter » au-dessus du titre, chacune avec ce qu’elle implique et son nombre de logements (s’il est sûr). La carte active est vert foncé.
- **Annonces de l’accueil** (23/12/2026) : une ville n’a sa rangée qu’à partir de 3 logements dans le mode choisi ; les autres sont réunies dans « Ailleurs au Bénin » (« Partout au Bénin » si aucune ville n’a la sienne).
- **« Explorer par ville »** (23/12/2026) : mosaïque de photos pour les seules villes qui ont des logements (cinq au plus, la plus fournie en grand, photo d’un de leurs logements) ; les suivantes tiennent sur une ligne « Bientôt ».
- **« Pourquoi Ekaaro »** (23/12/2026) : « La même question, deux réponses ». Deux discussions côte à côte, chez un « propriétaire » inconnu (sable) et avec Ekaaro (vert), dont les messages apparaissent un à un à l’arrivée à l’écran (tous visibles si les animations sont réduites) ; empilées sur mobile. Les échanges sont imaginés et la section le dit ; les réponses ne promettent que ce que l’application fait (pas de restitution de caution en ligne, #57).
- **Espaces locataire, pro et artisan** (grand écran), sur le modèle du tableau de bord organisateur de Veep : **barre latérale fixe** de 264 px (`LayoutSpaceSidebar`, fond `bg-clay-50`) avec la marque (« Pro », « Artisan », rien pour le locataire), une carte d'identité (le compte, ou l'équipe pour laquelle on agit), **une entrée par page** sur sa tuile pastel (l'entrée active devient une carte blanche) et le rappel de vérification en pied. Le locataire y a aussi un bouton « Chercher un logement ». À droite, une **barre de titre** collante (titre de 28 px, notifications, menu du compte), puis les rubriques de la page en **onglets soulignés**. Les pilules restent réservées aux **filtres** à l'intérieur des pages. Sous `lg`, rien ne change (tiroir « Menu », barre d'onglets du bas).
- `/favoris` reste la page unique des favoris, mais un **locataire connecté** la voit dans son tableau de bord (layout choisi par un middleware de la page) ; visiteurs et propriétaires gardent la page publique.
- **Chiffres clés** : tuiles pastel `DataStatTile` (intitulé en capitales, pictogramme dans une pastille blanche, valeur en grand), comme les Finances de Veep. Une teinte par chiffre, `compact` dans une colonne étroite. Ne jamais afficher un chiffre inconnu : « … » au chargement, « — » si la source a échoué. Les petits montants d'une carte (payé, reçu, retenu) passent en encadrés pastel sans bordure.
- **Cartes** des espaces : `rounded-card bg-white shadow-soft`, sans bordure ; les sous-panneaux de formulaire à l'intérieur d'une carte gardent leur fond sable bordé.
- **Cartes sélectionnables** (liste des interventions artisan) : la sélection se marque par un anneau vert (`ring-2 ring-green-600`), plus par une bordure.
- Les trois espaces connectés (locataire, pro, artisan) suivent ces règles.

### Composants (dans `app/components/`)
- `core/` : Button (`primary, secondary, accent, danger, ghost`, `size`, `pill`), Badge (`ok, warn, danger, info`), Avatar, StatValue (tons dont `locked`), Modal, InlineConfirm, LockIcon.
- `forms/` : Input, Select, Toggle, Chip, SegmentedControl, SignaturePad.
- `data/` : PropertyCard, MoneyLine, SkeletonCard.
- `feedback/` : AlertBanner, EmptyState, **EscrowNotice**, Stepper.
- `layout/` : en-têtes, barres d'onglets mobile, BottomSheet, menu de compte, bascule d'espace, notifications, bannières (cookies, téléchargement de l'app), **guide interactif** (`GuideChecklist`, `GuideHint`…).
- `admin/*` : variante dédiée (AdminButton, AdminBadge, AdminModal…) — mêmes idiomes visuels.
- Dossiers métier : `booking`, `tenant`, `pro`, `artisan`, `edl`, `map`, `messaging`, `search`.

Icônes : **Lucide** (`@lucide/vue`), 16–18 px, `stroke-width 1.9`. **Pas d'emoji** (⚠ une partie de l'écran KYC en utilise encore pour les types de pièce — à remplacer à l'occasion).

### Règles qui reviennent partout
1. **Trois états distincts, jamais confondus** : chargement (squelette à la forme du contenu), **erreur** (bandeau + « Réessayer » — une erreur ne ressemble jamais à une liste vide), **vide** (phrase utile ; distinguer « rien » de « aucun résultat pour ces filtres »).
2. **Confirmations en ligne**, à l'endroit de l'action (`InlineConfirm`), avec la conséquence concrète. Une modale est réservée aux **formulaires**.
3. Un seul bouton **primaire** par vue.
4. **Le résultat d'une action dit ce qui s'est passé et qui est prévenu — seulement si c'est vrai.**
5. **Motif obligatoire** pour tout refus, suspension, rejet.
6. **Mobile d'abord** (test à 375 px) : pas de tableau large (les lignes deviennent des cartes), grilles en une colonne, barre d'onglets flottante en bas (`MobileTabBar`), bottom sheets pour les recherches/filtres.
7. Les actions à fort enjeu (paiement, retrait, annulation, résiliation) doivent montrer un **récapitulatif chiffré avant** de confirmer (modèle : `PayInterventionModal`).
8. Les filtres admin vivent dans l'URL.

---

## 7. États et statuts à prévoir dans chaque écran

Chaque ressource a un cycle de vie ; une maquette complète montre **toutes** ces variantes (pastille + actions disponibles).

| Ressource | Statuts |
|---|---|
| Bail | Brouillon · À signer · Entrée à payer · Actif · Préavis · Terminé · Annulé (entrée impayée) |
| Séjour | À payer (compte à rebours) · Délai dépassé · Confirmée · En cours · Terminé · Annulée/expirée |
| Visite | En attente · Confirmée (éventuellement replanifiée) · Refusée · Annulée · Réalisée |
| Candidature | En attente · Retenue · Non retenue · Retirée |
| Signalement | Ouvert · Pris en charge · Résolu · Clôturé · Annulé |
| Intervention artisan | En négociation · Acceptée, à payer · Payée, en cours · Terminée sous garantie · Litige · Clôturée · Annulée |
| Compte | Actif · Restreint · Banni · Vérifié / non vérifié |

Tons des pastilles : `ok` (vert), `warn` (ambre), `info` (bleu-vert), `danger` (rouge brique), `neutral` (sable).

---

## 8. Par où commencer (ordre conseillé)

1. Lance le projet (§9) et ouvre **`/design-system`** : tous les composants en un écran.
2. Lis **[ADMIN-DESIGN.md](ADMIN-DESIGN.md)** : c'est le meilleur résumé des règles de design et de flows.
3. Parcours l'**espace public** : `/`, `/recherche`, un `/biens/:id`, `/louer`.
4. Crée un compte test et fais le **parcours complet locataire** puis **pro** (KYC → publication → visite → bail → paiement).
5. Pages de référence pour le « look » d'un espace : `app/pages/pro/index.vue`, `pro/signalements.vue`, `pro/visites.vue`, `locataire/index.vue`.
6. Regarde les écrans **mobiles** (375 px) : c'est là que l'essentiel du trafic est attendu.

---

## 9. Lancer le projet

Prérequis : Node.js et npm.

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # tests unitaires (Vitest)
```

- L'API est un backend distinct. Le front l'appelle **à travers un proxy** (`/api/proxy/*`, fichier `server/api/proxy/[...path].ts`) car le backend n'autorise pas les appels directs du navigateur (CORS). En local, rien à configurer.
- Un backend de dev est configuré par défaut dans `nuxt.config.ts`. Surcharge possible via `NUXT_API_BASE`.
- Les liens des applications mobiles (App Store / Play Store) sont vides : la bannière affiche « Bientôt ».
- Production : déploiement Vercel (`im-hazel.vercel.app` a servi aux campagnes de test).
- Pour tester les parcours, demande à l'équipe des **comptes de test** (locataire, propriétaire, artisan, admin) : ne crée pas de données dans les comptes partagés sans prévenir, tout est branché sur une vraie API, **pas de mock**.

---

## 10. Technique : ce qu'un designer doit savoir

- **Nuxt 4 / Vue 3**, **Tailwind CSS v4** (jetons dans `main.css`), **Lucide**, **GSAP**, **Leaflet** (cartes).
- Les composants sont **auto-importés** avec le nom du dossier en préfixe : `components/core/Button.vue` s'utilise `<CoreButton>`, `feedback/EscrowNotice.vue` → `<FeedbackEscrowNotice>`.
- Les pages sont routées par fichier : `app/pages/pro/baux/[id].vue` → `/pro/baux/:id`.
- Les titres de page viennent des menus/layouts, pas des pages elles-mêmes (en admin : **une page ne pose pas son propre `<h1>`**).
- Tout ce qui est **affiché doit venir de l'API** : pas de chiffre ni de graphique inventé. Si une donnée n'existe pas côté API, on ne la dessine pas — signale-le plutôt à l'équipe.
- Le serveur peut renvoyer des erreurs avec des **messages métier lisibles** ; les messages d'erreur FR sont centralisés dans `app/utils/apiErrors.ts`.

---

## 11. Ce qui n'est pas fini (pour ne pas designer dans le vide)

Pour les détails : `TEST-CASES.md` (bilan des tests), `BACKEND-ISSUES.md` (limites de l'API).

- **Restitution de la caution** en fin de bail : pas encore gérée dans l'app (« écrivez-nous »). Prévoir l'écran, mais c'est une fonction future.
- **Annulation avec remboursement partiel** d'une réservation confirmée à la nuit : l'API la refuse, le bouton est masqué.
- **Mandats (pro)** : écran largement maquette.
- **Planning artisan** : blocage de disponibilité factice.
- **Pas de filtre « à la nuit / au mois »** dans la recherche (manque côté API).
- **Pas d'état « brouillon »** pour un bien.
- **Pas de date d'intervention** ni de disponibilités d'artisan côté API.
- **Applications mobiles** : pas encore publiées (bannière « Bientôt »).
- **Faux avis** sur `/louer` : affichés **en développement seulement**, jamais en production, en attendant de vrais témoignages.

---

## 12. Documents du dépôt à connaître

| Fichier | Contenu |
|---|---|
| [ADMIN-DESIGN.md](ADMIN-DESIGN.md) | Règles de design et de flows (briques, états, confirmations). **À lire en premier.** |
| [TEST-CASES.md](TEST-CASES.md) | Cas de test et bilan des problèmes d'UX connus. |
| [INTEGRATION-TESTS.md](INTEGRATION-TESTS.md) | Journal d'intégration lot par lot (historique des décisions). |
| [BACKEND-ISSUES.md](BACKEND-ISSUES.md) | Manques et bugs de l'API qui limitent certains écrans. |
| `public/images/ekaaro/` | Logo « maison au soleil levant » (toit et horizon crème, soleil terracotta, tuile vert forêt ; mot « ekaaro » en minuscules, Bricolage Grotesque 800), favicon, icône, filigrane (SVG). `public/images/logo.png` : la même icône en carré plein de 512 px (écran d'accueil du téléphone, image de partage). |
| `public/images/hero/` | Images du bandeau d'accueil. |

*Une question sur un parcours ? Le plus fiable est de le rejouer dans l'app avec un compte de test, puis de lire la page correspondante dans `app/pages/<espace>/`.*

### Recherche (23/12/2026)
- Plus de mode « Tous » ni de recherche par mots-clés : « Quelques nuits » ou « Pour y habiter » (dernier choix du visiteur), puis ville, quartier, chambres et « Plus » (eau, compteur), appliqués aussitôt.
- **Budget** (`SearchBudgetHistogram`) : curseur avec la répartition des prix, qui garde la même taille quel que soit le nombre d’annonces ; il se réduit à une barre collée sous l’en-tête au défilement. La répartition est reconstituée par une dizaine de requêtes de comptage : à faire calculer par l’API quand le trafic montera.

### Page d’un propriétaire (vitrine, 23/12/2026)

- Sur l’ossature d’une page de groupe Meetup, avec nos données : en tête une photo de ses logements sur une seconde carte, son visage avec la maison terracotta, note, villes et partage ; barre flottante « À propos / Logements / Avis » avec « Écrire ».
- Logements rangés « Pour y habiter » et « Pour quelques nuits » ; avis réunis de ses biens (moyenne, répartition, commentaires) ; à droite « Ce qu’Ekaaro contrôle » et « Ses quartiers ».
- Pas de pastille « vérifié » : une phrase qui dit ce qui a été contrôlé.

### Fiche d’un logement (23/12/2026)

- Après plusieurs essais (façon Meetup, visite en statuts, photo + onglets, trois habillages), **retour à l'interface d'origine**. Ne pas reproposer ces pistes.
- Seul changement gardé : chaque état vide a son pictogramme (`FeedbackEmptyState`).
