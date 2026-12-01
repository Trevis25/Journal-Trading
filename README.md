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
| IA               | OpenAI Agents API (bêta, SDK `openai`) avec function tools sur la base |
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

| Domaine                | Tables                                                                                         |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| Auth (Better-Auth)     | `user`, `session`, `account`, `verification`                                                   |
| Abonnement             | `subscription` (copie des memberships Whop), `webhook_event` (journal + anti-doublon)          |
| Offres du paywall      | `offer` (Essentiel, Pro…), `offer_price` (mensuel / annuel, plan Whop associé)                 |
| Onboarding             | `trader_profile` (réponses aux 4 questions d'après-inscription)                                |
| Trading                | `trading_account`, `setup` (playbook), `trade`, `trade_attachment`, `tag`, `trade_tag`         |
| Journal et psychologie | `journal_entry` (journal du jour), `psych_checkin` (émotions avant, pendant et après un trade) |
| IA                     | `ai_conversation` (↔ session OpenAI), `ai_message`, `ai_insight` (bilans, profil psy)          |
| Notifications          | `notification`, `notification_preference`                                                      |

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
dans `offer_price.whop_plan_id` (à remplir via `bun run db:studio`). Tant qu'il est vide,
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
