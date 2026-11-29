// Worker Cloudflare — backend multi-utilisateurs via GitHub OAuth
// Chaque utilisateur se connecte avec son compte GitHub. Ses données vivent
// dans bdd/users/<github_id>.json sur le dépôt de données. PAT secret dans le Worker.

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

export default {
  async fetch(request, env) {
    const org = request.headers.get("Origin") || "";
    const h = cors(org);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: h });

    const u = new URL(request.url);

    // Echange du code OAuth contre un access_token (secret client cote Worker)
    if (u.pathname === "/token" || u.searchParams.has("code")) {
      const code = u.searchParams.get("code") || "";
      if (!code) return J({ error: "code manquant" }, 400, h);
      const tr = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "User-Agent": "hermes-multiuser"
        },
        body: JSON.stringify({
          client_id: env.GH_CLIENT_ID,
          client_secret: env.GH_CLIENT_SECRET,
          code
        })
      });
      const td = await tr.json();
      if (!td.access_token) return J({ error: td.error_description || "echange echoue" }, 400, h);
      return J({ access_token: td.access_token }, 200, h);
    }

    const auth = request.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return J({ error: "connexion GitHub requise" }, 401, h);

    // Vérifier le token GitHub et récupérer l'ID unique de l'utilisateur
    const vr = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: "Bearer " + auth.slice(7),
        Accept: "application/vnd.github+json",
        "User-Agent": "hermes-multiuser"
      }
    });
    if (!vr.ok) return J({ error: "token GitHub invalide" }, 401, h);
    const user = await vr.json();
    const id = user.id;                          // ID numérique unique GitHub
    const login = user.login;

    const path = "bdd/users/" + id + ".json";
    const gh = "https://api.github.com/repos/" + REPO + "/contents/" + path;
    const hd = {
      Authorization: "token " + env.GH_TOKEN,
      Accept: "application/vnd.github+json",
      "User-Agent": "hermes-multiuser"
    };

    if (request.method === "GET") {
      const r = await fetch(gh, { headers: hd });
      if (r.status === 404) return J({ sha: "", content: null, empty: true, login }, 200, h);
      const d = await r.json();
      if (!r.ok) return J({ error: d.message || "erreur GitHub" }, r.status, h);
      return J({ sha: d.sha, content: d.content, login }, 200, h);
    }

    if (request.method === "PUT") {
      const b = await request.json();
      const payload = { message: "Mise a jour " + login, content: b.content };
      const cur = await fetch(gh, { headers: hd });
      if (cur.ok) payload.sha = (await cur.json()).sha;
      const r = await fetch(gh, {
        method: "PUT",
        headers: { ...hd, "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const d = await r.json();
      if (!r.ok) return J({ error: d.message || "erreur GitHub" }, r.status, h);
      return J({ sha: d.content.sha, login }, 200, h);
    }

    return J({ error: "methode non autorisee" }, 405, h);
  }
};
