// Worker Cloudflare — multi-utilisateurs (GitHub OAuth + Auth0/Google)
// Le PAT GitHub reste secret. Chaque utilisateur a son fichier bdd/users/<id>.json
// dans le dépôt privé Emma1208/gestion-de-classe-data.

const REPO = "Emma1208/gestion-de-classe-data";
const ORIGINS = ["https://emma1208.github.io", "null"];
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), {
  status: s, headers: { "Content-Type": "application/json", ...h }
});
const cors = (org) => ({
  "Access-Control-Allow-Origin": ORIGINS.includes(org) ? org : "https://emma1208.github.io",
  "Access-Control-Allow-Methods": "GET,PUT,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400"
});

// Identifier l'utilisateur : token GitHub (api.github.com/user) ou token Auth0 (userinfo)
async function identify(auth, env) {
  if (!auth.startsWith("Bearer ")) return null;
  const token = auth.slice(7);
  let email = "", login = "", provider = "";

  // 1) Auth0 / Google : /userinfo renvoie un email vérifié
  if (env.AUTH0_DOMAIN && (token.split(".").length === 3 || /^eyJ/.test(token))) {
    const r = await fetch("https://" + env.AUTH0_DOMAIN + "/userinfo", {
      headers: { Authorization: "Bearer " + token }
    });
    if (r.ok) {
      const u = await r.json();
      email = (u.email || "").toLowerCase();
      login = u.email || u.name || u.sub || "google";
      provider = "auth0";
    }
  }

  // 2) GitHub : /user et /user/emails renvoient l'email vérifié
  if (!email) {
    const r = await fetch("https://api.github.com/user", {
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "User-Agent": "hermes-multiuser" }
    });
    if (!r.ok) return null;
    const u = await r.json();
    login = u.login;
    provider = "github";
    email = (u.email || "").toLowerCase();
    if (!email) {
      const er = await fetch("https://api.github.com/user/emails", {
        headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "User-Agent": "hermes-multiuser" }
      });
      if (er.ok) {
        const emails = await er.json();
        const primary = emails.find(e => e.primary && e.verified) || emails.find(e => e.verified);
        if (primary) email = primary.email.toLowerCase();
      }
    }
  }

  // Identifiant COMMUN : email vérifié (même compte peu importe le fournisseur)
  const key = email
    ? email.replace(/[^a-zA-Z0-9@._-]/g, "_")
    : (provider === "github" ? "gh_" + login : "user_" + login.replace(/[^a-zA-Z0-9_-]/g, "_"));
  return { id: key, login, provider, email };
}

export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    const org = request.headers.get("Origin") || "";
    const h = cors(org);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });

    // Echange code GitHub -> token (secret client cote Worker)
    if (u.pathname === "/token" || u.searchParams.has("code")) {
      const code = u.searchParams.get("code") || "";
      if (!code) return J({ error: "code manquant" }, 400, h);
      const tr = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "User-Agent": "hermes-multiuser" },
        body: JSON.stringify({ client_id: env.GH_CLIENT_ID, client_secret: env.GH_CLIENT_SECRET, code })
      });
      const td = await tr.json();
      return td.access_token
        ? J({ access_token: td.access_token }, 200, h)
        : J({ error: td.error_description || "echange echoue" }, 400, h);
    }

    const auth = request.headers.get("Authorization") || "";
    const who = await identify(auth, env);
    if (!who) return J({ error: "connexion requise (GitHub ou Auth0)" }, 401, h);

    const path = "bdd/users/" + who.id + ".json";
    const gh = "https://api.github.com/repos/" + REPO + "/contents/" + path;
    const hd = {
      Authorization: "token " + env.GH_TOKEN,
      Accept: "application/vnd.github+json",
      "User-Agent": "hermes-multiuser"
    };

    if (request.method === "GET") {
      const r = await fetch(gh, { headers: hd });
      if (r.status === 404) return J({ sha: "", content: null, empty: true, login: who.login, provider: who.provider }, 200, h);
      const d = await r.json();
      if (!r.ok) return J({ error: d.message || "erreur GitHub" }, r.status, h);
      return J({ sha: d.sha, content: d.content, login: who.login, provider: who.provider }, 200, h);
    }

    if (request.method === "PUT") {
      const b = await request.json();
      const payload = { message: "Mise a jour " + who.login, content: b.content };
      const cur = await fetch(gh, { headers: hd });
      if (cur.ok) payload.sha = (await cur.json()).sha;
      const r = await fetch(gh, {
        method: "PUT", headers: { ...hd, "Content-Type": "application/json" }, body: JSON.stringify(payload)
      });
      const d = await r.json();
      if (!r.ok) return J({ error: d.message || "erreur GitHub" }, r.status, h);
      return J({ sha: d.content.sha, login: who.login, provider: who.provider }, 200, h);
    }

    return J({ error: "methode non autorisee" }, 405, h);
  }
};
