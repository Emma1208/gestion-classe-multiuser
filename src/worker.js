// Worker Cloudflare — backend multi-utilisateurs pour Gestion de classe
// Chaque utilisateur est identifié par son ID Google (sub). Ses données vivent
// dans bdd/users/<sub>.json sur GitHub. Le PAT reste secret dans le Worker.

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

    const auth = request.headers.get("Authorization") || "";
    if (!auth.startsWith("Bearer ")) return J({ error: "connexion Google requise" }, 401, h);

    // Vérifier le token Google directement auprès de Google
    const vr = await fetch("https://oauth2.googleapis.com/tokeninfo?id_token=" +
      encodeURIComponent(auth.slice(7)));
    if (!vr.ok) return J({ error: "token Google invalide" }, 401, h);
    const info = await vr.json();
    if (info.aud !== env.GOOGLE_CLIENT_ID) return J({ error: "audience invalide" }, 401, h);
    const sub = info.sub;                       // ID unique de l'utilisateur

    const url = new URL(request.url);
    const path = "bdd/users/" + sub + ".json";
    const gh = "https://api.github.com/repos/" + REPO + "/contents/" + path;
    const hd = {
      Authorization: "token " + env.GH_TOKEN,
      Accept: "application/vnd.github+json",
      "User-Agent": "hermes-multiuser"
    };

    if (request.method === "GET") {
      const r = await fetch(gh, { headers: hd });
      if (r.status === 404) return J({ sha: "", content: null, empty: true }, 200, h);
      const d = await r.json();
      if (!r.ok) return J({ error: d.message || "erreur GitHub" }, r.status, h);
      return J({ sha: d.sha, content: d.content }, 200, h);
    }

    if (request.method === "PUT") {
      const b = await request.json();
      const payload = { message: "Mise a jour " + sub, content: b.content };
      const cur = await fetch(gh, { headers: hd });
      if (cur.ok) payload.sha = (await cur.json()).sha;
      const r = await fetch(gh, {
        method: "PUT",
        headers: { ...hd, "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const d = await r.json();
      if (!r.ok) return J({ error: d.message || "erreur GitHub" }, r.status, h);
      return J({ sha: d.content.sha }, 200, h);
    }

    return J({ error: "methode non autorisee" }, 405, h);
  }
};
