(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const catalog = Array.isArray(window.GAME_CATALOG) ? window.GAME_CATALOG : [];
  const games = catalog.filter(g=>g.status==="公開済").sort((a,b)=>a.no-b.no);
  const key = g => "game"+g.no;
  const stampArt = '<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="currentColor" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="32" cy="32" r="28"/><circle cx="19" cy="20" r="5"/><circle cx="45" cy="20" r="5"/><path d="M19 22Q32 14 45 22L49 35Q54 51 38 53H26Q10 51 15 35Z"/><ellipse cx="32" cy="41" rx="14" ry="9"/><path d="M23 30v1M41 30v1M26 40v1M38 40v1M28 46q4 3 8 0"/></g></svg>';
  const date = iso => iso ? new Date(iso).toLocaleDateString("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"}) : "";
  let loading = false;
  let latestAccount = null;
  let totalStamps = 0;
  let authBusy = false;
  function renderAccount(account) {
    latestAccount = account;
    const linked = account.googleLinked;
    const state = el("accountState");
    state.textContent = linked ? "● Google連携済み" : "○ Google未連携";
    state.classList.toggle("connected", linked);
    el("guestActions").hidden = linked;
    el("linkedNote").hidden = !linked;
  }
  function setAuthBusy(busy) {
    authBusy = busy;
    el("linkGoogle").disabled = busy;
    el("restoreGoogle").disabled = busy;
  }
  async function googleAction(mode) {
    if (authBusy || !latestAccount || latestAccount.googleLinked) return;
    if (mode === "restore" && (totalStamps > 0 || el("nickname").value.trim())) {
      const accepted = window.confirm("現在の匿名カードのスタンプやニックネームは、復旧先のカードに統合されません。切り替えると現在のカードに戻れなくなる場合があります。現在のカードを残すには「今のカードをGoogleと連携」を使ってください。連携済みカードへの切り替えを続けますか？");
      if (!accepted) return;
    }
    setAuthBusy(true);
    el("authStatus").textContent = "Google認証画面へ移動中…";
    try {
      if (mode === "link") await window.KabaStamp.linkGoogle();
      else await window.KabaStamp.restoreGoogle();
    } catch (error) {
      console.error("Google認証に失敗しました", error);
      el("authStatus").textContent = "Google認証を開始できませんでした。設定や通信状況を確認して再試行してください。";
      setAuthBusy(false);
    }
  }
  function render(data) {
    const stamps = new Map(data.stamps.map(s=>[s.game_id,s.created_at]));
    const count = games.filter(g=>stamps.has(key(g))).length;
    totalStamps = stamps.size;
    renderAccount(data.account);
    el("progress").textContent = count+" / "+games.length+" 個";
    el("meterFill").style.width = (games.length?count/games.length*100:0)+"%";
    el("nickname").value = data.nickname||"";
    el("nickname").disabled=false;el("saveName").disabled=false;
    const cards=el("cardArea");cards.replaceChildren();
    for(let i=0;i<Math.ceil(games.length/20);i++){
      const sheet=document.createElement("section");sheet.className="sheet";
      const head=document.createElement("div");head.className="sheet-head";
      const title=document.createElement("h2");title.textContent=(i+1)+"枚目";
      const label=document.createElement("span");label.textContent=Math.max(0,Math.min(20,count-i*20))+" / 20";
      head.append(title,label);sheet.append(head);
      const slots=document.createElement("div");slots.className="slots";
      for(let j=0;j<20;j++){
        const num=i*20+j+1,slot=document.createElement("div");
        const earned=num<=count, future=num>games.length;
        slot.className="slot"+(earned?" filled":future?" future":"");
        slot.setAttribute("aria-label",num+"個目："+(earned?"獲得済み":future?"準備中":"未獲得"));
        if(earned)slot.innerHTML=stampArt;else slot.textContent=num;
        slots.append(slot);
      }
      sheet.append(slots);cards.append(sheet);
    }
    const rewards=el("rewards");rewards.replaceChildren();
    for(const [target,label] of [[10,"松"],[30,"竹"],[50,"梅"]]){
      const r=document.createElement("div");r.className="reward"+(count>=target?" reached":"");
      const b=document.createElement("b");b.textContent=label;
      const n=document.createElement("span");n.textContent=target+"個";
      const s=document.createElement("small");s.textContent=count>=target?"達成！":target>games.length?"今後の公開をお楽しみに":"あと"+(target-count)+"個";
      r.append(b,n,s);rewards.append(r);
    }
    const list=el("gameList");list.replaceChildren();
    for(const g of games){
      const earned=stamps.has(key(g));const a=document.createElement("a");a.className="game-row";a.href=g.url;
      const img=document.createElement("img");img.src=g.image;img.alt="";img.loading="lazy";img.addEventListener("error",()=>img.hidden=true);
      const title=document.createElement("span");title.className="game-name";title.textContent=g.title;
      const detail=document.createElement("small");detail.textContent=earned?date(stamps.get(key(g))):g.floor;title.append(detail);
      const state=document.createElement("span");state.className="game-state"+(earned?" earned":"");state.textContent=earned?"獲得済":"未獲得";
      a.append(img,title,state);list.append(a);
    }
  }
  async function load(){
    if(loading)return;loading=true;el("retryLoad").hidden=true;el("status").textContent="";
    try{
      if(!games.length)throw new Error("ゲームカタログを読み込めません");
      if(!window.KabaStamp)throw new Error("スタンプ機能を読み込めません");
      render(await window.KabaStamp.card());
    }catch(error){console.error(error);el("status").textContent="読み込めませんでした。通信環境を確認して、再読み込みしてください。";el("retryLoad").hidden=false;el("progress").textContent="取得できませんでした";}
    finally{loading=false}
  }
  el("retryLoad").addEventListener("click",load);
  el("linkGoogle").addEventListener("click",()=>googleAction("link"));
  el("restoreGoogle").addEventListener("click",()=>googleAction("restore"));
  if (window.kabaGoogleCallbackError) {
    const code = window.kabaGoogleCallbackError;
    el("authStatus").textContent = code === "identity_already_exists" ?
      "このGoogleアカウントには別のカードが存在します。今のカードは統合されません。連携済みカードの復旧を使うか、別のGoogleアカウントを選んでください。" :
      "Google認証が完了しませんでした。現在のカードを確認し、必要に応じてもう一度お試しください。";
    const url = new URL(location.href);
    for (const key of ["error","error_code","error_description"]) url.searchParams.delete(key);
    if (/^#(?:error|error_code|error_description)=/.test(url.hash)) url.hash = "";
    history.replaceState(history.state, "", url);
  }
  el("nicknameForm").addEventListener("submit",async e=>{
    e.preventDefault();const button=el("saveName");button.disabled=true;
    try{await window.KabaStamp.setNickname(el("nickname").value);el("nameStatus").textContent="保存しました。";}
    catch(error){console.error(error);el("nameStatus").textContent="保存できませんでした。もう一度お試しください。";}
    finally{button.disabled=false}
  });
  window.addEventListener("pageshow",e=>{if(e.persisted){setAuthBusy(false);el("authStatus").textContent="";load()}});
  load();
})();
