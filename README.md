# MyLibrary

Suivi de mes collections de mangas, en français.

Le projet reprend la stack et les conventions de
[MyCards](https://github.com/xPhoeNiXiSx/MyCards).

Une barre d'onglets en bas mène aux deux collections — **Mangas** et
**Jeux** —, aux feuilles de **Scores** et au **Compte**.

Côté mangas, deux écrans :

- **`/`** — une carte par série, avec la couverture du prochain tome à
  acheter, le compteur (84/108), une barre de progression et les trous
- **`/series/[id]`** — tous les tomes en cases numérotées : possédé, manquant
  (un trou sous le plus haut possédé) ou pas encore acheté. Un toucher coche ou
  décoche

Et **`/series/nouvelle`** pour ajouter une série : recherche par titre, puis
éditeur français et « j'ai déjà les tomes 1 à… ».

Côté jeux de société :

- **`/jeux`** — la collection, les envies et les jeux prêtés, en cartes ou en
  liste (le choix est gardé en base, `jeux.vue`), filtrable par nombre de
  joueurs et par durée
- **`/jeux/[id]`** — la fiche : joueurs, durée, âge, extensions à cocher, prêt
  en cours, parties jouées
- **`/jeux/nouveau`** — recherche BoardGameGeek, ou saisie à la main

Onglet **Scores** :

- **`/scores`** — feuilles de score : une partie (rami, tarot…), ses joueurs et
  leurs points de départ, puis une ligne par manche ; totaux, classement et
  écarts entre joueurs se calculent seuls. Le moins de points mène par défaut,
  comme au rami. Des points de départ non nuls comptent comme la manche 1.
  Chaque partie porte une date (aujourd'hui par défaut, modifiable) et est
  rangée en « Rami » ou « Autres jeux », filtrables. Le
  premier donneur se choisit à la création, puis la donne passe au joueur
  suivant dans l'ordre de la table. Un seuil de défaite (500 par défaut, le
  plus courant au rami) signale qui a perdu.
  `/scores/nouvelle?categorie=rami&j=Anaïs:108&j=Maman:26&donneur=Maman`
  pré-remplit la création d'une partie déjà commencée. Les anciennes adresses
  `/jeux/scores/…` redirigent ici (`next.config.ts`).

## Jeux de société

Un jeu voulu et un jeu possédé sont la même ligne (`games.status`) : l'achat
n'est qu'une bascule. Les extensions sont rattachées à leur jeu
(`game_expansions`), possédées ou voulues ; les voulues apparaissent dans les
envies. Un jeu n'a qu'un prêt en cours à la fois (`game_loans`, index unique
partiel sur les prêts sans date de retour). Une partie garde sa date, le
nombre de joueurs, le gagnant et les extensions utilisées (`game_plays`).

Filtres : un jeu « 3–4 joueurs » est un jeu jouable à 3 ou à 4 ; « < 1 h »
porte sur la durée maximale. Un jeu dont l'info manque n'apparaît pas quand
on filtre dessus — mieux vaut un jeu absent qu'un jeu qui ne tient pas dans
la soirée.

**BoardGameGeek** (`lib/bgg.ts`) fournit la fiche et le visuel. Depuis juillet
2025 son API exige une application enregistrée (boardgamegeek.com/applications)
et son jeton, à mettre dans `BGG_API_TOKEN`. Sans jeton, tout fonctionne et le
jeu se saisit à la main. BGG listant tous les éditeurs du monde, un éditeur
français connu est préféré quand il y en a un.

## Séries et tomes

On ne stocke que les numéros cochés (`owned_volumes`). Le reste se déduit
(`progressOf` dans `lib/series.ts`) :

- **prochain tome** — celui qui suit le plus haut possédé, sauf si la série
  est à jour ;
- **tomes manquants** — les trous en dessous du plus haut possédé ;
- **complète** — tous les tomes parus cochés.

Le **nombre de tomes parus** vient des sources en ligne (`volumes_auto`) et
se corrige à la main dans « Modifier la série » (`volumes_manual`), qui fait
alors autorité. Vider le champ rend la main aux sources.

## Sources en ligne

Interrogées côté serveur uniquement (`lib/sources.ts`), à l'ajout d'une série,
puis une fois par semaine à l'ouverture de sa page — après la réponse, pour
ne pas faire attendre l'affichage — ou sur « Actualiser maintenant ».

- **Google Books** — l'édition française : nombre de tomes parus en France et
  vraies couvertures. Ne sont retenus que les résultats en français, chez
  l'éditeur indiqué, déjà parus (une précommande ne doit pas devenir le
  prochain tome), et dont le titre est celui de la série suivi du seul numéro
  (« One Piece Party 3 » n'est pas le tome 3 de One Piece).
- **MangaDex** — recherche des séries, auteur, statut, et une couverture par
  tome (française si elle existe, sinon japonaise). Son nombre de tomes est
  celui du Japon, souvent en avance : il ne sert qu'à défaut de Google Books,
  et ne remplace jamais un compte français déjà relevé.

Les couvertures sont gardées en base (`volume_covers`) : l'accueil n'appelle
aucune source. Une ligne sans adresse veut dire « cherché, rien trouvé » ; une
vignette numérotée s'affiche alors. La couverture française remplace la
japonaise, jamais l'inverse.

**L'application entière est privée.** Toute route autre que la page de
connexion redirige vers celle-ci tant que la session n'est pas ouverte. La
fermeture se fait dans `proxy.ts`, en amont du rendu, pour qu'une route
ajoutée plus tard soit fermée par défaut plutôt que publique par oubli.

La connexion est freinée : au-delà de 5 mots de passe faux en 15 minutes
depuis une même adresse, elle est refusée jusqu'à la fin de la fenêtre
(`lib/throttle.ts`). Les échecs sont comptés en base, une fonction serverless
ne gardant rien en mémoire d'un appel à l'autre.

## Stack

- **Next.js 16** (App Router) + React 19 + TypeScript
- **Postgres** (Neon), via `@neondatabase/serverless`
- Tests de la couche données sur **PGlite** (Postgres en mémoire)
- Hébergement **Vercel**, fonctions en région `fra1`

## Design

Direction « Verre doux », maquettée dans Figma (page « C · Verre doux — v2
équilibrée ») :

- **Thème sombre uniquement** — nuit ardoise `#0b1013`, pas de variante claire,
  `:root` déclare `color-scheme: dark`.
- **Deux teintes de sens** — menthe `#5eead4` pour l'action et le possédé,
  lilas `#c4b5fd` pour ce qui manque (trous, prêts), pêche `#fdba8c` pour les
  envies.
- **Verre givré** — cartes en voile clair sur une aurore floue (menthe et lilas
  côté mangas, lilas et pêche côté jeux), arrondis de 22 à 28 px.
- **Typographie** — Plus Jakarta Sans pour tout le texte, Instrument Serif en
  italique réservé aux chiffres et à quelques accents (« Tome *87* », l'emprunteur
  d'un prêt). Trois tailles de titre seulement.
- **Une carte forte par écran** — le prochain achat, les trois repères d'une
  série, « Ce soir », la boîte d'un jeu ; le reste en lignes et grilles
  régulières sur une grille de 20 px.
- **Marque** — un livre menthe et un dé lilas posés l'un contre l'autre
  (`app/brand.tsx`, `app/icon.svg`). Les icônes d'écran d'accueil
  (`app/apple-icon.png`, `public/icon-*.png`) sont rendues depuis le SVG.

Sans image trouvée, couvertures et boîtes sont dessinées : un dégradé tiré du
titre (`app/art.ts`), toujours le même pour une même série ou un même jeu.

Les couleurs vivent dans les variables de `app/globals.css`. Les polices
passent par `next/font` ; leur repli est écrit dans `var(--font-body, …)` et
pas dans une déclaration de `:root`, qui a la même spécificité que la classe
posée par `next/font` et pourrait l'écraser.

## Développement

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # build de production
npm run typecheck  # tsc --noEmit
npm test           # couche données, sur un Postgres en mémoire (PGlite)
```

Les tests appliquent le vrai schéma, par le même code que la production, et
rejouent les requêtes réelles contre un Postgres embarqué : seul le pilote
change. Pas besoin de base ni de réseau pour les lancer.

## Configuration

Trois variables d'environnement (plus deux facultatives), à définir dans Vercel (Settings →
Environment Variables) et dans un `.env.local` pour le développement :

| Variable       | Rôle                                                        |
| -------------- | ----------------------------------------------------------- |
| `DATABASE_URL` | Chaîne de connexion Postgres (Neon)                          |
| `APP_PASSWORD` | Mot de passe unique d'accès à l'application                  |
| `AUTH_SECRET`  | Clé de signature du cookie de session — une valeur aléatoire |
| `GOOGLE_BOOKS_API_KEY` | Facultative. Sans clé, Google Books limite fortement les requêtes |
| `BGG_API_TOKEN` | Facultative. Jeton BoardGameGeek pour chercher les jeux et leurs visuels |

Tant qu'elles manquent, l'accueil affiche un écran expliquant ce qui manque
plutôt que de planter. Générer un secret : `openssl rand -base64 32`.

### Créer la base

1. Vercel → onglet **Storage** → **Create Database** → **Neon** (offre gratuite)
2. Vercel injecte `DATABASE_URL` dans le projet
3. Redéployer, se connecter, puis cliquer **Initialiser la base** sur l'accueil

Aucun SQL à exécuter à la main. Le schéma vit dans `lib/schema.ts` et l'app
l'applique elle-même, parce que la base n'est joignable que depuis les
fonctions serveur.

Pour les évolutions : ajouter une instruction idempotente dans
`SCHEMA_STATEMENTS`, déployer, puis lancer **Appliquer les migrations** depuis
**Mon compte**. Rien n'est jamais supprimé, le rejeu est sans effet. Le
panneau indique la date du dernier passage (`migrations.last_run` dans
`app_settings`).

## Architecture

| Chemin               | Rôle                                                       |
| -------------------- | ---------------------------------------------------------- |
| `app/page.tsx`       | Accueil : les séries et le prochain tome à acheter         |
| `app/series/`        | Page d'une série, grille des tomes, ajout, actions serveur |
| `app/cover.tsx`      | Couverture d'un tome, ou vignette numérotée à défaut       |
| `app/jeux/`          | Jeux : liste, fiche, ajout, actions serveur                |
| `app/tab-bar.tsx`    | Barre d'onglets fixée en bas : Mangas, Jeux, Compte        |
| `app/compte/`        | Compte : déconnexion, application des migrations           |
| `app/login/`         | Connexion par mot de passe                                 |
| `app/db-screens.tsx` | Écrans d'attente de la base, partagés par les pages        |
| `app/masthead.tsx`   | En-tête commun                                             |
| `app/manifest.ts`    | Manifeste : ouverture plein écran depuis l'écran d'accueil |
| `proxy.ts`           | Ferme toute l'application derrière la session              |
| `lib/db.ts`          | Accès Postgres, injection de la base de test, migrations   |
| `lib/schema.ts`      | Schéma Postgres, idempotent, appliqué par l'app elle-même  |
| `lib/session.ts`     | Signature et vérification du cookie, sans `next/headers`   |
| `lib/auth.ts`        | Session par mot de passe unique                            |
| `lib/throttle.ts`    | Limite des essais de connexion, par adresse                |
| `lib/series.ts`      | Séries, tomes cochés, couvertures, calcul du prochain tome |
| `lib/sources.ts`     | Google Books et MangaDex — serveur uniquement              |
| `lib/refresh.ts`     | Actualisation d'une série depuis les sources               |
| `lib/games.ts`       | Jeux, extensions, prêts, parties, filtres de la liste      |
| `lib/scores.ts`      | Feuilles de score : joueurs, manches, classement           |
| `lib/bgg.ts`         | BoardGameGeek — serveur uniquement                         |
| `lib/format.ts`      | Mises en forme utilisables côté navigateur                 |
| `lib/money.ts`       | Montants en centimes, formatage et saisie en euros         |

## Déploiement

Relier le dépôt à un projet Vercel via l'intégration GitHub : un push sur
`main` déploie en production. Si Vercel affiche « No Production
Deployment » alors que le dépôt est bien relié, c'est qu'aucun push n'a eu
lieu depuis la liaison : le prochain push sur `main` le déclenche. Les fonctions serveur sont épinglées sur
**Francfort** (`fra1`, voir `vercel.json`) : créer la base Neon dans la même
région, sans quoi chaque requête SQL ferait un aller-retour transatlantique.

## Suite

- Identité visuelle propre : nom affiché, logotype, favicon
