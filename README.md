# Journal Trading

Journal de trading payant (SaaS) centré sur la psychologie : le trader saisit ses trades,
voit ses résultats et découvre ce que ses émotions lui coûtent. Squelette généré avec
[Better-T-Stack](https://better-t-stack.dev) puis complété (paiements, notifications, tâches de fond).

> Règle actuelle : rien qui coûte de l'argent à l'usage. Le coach IA est **reporté** : son code
> (`packages/ai`, routeur `coach`) est prêt mais n'est utilisé nulle part dans le site, et
> reste inactif sans `OPENAI_API_KEY`. Les analyses sont calculées sans IA.

> L'ancien prototype (page HTML unique) est conservé dans `legacy/index.html`.

## Stack

| Rôle             | Technologie                                                            |
| ---------------- | ---------------------------------------------------------------------- |
| Monorepo         | Bun workspaces + Turborepo                                             |
| Front            | Next.js 16, React 19, Tailwind 4, shadcn/ui (`packages/ui`)            |
| API              | Hono (runtime Bun) + tRPC, typée de bout en bout                       |
| Base de données  | PostgreSQL 18 + Drizzle ORM (migrations SQL versionnées)               |
| Auth             | Better-Auth (e-mail + mot de passe)                                    |
| Paiement         | Whop (`@whop/sdk`) : checkout, webhooks signés, abonnements            |
| IA (reportée)    | OpenAI Agents API (bêta, SDK `openai`) avec function tools sur la base |
| Tâches de fond   | pg-boss (file de jobs stockée dans Postgres, pas de Redis)             |
| Notifications    | in-app (table + temps réel SSE via LISTEN/NOTIFY) + e-mail SMTP        |
| E-mails en local | Mailpit                                                                |
| Config           | Varlock (`.env.schema` validés et typés)                               |
| Qualité          | Biome (lint + format), Husky + lint-staged                             |
| Déploiement      | Dockerfiles + docker-compose (cible : VPS)                             |

## Structure

```
apps/
  web/            Front Next.js (port 3001)
  server/         API Hono : /trpc, /api/auth, /api/notifications/stream, /webhooks/whop (port 3000)
  worker/         Consommateur pg-boss : e-mails, webhooks Whop, bilans IA planifiés
packages/
  db/             Schéma Drizzle, relations, migrations (src/migrations), script migrate.ts
  api/            Routeurs tRPC + procédures public / protected / paid
  auth/           Configuration Better-Auth
  ai/             Coach IA : client OpenAI, instructions, function tools
  payments/       Client Whop, checkout, vérification et synchro des webhooks
  notifications/  notify(), diffusion temps réel, mailer SMTP
  jobs/           Files pg-boss et contrat de données des jobs
  ui/             Composants shadcn/ui partagés
  config/         tsconfig de base
legacy/           Ancien site statique
```

## Base de données

| Domaine                | Tables                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Auth (Better-Auth)     | `user`, `session`, `account`, `verification`                                                                                                                       |
| Abonnement             | `subscription` (copie des memberships Whop), `webhook_event` (journal + anti-doublon)                                                                              |
| Offres du paywall      | `offer` (Essentiel, Pro…), `offer_price` (mensuel / annuel, plan Whop associé)                                                                                     |
| Onboarding             | `trader_profile` (réponses aux 4 questions d'après-inscription)                                                                                                    |
| Trading                | `trading_account` (perso, challenge, financé, démo), `setup`, `trade` (avec check-in, score et provenance), `trade_import`, `trade_attachment`, `tag`, `trade_tag` |
| Journal et psychologie | `journal_entry` (journal du jour), `psych_checkin` (check-ins hors trade, pas encore utilisé)                                                                      |
| IA                     | `ai_conversation` (↔ session OpenAI), `ai_message`, `ai_insight` (bilans, profil psy)                                                                              |
| Notifications          | `notification`, `notification_preference`                                                                                                                          |

Workflow des migrations :

```bash
# 1. modifier packages/db/src/schema/*.ts
bun run db:generate     # génère le SQL dans packages/db/src/migrations
bun run db:migrate      # l'applique à la base locale
```

`db:push` existe aussi pour prototyper sans migration. Ne l'utilise jamais en production.

## Démarrer en local

Prérequis : Bun ≥ 1.4, Node ≥ 22.22 (outillage), Docker (OrbStack ou Docker Desktop).

```bash
bun install
bun run infra:up        # Postgres (5432) + Mailpit (http://localhost:8025) + Adminer (http://localhost:8080)
bun run db:migrate      # crée les tables
bun run db:seed         # crée les offres du paywall (prix provisoires)
bun run dev             # web + server + worker
```

- Front : http://localhost:3001
- API : http://localhost:3000
- E-mails capturés : http://localhost:8025
- Explorateur de base : Adminer sur http://localhost:8080 (système PostgreSQL, serveur `postgres`,
  utilisateur `postgres`, base `journal-trading`, mot de passe = `POSTGRES_PASSWORD` du
  `docker-compose.yml`). Adminer est en profil `dev` : il ne démarre jamais en production.
  `bun run db:studio` (Drizzle Studio) marche aussi, mais Chrome bloque parfois son accès à localhost.

### Variables d'environnement

Le schéma de chaque app est dans son `.env.schema` (versionné). Les valeurs locales vont dans
`apps/server/.env` et `apps/web/.env` (ignorés par git). Le worker importe la config du serveur.
`bunx varlock load` affiche la configuration résolue en masquant les secrets.

En développement, OpenAI et Whop sont optionnels : sans clé, les routes concernées
renvoient une erreur explicite. En production, ces clés sont obligatoires :

| Variable                                    | Où la trouver                                                                             |
| ------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `OPENAI_API_KEY`                            | platform.openai.com. La clé doit avoir les droits `api.agents.*` et `api.responses.write` |
| `WHOP_API_KEY`                              | sandbox.whop.com/dashboard/developer (dev), whop.com/dashboard/developer (prod)           |
| `WHOP_WEBHOOK_SECRET`                       | secret du webhook (préfixe `ws_`) pointant vers `/webhooks/whop`                          |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | identifiant OAuth Google Cloud, redirection `{BETTER_AUTH_URL}/api/auth/callback/google`  |

Les plans Whop ne sont pas des variables d'environnement : chaque prix du paywall a le sien,
dans `offer_price.whop_plan_id` (à remplir via Adminer). Tant qu'il est vide,
le bouton de paiement de ce prix affiche « paiement pas encore activé ».

Pour recevoir les webhooks Whop en local, expose le port 3000 avec un tunnel
(cloudflared, ngrok…) et déclare `https://<tunnel>/webhooks/whop` dans le sandbox Whop.

## Fonctionnement

### Parcours d'un nouvel utilisateur

`/` (landing) → `/login` (inscription) → `/onboarding` (4 questions, stockées sans calcul)
→ `/diagnostic` (profil personnalisé + aperçu flouté) → `/abonnement` (paywall) → `/dashboard`.

L'espace connecté (`(app)`) applique le hard paywall : sans réponses, retour à l'onboarding ;
sans abonnement actif, retour au paywall. En développement, le paywall propose un bouton
« accès de test » (`billing.devGrantAccess`, refusé hors `NODE_ENV=development`).

### Journal de trading (phase 1)

Pages de l'espace abonné (`apps/web/src/app/(app)`) :

| Page              | Contenu                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------- |
| `/dashboard`      | Résultat net, taux de réussite, profit factor, drawdown, courbe cumulée, calendrier du mois |
| `/trades`         | Liste filtrable (compte, résultat, sens, symbole, dates), filtres dans l'URL, pagination    |
| `/trades/nouveau` | Saisie rapide : compte, symbole, sens, date et résultat obligatoires, le reste facultatif   |
| `/trades/[id]`    | Modification et suppression d'un trade                                                      |
| `/comptes`        | Comptes de trading : création, modification, archivage, suppression                         |

Routeurs tRPC (réservés aux abonnés, `paidProcedure`) : `accounts`, `trades` et `stats`.

Règles de calcul :

- `trade.pnl` est le résultat **net** (gain ou perte saisi − frais), dans la devise du compte.
- Le R multiple se calcule sur les prix : (sortie − entrée) ÷ (entrée − stop), signé selon le sens.
  Il ne dépend pas de la valeur du point, donc il marche pour tous les marchés.
- Un trade est daté par sa clôture, ou par son ouverture s'il n'a pas d'heure de clôture.
  Les jours (calendrier, courbe, filtres) sont calculés dans le fuseau horaire du navigateur.
- Les statistiques ne mélangent jamais deux devises : « tous les comptes » existe par devise.
- Un compte archivé n'est plus proposé à la saisie, mais ses trades restent dans les stats.
- Le calcul des indicateurs est une fonction pure : `packages/api/src/stats.ts`.

### Psychologie (phase 2)

| Page        | Contenu                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------- |
| `/journal`  | Avant la séance : piège n°1 (onboarding), plan, humeur, énergie, sommeil. Après : bilan, trades perdants et leur raison |
| `/emotions` | Coût des émotions : trades émotionnels vs calmes, résultats par émotion, score, jour et heure                           |

Le formulaire de trade contient un **check-in émotionnel** : émotion avant d'entrer, intensité (1 à 5),
plan suivi, stop placé, taille respectée, sortie conforme, ressenti après la sortie. Il est stocké sur
la ligne `trade` (`emotion_before`, `emotion_intensity`, `followed_plan`…).

**Score sur 100** (`packages/api/src/score.ts`, module pur partagé par l'API et le formulaire) :

| Partie      | Poids | Critères                                                                          |
| ----------- | ----- | --------------------------------------------------------------------------------- |
| Discipline  | 40    | plan suivi (10), stop placé (10), taille respectée (10)                           |
| Psychologie | 40    | émotion (25 : calme ou confiant en haut, FOMO ou revanche en bas), intensité (15) |
| Exécution   | 20    | sortie conforme (10), R obtenu par rapport au R visé (10)                         |

- Il note le comportement, pas le résultat : un trade perdant mais discipliné peut dépasser 80.
- Un critère non renseigné ne compte pas : chaque partie est ramenée à son poids d'après les
  critères répondus. Sans émotion déclarée, pas de score.
- Le R visé vient du take profit. Les règles du setup (10 points de discipline) arriveront avec les setups.
- Le score est recalculé et enregistré à chaque modification du trade (`score`, `score_discipline`…).
- Les émotions « à risque » (FOMO, revanche, euphorie, peur, ennui) alimentent le coût des émotions.

### Import de fichier (phase 3)

Page `/import` : le trader choisit un compte et dépose son relevé. Le fichier est lu **dans le
navigateur** (`apps/web/src/lib/import.ts`), puis seuls les trades normalisés sont envoyés à
`imports.commit`.

| Source           | Fichier                                | Remarques                                                                                        |
| ---------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------ |
| MetaTrader 5     | Rapport HTML (vue « Positions »)       | Souvent en UTF-16 ; heures du serveur ; la vue « Transactions » est refusée avec une explication |
| MetaTrader 4     | Rapport HTML (« Closed Transactions ») | Dépôts, ordres annulés et lignes de total écartés                                                |
| cTrader          | Relevé HTML ou CSV                     | Fuseau lu dans l'en-tête (« UTC+1 ») ; frais = brut − net                                        |
| Prop firm, autre | CSV (séparateur et décimales devinés)  | Si les colonnes ne sont pas reconnues, le trader les associe lui-même                            |

- Les colonnes sont reconnues par leur nom (anglais ou français), « Time » et « Price » en double
  valent ouverture puis clôture ; les colonnes de dates et de sens sont vérifiées sur leurs valeurs.
- Le fuseau des heures du fichier est choisi avant l'import (heure serveur MetaTrader GMT+2/+3 par défaut).
- **Sans doublon** : chaque trade garde son identifiant d'origine (`trade.external_id`, ticket ou
  empreinte calculée), unique par compte. Réimporter un relevé n'ajoute que les nouveaux trades.
- Chaque import est tracé (`trade_import`) et peut être annulé, ce qui supprime ses trades.
- Les trades importés (`source = 'file'`) n'ont pas encore de score : le trader remplit leur check-in.
- Les fichiers Excel ne sont pas lus : les enregistrer en CSV, ou exporter le rapport en HTML.

### Règles et alertes (phase 4)

Page `/regles` : le trader pose ses règles à partir de modèles (ceux qui combattent ses pièges
d'onboarding passent en premier). Types disponibles (`rule.type`, valeurs dans `rule.params`) :

| Type                     | Exemple                             | Vérifié à partir de              |
| ------------------------ | ----------------------------------- | -------------------------------- |
| `max_trades_per_day`     | Pas plus de 3 trades par jour       | trades ouverts dans la journée   |
| `max_consecutive_losses` | Stop après 2 pertes d'affilée       | pertes clôturées avant l'entrée  |
| `max_daily_loss`         | Stop à −500 $ de perte (par compte) | résultat réalisé du jour         |
| `cooldown_after_loss`    | Pause de 15 min après une perte     | heure de la dernière perte       |
| `trading_window`         | Trader seulement de 09:00 à 12:00   | heure d'ouverture (fuseau local) |
| `require_stop`           | Toujours un stop                    | check-in « stop placé »          |
| `avoid_emotions`         | Pas de trade sous FOMO ou revanche  | émotion du check-in              |

- Toute la logique est dans un module pur, `packages/api/src/rules.ts` : `evaluateRules` (trades
  hors règle et pourquoi) et `todayStatus` (état de chaque règle maintenant : ok, attention, stop,
  rappel). Les alertes ne sont pas stockées : recalculées à partir des trades, elles restent justes
  quand un trade est modifié ou supprimé.
- **Avant le trade** : « Tes règles aujourd'hui » sur le tableau de bord et dans le journal, et un
  bandeau dans « Nouveau trade » quand une limite est atteinte.
- **Après le trade** : `trades.create` / `trades.update` renvoient les règles enfreintes, affichées
  aussitôt.
- Pour chaque règle : nombre d'écarts depuis sa création (comptés à partir du jour de création) et
  leur résultat, plus les écarts sur tout l'historique (ce que la règle aurait évité).
- Les règles sont des données structurées : une IA pourra plus tard les lire et en proposer.

### Paiement (Whop)

1. `billing.createCheckout({ priceId })` crée une page de paiement Whop pour le prix choisi, avec `metadata.userId`.
2. Whop appelle `POST /webhooks/whop`. Le serveur vérifie la signature, stocke l'événement
   (dédoublonné par `webhook-id`) et répond tout de suite.
3. Le worker traite l'événement. `membership.activated` et `membership.updated` mettent à jour `subscription`, puis l'utilisateur est notifié.
4. `paidProcedure` bloque les routes payantes sans abonnement actif.

### Coach IA (OpenAI Agents API) — reporté

Prêt dans le code, mais absent du site tant que le produit ne finance pas son coût
(il sera vendu avec des crédits inclus dans les abonnements).

- Une conversation correspond à une session de l'Agents API. Chaque message lance un tour sur cette session.
- L'agent appelle nos outils (`get_recent_trades`, `get_psych_checkins`,
  `get_journal_entries`), qui s'exécutent sur notre serveur et sont filtrés sur l'utilisateur courant.
- Les consignes du coach sont dans `packages/ai/src/instructions.ts`.
- L'API est en bêta. Elle n'est pas éligible à la « zéro rétention des données » et les données sont stockées aux États-Unis : à mentionner dans la politique de confidentialité (RGPD).

### Notifications

`notify()` (`packages/notifications`) est le point d'entrée unique :

1. enregistre la notification in-app ;
2. envoie un `pg_notify`, que le serveur relaie en SSE (`GET /api/notifications/stream`) ;
3. enfile un e-mail si les préférences de l'utilisateur le permettent.

## Scripts utiles

| Commande                                                | Effet                                                                             |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `bun run dev` / `dev:web` / `dev:server` / `dev:worker` | Développement                                                                     |
| `bun run infra:up` / `infra:down`                       | Services locaux (Postgres, Mailpit, Adminer)                                      |
| `bun run db:generate` / `db:migrate` / `db:studio`      | Base de données                                                                   |
| `bun run check-types`                                   | Vérification TypeScript de tout le monorepo                                       |
| `bun run check`                                         | Biome (lint + format, avec corrections)                                           |
| `bun run docker:up`                                     | Stack complète en conteneurs, comme en production (migrate → server, worker, web) |

## Déploiement (VPS)

`docker-compose.yml` contient déjà les services `postgres`, `migrate`, `server`, `worker`,
`web` et `mailpit`. Sur le VPS, il restera à ajouter :

- un reverse proxy HTTPS (Caddy ou Traefik) ;
- un vrai SMTP à la place de Mailpit ;
- des sauvegardes Postgres ;
- les secrets de production.
