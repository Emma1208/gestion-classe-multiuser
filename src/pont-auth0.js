/*
 * Pont Auth0 (bouton "Continuer avec Google") pour gestion-de-classe.
 * A coller dans l'application avec le SDK Auth0 SPA dans le <head> :
 * <script src="https://cdn.auth0.com/js/auth0-spa-js/2.1/auth0-spa-js.production.js"></script>
 */
(function () {
  const WORKER = "https://gestion-classe-multi.kakesamudimba.workers.dev";
  const DOMAIN = "<AUTH0_DOMAIN>";        // ex: emmanuel.eu.auth0.com
  const CLIENT_ID = "<AUTH0_CLIENT_ID>";  // ex: xxxxxxxxxxxxxxxx
  const K = "auth0_access_token";
  let auth0 = null, sha = "", syncing = false, pending = false, timer = null;

  const token = () => localStorage.getItem(K) || "";
  const connected = () => !!token();
  const H = (json) => {
    const h = { Authorization: "Bearer " + token() };
    if (json) h["Content-Type"] = "application/json";
    return h;
  };
  const status = (msg, kind) => {
    const el = document.getElementById("bdd-status");
    if (!el) return;
    el.textContent = msg;
    el.style.color = kind === "ok" ? "var(--ok)" : kind === "bad" ? "var(--bad)" : "var(--mut)";
  };
  const url = () => WORKER + "/?repo=data";

  async function initAuth0() {
    if (!window.createAuth0Client) throw new Error("SDK Auth0 non charge");
    auth0 = await createAuth0Client({
      domain: DOMAIN,
      clientId: CLIENT_ID,
      authorizationParams: { redirect_uri: location.origin + location.pathname }
    });
    if (location.search.includes("code=") && location.search.includes("state=")) {
      await auth0.handleRedirectCallback();
      history.replaceState(null, "", location.pathname);
    }
    if (await auth0.isAuthenticated()) {
      localStorage.setItem(K, await auth0.getTokenSilently({ authorizationParams: { scope: "openid profile email" } }));
    }
  }

  async function connect() {
    if (!auth0) await initAuth0();
    await auth0.loginWithRedirect({ authorizationParams: { connection: "google-oauth2" } });
  }

  async function pull(silent) {
    if (!connected() || syncing) return;
    syncing = true;
    if (!silent) status("Lecture de vos donnees (Google)...", null);
    try {
      const res = await fetch(url(), { headers: H(false) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const info = await res.json();
      sha = info.sha || "";
      if (info.empty || !info.content) {
        status("Connecte : " + (info.login || "?") + " (aucune donnee).", "ok");
        return;
      }
      const txt = decodeURIComponent(escape(atob(info.content.replace(/\s/g, ""))));
      const remote = JSON.parse(txt);
      const local = window.__gcState ? window.__gcState() : null;
      const rt = Number(remote.ts || 0), lt = Number((local && local.ts) || 0);
      if (lt > rt) { syncing = false; await push(true); return; }
      if (rt > lt && window.__gcSetState) {
        window.__gcSetState(remote);
        status("Donnees chargees (" + (remote.eleves || []).length + " eleves) · " + info.login, "ok");
      } else status("Synchronise · " + info.login, "ok");
    } catch (err) { status("Echec lecture : " + err.message, "bad"); }
    finally { syncing = false; }
  }

  async function push(force) {
    if (!connected()) return;
    if (syncing && !force) { pending = true; return; }
    syncing = true; pending = false;
    status("Sauvegarde (Google)...", null);
    try {
      const data = window.__gcState ? window.__gcState() : {};
      data.ts = Date.now();
      const content = btoa(unescape(encodeURIComponent(JSON.stringify(data, null, 2))));
      const res = await fetch(url(), { method: "PUT", headers: H(true), body: JSON.stringify({ content }) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const d = await res.json();
      sha = d.sha || sha;
      status("Sauvegarde OK · " + (d.login || ""), "ok");
    } catch (err) { status("Echec ecriture : " + err.message + " (donnees locales conservees)", "bad"); }
    finally { syncing = false; if (pending) { pending = false; setTimeout(() => push(), 800); } }
  }

  function schedulePush() {
    if (!connected()) return;
    status("Modifications en attente...", null);
    if (timer) return;
    timer = setTimeout(() => { timer = null; push(); }, 1200);
  }

  window.Auth0Bridge = {
    isConnected: connected, connect, disconnect: () => { localStorage.removeItem(K); },
    pull, push, schedulePush, status
  };

  window.addEventListener("load", async () => {
    const btn = document.getElementById("auth0-login");
    if (btn) btn.onclick = connect;
    try {
      await initAuth0();
      if (connected()) { status("Connecte avec Google.", "ok"); pull(true); setInterval(() => pull(true), 120000); }
    } catch (e) { console.warn("Auth0:", e); }
  });
})();
