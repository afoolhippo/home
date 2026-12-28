/* Kaba Game Center - shared completion stamp loader (pilot v1). */
(() => {
  "use strict";
  if (window.KabaStampAuto) return;
  window.KabaStampAuto = true;

  const projectUrl = "https://gmncxnybsovlallxgnkd.supabase.co";
  const publicKey = "sb_publishable_ly3h5OhL8HDSHhYdmJq_Fw_9pG3mhla";
  const base = "/home/assets/js/";
  const sdkUrl = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
  const path = location.pathname.split("/").filter(Boolean)[0] || "";
  const gameId = path === "hippogame" ? "game1" : path;
  if (!/^game[1-9][0-9]*$/.test(gameId) || gameId === "game42") return;

  let bootstrapPromise;
  function loadScript(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = src;
      tag.async = true;
      let settled = false;
      const finish = error => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (error) { tag.remove(); reject(error); }
        else resolve();
      };
      const timeout = setTimeout(() => finish(new Error("Script load timeout")), 12000);
      tag.onload = () => finish(ready() ? null : new Error("Script unavailable"));
      tag.onerror = () => finish(new Error("Script load failed"));
      document.head.append(tag);
    });
  }
  function existingClient() {
    const candidates = [
      window.KabaStampDb,
      typeof kabaDb !== "undefined" ? kabaDb : null,
      typeof db !== "undefined" ? db : null,
      typeof scoreClient !== "undefined" ? scoreClient : null
    ];
    return candidates.find(client =>
      client && typeof client.from === "function" && client.auth &&
      String(client.supabaseUrl || "").replace(/\/$/, "") === projectUrl);
  }
  function ready() {
    if (!bootstrapPromise) bootstrapPromise = (async () => {
      if (typeof window.KabaStamp?.award === "function") return window.KabaStamp;
      let client = existingClient();
      if (!client) {
        await loadScript(sdkUrl, () => typeof window.supabase?.createClient === "function");
        client = existingClient() || window.supabase.createClient(projectUrl, publicKey);
      }
      window.KabaStampDb = client;
      await loadScript(base + "stamp-client.js?v=auto1", () => typeof window.KabaStamp?.award === "function");
      return window.KabaStamp;
    })().catch(error => { bootstrapPromise = undefined; throw error; });
    return bootstrapPromise;
  }

  function start() {
    // Existing games with the manual stamp implementation must not be double-instrumented.
    if (document.getElementById("stamp-status")) return;
    const result = document.getElementById("resultScreen") ||
      document.getElementById("result") || document.getElementById("result-screen");
    if (!result) return;
    const mode = result.hasAttribute("hidden") ? "attribute" :
      result.classList.contains("hidden") ? "hidden" :
      gameId === "game71" ? "is-active" : "active";
    function visible() {
      if (mode === "attribute") return !result.hidden;
      if (mode === "hidden") return !result.classList.contains("hidden");
      return result.classList.contains(mode);
    }
    let previous = visible();
    let version = 0;
    let pending = null;
    let toast = null;
    let timer = null;
    function hideToast() {
      clearTimeout(timer);
      toast?.remove();
      toast = null;
    }
    function showToast(message, failure = false) {
      hideToast();
      toast = document.createElement("div");
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      toast.textContent = message;
      Object.assign(toast.style, {
        position: "fixed", top: "calc(env(safe-area-inset-top, 0px) + 8px)",
        left: "50%", transform: "translateX(-50%)", zIndex: "99999",
        maxWidth: "calc(100vw - 24px)", boxSizing: "border-box",
        padding: "8px 13px", border: "2px solid #fff", borderRadius: "8px",
        color: "#fff", background: failure ? "#8c3d3d" : "#563568",
        fontSize: "14px", lineHeight: "1.4", textAlign: "center",
        fontFamily: "inherit", boxShadow: "0 2px 8px #0005", pointerEvents: "none"
      });
      document.body.append(toast);
      timer = setTimeout(hideToast, 3200);
    }
    function award() {
      const current = version;
      if (!pending) {
        pending = ready().then(stamp => stamp.award(gameId))
          .finally(() => { pending = null; });
      }
      pending.then(({earned}) => {
        if (current === version && visible()) showToast(earned ? "スタンプGET！" : "スタンプ獲得済み");
      }).catch(error => {
        console.error("カバゲーセン：スタンプ登録失敗", error);
        if (current === version && visible()) showToast("スタンプ未登録（通信を確認して再プレイ）", true);
      });
    }
    const observer = new MutationObserver(() => {
      const now = visible();
      if (now === previous) return;
      previous = now;
      version++;
      if (now) award(); else hideToast();
    });
    observer.observe(result, {attributes: true, attributeFilter: ["class","hidden","style","aria-hidden"]});
    // Preload libraries without creating a user or awarding a stamp.
    ready().catch(error => console.warn("カバゲーセン：スタンプ準備失敗", error));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once: true});
  else start();
})();
