# Connexion avec Google via Auth0 (sans carte bancaire)

En plus du bouton GitHub, l'application peut proposer **« Continuer avec Google »**
grâce à Auth0 (compte gratuit, aucune facturation Google Cloud requise).

## 1. Créer le compte Auth0 (gratuit)

1. https://auth0.com → **Sign Up** (plan gratuit, pas de carte).
2. Une fois connecté : **Applications** → **Create Application**.
3. Nom : `Gestion de classe` → type : **Single Page Application** → **Create**.

## 2. Activer Google (Auth0 fournit les clés)

1. Dans l'application : onglet **Connections**.
2. Active **google-oauth2** (Google / Gmail) — Auth0 utilise ses propres clés Google,
   tu n'as **rien** à configurer dans Google Cloud.
3. Si besoin, clique sur le nom de la connexion → « Try » pour tester.

## 3. Configurer les URLs

Dans l'onglet **Settings** de l'application Auth0 :
- **Allowed Callback URLs** : `https://emma1208.github.io/gestion-de-classe/`
- **Allowed Logout URLs** : `https://emma1208.github.io/gestion-de-classe/`
- **Allowed Web Origins** : `https://emma1208.github.io`
- Clique **Save Changes**.

## 4. Noter les 2 valeurs

Toujours dans **Settings** :
- **Domain** : `xxx.eu.auth0.com`
- **Client ID** : `xxxxxxxxxxxxxxxx`

## 5. Secrets du Worker

Dans Cloudflare → Worker `gestion-classe-multi` → Settings → Variables and Secrets :
- `GH_TOKEN` (déjà présent)
- `GH_CLIENT_ID` / `GH_CLIENT_SECRET` (GitHub, déjà présents)
- `AUTH0_DOMAIN` = ton Domain
- `AUTH0_CLIENT_ID` = ton Client ID

Déploie `src/worker-auth0.js` **à la place** de `src/worker.js` (il gère les deuxfournisseurs).

## 6. Brancher l'app

1. Ajouter dans le `<head>` de l'app :
   ```html
   <script src="https://cdn.auth0.com/js/auth0-spa-js/2.1/auth0-spa-js.production.js"></script>
   ```
2. Copier `src/pont-auth0.js` dans l'app et remplacer `<AUTH0_DOMAIN>` / `<AUTH0_CLIENT_ID>`.
3. Ajouter un bouton `id="auth0-login"` « Continuer avec Google ».
4. Le pont expose `window.Auth0Bridge` (même interface que `GitHubBDD`).

Le Worker identifie l'utilisateur via `/userinfo` Auth0 et utilise son `sub` comme nom de fichier :
`bdd/users/google-oauth2_xxx.json`. Les données de Google et GitHub sont donc **séparées**.

## 7. Coût

Auth0 gratuit jusqu'à 25 000 utilisateurs. Pas de carte bancaire, pas de Google Cloud.
Le PAT GitHub reste le seul secret d'écriture, stocké dans le Worker.
