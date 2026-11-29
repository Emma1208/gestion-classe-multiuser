# Gestion de classe — multi-utilisateurs via GitHub OAuth (sans carte bancaire)

Chaque personne se connecte avec **son compte GitHub**. Ses données sont isolées
dans `bdd/users/<github_id>.json` sur le dépôt privé `gestion-de-classe-data`.
Le PAT GitHub reste secret dans le Worker. **Aucun compte de facturation requis.**

## 1. Créer l'OAuth App GitHub (gratuit)

1. https://github.com/settings/developers → **OAuth Apps** → **New OAuth App**.
2. Remplir :
   - Application name : `Gestion de classe`
   - Homepage URL : `https://emma1208.github.io/gestion-de-classe/`
   - Authorization callback URL : `https://emma1208.github.io/gestion-de-classe/`
3. Cliquer **Register application**.
4. Noter le **Client ID**.
5. Cliquer **Generate a new client secret** → noter le **Client secret** (affiché une seule fois).

## 2. Déployer le Worker

1. Cloudflare → **Workers & Pages** → créer `gestion-classe-multi`.
2. Coller `src/worker.js` → **Déployer**.
3. Settings → Variables and Secrets → ajouter :
   - `GH_TOKEN` = ton PAT GitHub (scope `repo`)
   - `GH_CLIENT_ID` = Client ID de l'étape 1
   - `GH_CLIENT_SECRET` = Client secret de l'étape 1
4. Redéployer. URL : `https://gestion-classe-multi.<sous-domaine>.workers.dev`

## 3. Brancher l'application

1. Copier `src/pont-oauth.js` dans l'app.
2. Remplacer `WORKER` et `CLIENT_ID` par tes valeurs.
3. Ajouter un bouton « Continuer avec GitHub » qui appelle `window.OAuthBridge.connect()`.
4. Remplacer les appels `GitHubBDD.pull()/push()` par `OAuthBridge.pull()/push()`.

## 4. Parcours utilisateur

1. L'utilisateur clique « Continuer avec GitHub » → GitHub demande l'autorisation (`read:user`).
2. GitHub redirige vers l'app avec un `code`.
3. Le pont envoie le code au Worker `/token` (avec le secret caché) → reçoit un `access_token`.
4. Le Worker vérifie le token via `api.github.com/user` → obtient l'ID unique.
5. Lecture/écriture de `bdd/users/<ID>.json` uniquement.

## 5. Sécurité

- Le `client_secret` n'est jamais dans le navigateur : il est dans le Worker.
- Un utilisateur ne peut pas accéder au fichier d'un autre (ID issu du token vérifié).
- CORS limité à `emma1208.github.io`.
- Le dépôt de données est privé.

## 6. Échelle

1 utilisateur = 1 fichier. Gratuit. Pour des millions, migrer le stockage vers Cloudflare D1/KV en gardant le même Worker (changement de 3 lignes).

## 7. Plus tard : ajouter Auth0

Quand tu veux le bouton **Google**, crée un compte Auth0 gratuit, active le provider Google
(Auth0 fournit ses propres clés Google — pas besoin de facturation), puis :
- ajoute `AUTH0_DOMAIN` et `AUTH0_CLIENT_ID` au Worker ;
- dans `/token`, accepte aussi un token Auth0 et vérifie via `https://<domain>/.well-known/jwks.json`.
Le reste (fichier par utilisateur) reste identique.
