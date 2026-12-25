# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Variables d'environnement

Toutes facultatives : sans elles, l'application prend les valeurs de `runtimeConfig` dans `nuxt.config.ts`.

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `NUXT_API_BASE` | API de développement | URL de l'API appelée par le proxy serveur (`server/api/proxy`). |
| `NUXT_PUBLIC_APP_STORE_URL` / `NUXT_PUBLIC_PLAY_STORE_URL` | vides | Liens de la bannière « Téléchargez l'application » ; vides, elle affiche « Bientôt ». |
| `NUXT_PUBLIC_PRO_ADVANCED` | `false` | Interrupteur V1 de l'espace pro. À `false`, la rubrique Artisans est masquée du menu (barre latérale et menu mobile) ; sa page reste accessible par URL (notifications). Mettre `true` pour la réafficher. Mandats est masquée dans tous les cas (`app/utils/proNav.ts`). |

## Comptes de test locaux (API factice)

Pour voir les espaces connectés sans toucher à l'API de développement partagée, une API factice locale simule l'authentification (`scripts/mock-api/`). Deux terminaux (si le navigateur n'atteint pas le front, lancez-le avec `npm run dev -- --host 127.0.0.1` : Nuxt peut n'écouter qu'en IPv6) :

```bash
npm run mock:api                                          # http://localhost:4010
NUXT_API_BASE=http://localhost:4010/v1/api npm run dev    # le front, branché dessus
```

Connexion : un e-mail de `scripts/mock-api/accounts.json` (locataire, propriétaire + locataire, artisan non vérifié, locataire non vérifié, compte tout neuf pour voir l'inscription — remis à neuf à chaque redémarrage de l'API factice), puis le code à usage unique indiqué dans ce même fichier. Sont simulés : l'authentification, le compteur de messages non lus, les notifications (vides), les listes de référence (types, villes, quartiers) et de quoi essayer le paiement direct — le locataire de test a un loyer de 90 000 F à payer et 30 000 F sur son portefeuille, le compte « nouveau » a une caution et une avance à payer, et un second bail à signer (la signature fonctionne). Paiements en bac à sable : MTN et Moov sont confirmés au bout de 6 secondes, FedaPay quand sa page simulée s'ouvre. L'accueil pro du propriétaire de test affiche des chiffres plausibles (2 biens, 3 logements loués sur 5, un loyer en retard). Le locataire de test a aussi des démarches à suivre dans « Mes démarches » : deux visites, deux candidatures, trois séjours (dont un à payer) et une demande de logement avec deux propositions. Trois annonces publiques (Cotonou et Abomey-Calavi, à la nuit et au mois) font vivre l'accueil, la recherche, l'annonce, les favoris (deux au démarrage pour le locataire de test) et le bloc « Bon retour » de l'accueil connecté ; le bien du bail de test (Résidence Étoile) a aussi sa fiche, hors recherche, pour la photo de « Mes logements ». Le locataire de test a deux logements en liste d'attente (l'un libéré, l'autre non), et peut candidater à la villa des Cocotiers (sa précédente candidature a été refusée ; 15 000 F de frais de dossier, affichés hors du total) : la candidature s'enregistre et le message reçu par le propriétaire s'affiche dans le terminal de l'API factice. Le propriétaire de test reçoit trois candidatures en attente (la locataire de test et deux candidats fictifs, dont un avec une date d'emménagement passée) : retenir prépare un bail brouillon et refuse les autres candidatures du logement, refuser envoie le message au candidat (affiché dans le terminal). Il retrouve ses logements dans « Tarifs et disponibilité » : grille modifiable (ajout, modification, suspension, retrait), blocage de dates, liste d'attente du F3 loué et du studio. Côté propriétaire, il a aussi de quoi voir chaque écran de l'espace pro : une équipe (un membre, une invitation en attente dont le lien `/invite/tok-invite-1` s'ouvre sans connexion ; une invitation ne s'accepte qu'avec le compte de l'adresse invitée), des artisans (un poste ouvert et ses candidatures, une intervention convenue à payer, une en cours, une terminée sous garantie, une close, un annuaire, des partenariats), cinq séjours et trois codes promo, trois mandats d'agent, trois signalements, des états des lieux à créer, remplir, envoyer et signer, et un portefeuille de 120 000 F avec son historique et une demande de retrait en attente (un nouveau retrait bloque le montant, l'annulation le rend). L'artisan de test retrouve les mêmes interventions de son côté (candidater, faire une offre, terminer, avis, partenariats) et 36 000 F sur son portefeuille. Les autres comptes que le locataire de test n'ont ni démarche, ni favori, ni conversation : de quoi voir les écrans vides. Le profil se modifie ligne par ligne (nom, champs chiffrés, budget, zones, mot de passe avec codes de secours, notifications) ; la suppression de compte est toujours refusée. Les autres routes répondent 404 : les pages concernées affichent leur état d'erreur — un seul bandeau « Une partie de la page n'a pas pu se charger » quand le reste s'affiche. Le terminal de l'API factice signale chaque route non simulée (« route non simulée (404) »). Les données reviennent à zéro à chaque redémarrage de l'API factice.

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.
