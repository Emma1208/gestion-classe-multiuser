# Gestion de classe — mode multi-utilisateurs (1 milliard)

Chaque personne a ses **propres données**, isolées dans `bdd/users/<ID Google>.json`.
Une seule clé PAT GitHub, stockée en secret dans le Worker.

## Architecture

```
Utilisateur → bouton "Continuer avec Google" → ID token Google
     ↓
Cloudflare Worker : vérifie le token auprès de Google → récupère sub (ID unique)
     ↓
Lit/écrit UNIQUEMENT bdd/users/<sub>.json sur GitHub
```

## 1. Google Cloud Console (gratuit)

1. https://console.cloud.google.com → créer un projet `gestion-classe`.
2. **API et services** → activer **Google Identity Services (Sign-In with Google)**.
3. **Identifiants** → créer un **ID client OAuth** type « Application Web ».
   - Origines autorisées : `https://emma1208.github.io`
   - URIs de redirection : `https://emma1208.github.io/gestion-de-classe/`
4. Note le **Client ID** (`xxx.apps.googleusercontent.com`).

## 2. Repository de données

Créer `Emma1208/gestion-de-classe-data` (public ou privé, avec un `README.md`).
Les fichiers utilisateurs seront créés automatiquement dans `bdd/users/`.

## 3. Worker Cloudflare

Créer un Worker `gestion-classe-multi`, coller `src/worker.js`, déployer.
Secrets (Settings → Variables and Secrets) :

| Secret | Valeur |
|---|---|
| `GH_TOKEN` | PAT GitHub (scope `repo`) |
| `GOOGLE_CLIENT_ID` | Client ID Google |

L'URL sera `https://gestion-classe-multi.<sous-domaine>.workers.dev`.

## 4. Côté application

Charger le SDK Google dans le `<head>` :
```html
<script src="https://accounts.google.com/gsi/client" async></script>
```

Bouton de connexion :
```html
<div id="g_id_onload"
     data-client_id="TON_CLIENT_ID"
     data-callback="onGoogleSignIn"
     data-auto_prompt="false"></div>
<div class="g_id_signin" data-type="standard"></div>
```

Callback :
```js
function onGoogleSignIn(resp) {
  localStorage.setItem("gc_id_token", resp.credential);
  // le pont envoie ce token en Authorization: Bearer au Worker
}
```

Le pont (`src/pont-multi.js`) remplace les appels directs par :
```js
fetch(WORKER, {
  headers: { "Authorization": "Bearer " + localStorage.getItem("gc_id_token") }
})
```

## 5. Sécurité

- Le PAT n'existe que chez Cloudflare.
- Un utilisateur ne peut **jamais** lire/écrire le fichier d'un autre : le `sub` vient du token Google vérifié, pas du client.
- CORS limité à `emma1208.github.io`.
- Google fournit un ID stable et unique → scale jusqu'à 1 milliard sans collision.

## 6. Coût

- Google OAuth : gratuit (quotas généreux).
- Cloudflare Workers : 100 000 requêtes/jour gratuites.
- GitHub : dépôt gratuit.

## Limites à connaître

- GitHub stocke chaque fichier dans un commit : 1 milliard de fichiers = beaucoup de commits (fine pour des milliers, lourd pour des millions). Pour des millions, migrer vers Cloudflare KV/D1 (même Worker, changement de stockage).
- Le token Google expire (~1 h) : le SDK le renouvelle automatiquement via `google.accounts.id` ou il faut redemander une connexion.
