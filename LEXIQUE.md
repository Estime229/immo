# Lexique Ekaaro

Un seul mot par notion, partout où l'utilisateur lit du texte : pages, modales, menus, messages
d'erreur, notifications, e-mails, PDF. Ce fichier fait référence ; en cas de doute, il l'emporte
sur l'habitude du code.

Le code (noms de variables, routes, champs de l'API) ne suit pas ce lexique : `booking`, `lease`,
`landlord`, `wallet` restent tels quels. Les adresses des pages (`/pro/baux`, `/locataire/wallet`…)
ne changent pas non plus : des notifications et des e-mails déjà envoyés pointent dessus.

## Les deux façons de louer

| Notion | On écrit | On n'écrit plus |
|---|---|---|
| Logement meublé loué à la nuit, réservé en ligne | **séjour** (« Réserver un séjour », « Mes séjours ») | courte durée, court séjour, location saisonnière, « à la nuit » employé comme nom d'offre |
| Logement loué au mois, avec un bail | **location** (« Ma location », « Candidater pour cette location ») | longue durée, location mensuelle, « au mois » employé comme nom d'offre |
| Le contrat d'une location | **bail** (« Contrat de bail », « Signer le bail ») | contrat de location, lease |
| L'acte de réserver un séjour | **réserver** (verbe) ; l'objet réservé reste « le séjour » | « la réservation » quand on parle du séjour lui-même (« Mes réservations » → « Mes séjours ») |

- Le prix porte toujours son unité : « 15 000 F / nuit », « 90 000 F / mois ».
- Le sélecteur de l'accueil et de la recherche affiche « Séjour · à la nuit » et « Location · au mois » :
  le nom d'offre d'abord, l'unité de prix ensuite.
- Menu pro : « Accueil », « Mes biens », « Candidats » (avant la signature), « Locations » (après : baux,
  séjours, états des lieux, signalements), « Argent », « Messages ». Menu locataire : « Accueil », « Ma
  location », « Mes démarches », « Messages », « Compte ». Menu artisan : « Accueil », « Interventions »,
  « Argent », « Messages », « Compte ».
- Le premier bloc des trois accueils s'appelle « À faire ».

## Les personnes

| Notion | On écrit | On n'écrit plus |
|---|---|---|
| Celui qui met en location (séjour comme location) | **propriétaire** | bailleur, hôte, landlord |
| Celui qui loue (séjour comme location) | **locataire** | voyageur, client, occupant |
| Locataire qui postule à une location | **candidat** (« Retenir ce candidat ») | — |
| Gestionnaire mandaté par un propriétaire | **agent** | mandataire |
| Professionnel qui fait des travaux | **artisan** | prestataire |
| Personne à l'origine d'une intervention | son rôle : « le propriétaire » ou « le locataire » | demandeur |

## Le logement

| Notion | On écrit | On n'écrit plus |
|---|---|---|
| Ce que possède le propriétaire (immeuble, villa, résidence) | **bien** (« Mes biens ») | propriété |
| Ce qui se loue dans un bien (appartement, studio, chambre) | **logement** | unité, lot |
| La page publique d'un logement | **annonce** | « fiche » pour la page publique (la « fiche du bien » de l'espace pro, qui sert à le gérer, garde son nom) |

## L'argent

| Notion | On écrit | On n'écrit plus |
|---|---|---|
| L'argent de l'utilisateur chez Ekaaro | **portefeuille** (« Mon portefeuille », « Recharger mon portefeuille ») | wallet |
| Ce qu'il contient, en un seul montant | **solde** | balance, tirelire, épargne, part réservée au logement, part libre |
| Le premier paiement d'un bail | **caution et avance** (« Payer la caution et l'avance », détail des montants en dessous) | paiement d'entrée, entrée dans les lieux (pour l'argent) |
| Somme versée en garantie, rendue en fin de bail | **caution**, **gardée par Ekaaro** | séquestre, séquestrée, dépôt de garantie |
| Mois de loyer versés à l'entrée, utilisés si une échéance n'est pas payée | **avance** | tampon d'avance |
| Loyers versés à l'avance, utilisés en premier sur les prochaines échéances | **loyers payés d'avance** | loyers prépayés, tampon |
| Une date de loyer | **échéance** | facture (sauf dans le code) |
| Ce qu'Ekaaro garde d'un séjour jusqu'au départ | **retenu par Ekaaro jusqu'au départ** | séquestre |
| Impôt du propriétaire sur les loyers reçus | **impôt sur les loyers (IRF)** à la première mention, puis « impôt sur les loyers » | impôt sur les revenus fonciers |
| Impôt annuel sur un bien, même vide | **taxe foncière (TFU)** à la première mention, puis « taxe foncière » | taxe foncière unique |
| Bien pris en compte dans l'estimation des impôts | **bien compté** (« Compter ce bien ») | bien inclus, dossier fiscal |

- Montants : « 90 000 FCFA » dans les phrases et les récapitulatifs de paiement ; « 90 000 F » sur les
  cartes, pastilles et graphiques, où la place manque. Jamais « XOF ».
- Mobile Money : « Mobile Money (MTN ou Moov) » à la première mention d'un écran, puis « Mobile Money ».

## Les démarches

| Notion | On écrit | On n'écrit plus |
|---|---|---|
| Tout ce que fait un locataire pour obtenir un logement (visite, candidature, bail à signer, séjour, demande de logement), suivi logement par logement | **démarche** (« Mes démarches ») | suivi, dossier, parcours |
| Ce qu'un locataire publie pour dire ce qu'il cherche | **demande de logement** (onglet court côté propriétaire : « Demandes ») | demande seule dans un titre |
| Constat de l'état du logement à l'entrée et à la sortie | **état des lieux** | EDL |
| Vérification de la pièce d'identité | **vérification d'identité**, « identité vérifiée » | KYC |
| Annonce du départ par le locataire | **préavis** | — |
| Problème signalé par un locataire | **signalement** | ticket, incident |
| Travaux confiés à un artisan | **intervention** (« Mes interventions » côté artisan aussi) | mission, prestation |
| Code à 6 chiffres envoyé par email pour entrer | **code** (« Recevoir un code par email ») | OTP, code de vérification |
| Codes donnés à la création du mot de passe, pour le cas où l'email est perdu | **codes de secours** | codes de récupération |

## Ton

- Vouvoiement, phrases courtes, verbes d'action sur les boutons (« Payer », « Réserver », « Retenir ce
  candidat »).
- Pas d'anglicismes à l'écran : portefeuille, vérification d'identité, arrivée et départ (pas check-in).
- Dire ce qui va se passer plutôt que décrire le système : « Le loyer est payé automatiquement à chaque
  échéance » plutôt que « Prélèvement automatique activé sur le tampon ».

## Libellés courts autorisés

Là où la place manque (onglets de la barre mobile, onglets de page), un libellé court est admis s'il
ne crée pas d'ambiguïté :

- Barre mobile de l'artisan : « Travaux » pour « Mes interventions » (« Interventions » ne tient pas
  dans un onglet à 390 px).
- Onglet de l'espace pro : « Demandes » pour « Demandes de logement ».
- Type de mouvement du portefeuille : « Recharge » (versement par Mobile Money).

## Homonymes à éviter

- La pièce principale d'un logement s'appelle « salon » (et non « séjour », réservé à l'offre à la nuit).

