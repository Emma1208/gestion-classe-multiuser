/*
 * Pont GitHub OAuth multi-utilisateurs — à coller dans l'application.
 * Remplace les appels directs à api.github.com.
 * Le token utilisateur est obtenu via OAuth (pas de PAT saisi).
 */
(function () {
  const WORKER = "https://gestion-classe-multi.<TON-SOUS-DOMAINE>.workers.dev";
  const CLIENT_ID = "<TON_CLIENT_ID_GITHUB>";
  const KEY = "gh_oauth_token";

  function startOAuth() {
    const redirect = encodeURIComponent(location.origin + location.pathname);
    // state anti-CSRF
    const state = Math.random().toString(36).slice(2);
    sessionStorage.setItem("gh_state", state);
    location.href = "https://github.com/login/oauth/authorize?client_id=" +
      CLIENT_ID + "&redirect_uri=" + redirect + "&scope=read:user&state=" + state;
  }

  function handleCallback() {
    const p = new URLSearchParams(location.search);
    const code = p.get("code"), state = p.get("state");
    if (!code) return null;
    if (state !== sessionStorage.getItem("gh_state")) return null;
    history.replaceState(null, "", location.pathname);   // nettoie l'URL
    return code;
  }

  // Le code OAuth doit être échangé contre un token. On le fait côté Worker
  // (le secret client reste caché). Endpoint /token du Worker.
  async function exchange(code) {
    const r = await fetch(WORKER + "/token?code=" + encodeURIComponent(code));
    if (!r.ok) throw new Error("échange OAuth HTTP " + r.status);
    const d = await r.json();
    localStorage.setItem(KEY, d.access_token);
    return d.access_token;
  }

  const token = () => localStorage.getItem(KEY) || "";

  const Bridge = {
    isConnected: () => !!token(),
    connect: () => startOAuth(),
    disconnect: () => { localStorage.removeItem(KEY); },
    async pull() {
      const r = await fetch(WORKER + "/?repo=data", {
        headers: { Authorization: "Bearer " + token() }
      });
      if (!r.ok) throw new Error("lecture HTTP " + r.status);
      const d = await r.json();
      if (d.empty) return { data: null, sha: "", login: d.login };
      const txt = decodeURIComponent(escape(atob(d.content.replace(/\s/g, ""))));
      return { data: JSON.parse(txt), sha: d.sha, login: d.login };
    },
    async push(data) {
      const content = btoa(unescape(encodeURIComponent(JSON.stringify(data, null, 2))));
      const r = await fetch(WORKER + "/?repo=data", {
        method: "PUT",
        headers: { Authorization: "Bearer " + token(), "Content-Type": "application/json" },
        body: JSON.stringify({ content })
      });
      if (!r.ok) throw new Error("écriture HTTP " + r.status);
      const d = await r.json();
      return d.sha;
    }
  };

  window.OAuthBridge = Bridge;
  document.addEventListener("DOMContentLoaded", async () => {
    const code = handleCallback();
    if (code) { try { await exchange(code); } catch (e) { console.error(e); } }
  });
})();
