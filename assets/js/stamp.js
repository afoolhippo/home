(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const catalog = Array.isArray(window.GAME_CATALOG) ? window.GAME_CATALOG : [];
  const games = catalog.filter(g=>g.status==="公開済").sort((a,b)=>a.no-b.no);
  const key = g => "game"+g.no;
  // During pilot rollout, only these games award stamps. Extend this list at rollout.
  const supported = new Set([8,11,42,71,72]);
  const rewardTargets = [[10,"松"],[30,"竹"],[50,"梅"]];
  const formatter = new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"});
  const date = iso => iso && Number.isFinite(Date.parse(iso)) ? formatter.format(new Date(iso)).replaceAll("/",".") : "";
  const makeStamp = () => {
    const img=document.createElement("img");
    img.src="assets/images/stamp.png";
    img.alt="";
    img.draggable=false;
    return img;
  };
  let pageIndex=0, count=0, pageCount=1, stampMap=new Map(), filter="all", nickname="", editing=false, firstRender=true, animateFrom=Infinity;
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
  function endEditing(value) {
    editing=false;
    el("nickname").value=value;
    el("nickname").readOnly=true;
    el("editName").hidden=false;
    el("editName").textContent=value?"変更":"登録";
    el("saveName").hidden=true;
    el("cancelName").hidden=true;
  }
  function drawSheet() {
    el("sheetTitle").textContent=(pageIndex+1)+"枚目";
    el("sheetCount").textContent=Math.max(0,Math.min(20,count-pageIndex*20))+" / 20";
    el("sheetPages").textContent=(pageIndex+1)+" / "+pageCount+" 枚";
    el("prevSheet").disabled=pageIndex===0;
    el("nextSheet").disabled=pageIndex===pageCount-1;
    const cards=el("cardArea");cards.replaceChildren();
    for(let j=0;j<20;j++){
      const num=pageIndex*20+j+1,slot=document.createElement("div");
      const earned=num<=count;
      slot.className="slot"+(earned?" filled":"")+(earned&&num>animateFrom?" new":"");
      slot.setAttribute("aria-label",num+"個目："+(earned?"獲得済み":"未獲得"));
      if(earned){
        slot.style.setProperty("--angle",[-7,6,-4,9,-8,3][(num-1)%6]+"deg");
        slot.append(makeStamp());
      }else slot.textContent=num;
      cards.append(slot);
    }
    animateFrom=Infinity;
  }
  function drawList() {
    const list=el("gameList");list.replaceChildren();
    for(const g of games){
      const earned=stampMap.has(key(g)), available=supported.has(g.no);
      if(filter==="done"&&!earned || filter==="missing"&&(earned||!available))continue;
      const a=document.createElement("a");a.className="game-row"+(!earned&&!available?" planned":"");a.href=g.url;
      const icon=document.createElement("span");icon.className="game-icon";
      if(earned)icon.append(makeStamp());
      else{const empty=document.createElement("span");empty.className="empty";empty.setAttribute("aria-hidden","true");icon.append(empty);}
      const title=document.createElement("span");title.className="game-name";title.textContent=g.title;
      const detail=document.createElement("small");
      const acquired=date(stampMap.get(key(g)));
      detail.textContent=earned?(acquired?acquired+" 獲得":"獲得済み"):available?"未獲得":"導入予定";
      title.append(detail);
      const arrow=document.createElement("span");arrow.className="game-arrow";arrow.textContent="›";arrow.setAttribute("aria-hidden","true");
      a.append(icon,title,arrow);list.append(a);
    }
    if(!list.children.length){const p=document.createElement("p");p.className="empty-list";p.textContent=filter==="missing"?"対応済みの未獲得ゲームはありません。":"該当するゲームはありません。";list.append(p);}
  }
  function render(data) {
    const previous=count;
    stampMap=new Map(data.stamps.map(s=>[s.game_id,s.created_at]));
    count=games.filter(g=>stampMap.has(key(g))).length;
    totalStamps=stampMap.size;
    renderAccount(data.account);
    const firstStamp=data.stamps[0];
    const fingerprint=firstStamp?firstStamp.game_id+":"+firstStamp.created_at:"";
    let remembered;
    try{remembered=JSON.parse(sessionStorage.getItem("kaba-stamp-ui-v3")||"null");}catch{}
    // Track only display state in this tab; Supabase remains the source of truth.
    if(firstRender && remembered?.fingerprint===fingerprint && count>remembered.count)animateFrom=remembered.count;
    else if(!firstRender&&count>previous)animateFrom=previous;
    try{sessionStorage.setItem("kaba-stamp-ui-v3",JSON.stringify({fingerprint,count}));}catch{}
    pageCount=Math.max(1,Math.min(Math.ceil(games.length/20),Math.floor(count/20)+1));
    if(firstRender||count!==previous)pageIndex=pageCount-1;
    else pageIndex=Math.min(pageIndex,pageCount-1);
    firstRender=false;
    drawSheet();
    el("progress").textContent=count+" 個";
    el("collectionCount").textContent=count+" / "+games.length+" 個";
    el("collectionFill").style.width=(games.length?count/games.length*100:0)+"%";
    el("pilotNote").hidden=games.every(g=>supported.has(g.no));
    const next=rewardTargets.find(([target])=>target>count);
    el("nextReward").textContent=next?"次の粗品まで あと"+(next[0]-count)+"個！":"すべての粗品コース達成！";
    el("meterFill").style.width=next?Math.min(100,count/next[0]*100)+"%":"100%";
    el("rewardProgress").textContent=next?count+" / "+next[0]+" 個":"";
    nickname=data.nickname||"";
    if(!editing)endEditing(nickname);
    el("nickname").disabled=false;el("editName").disabled=false;el("saveName").disabled=false;
    const rewards=el("rewards");rewards.replaceChildren();
    for(const [target,label] of rewardTargets){
      const r=document.createElement("div");r.className="reward"+(count>=target?" reached":"");
      const b=document.createElement("b");b.textContent=label+"コース";
      const n=document.createElement("span");n.textContent=target+"個";
      const ss=document.createElement("small");ss.textContent=count>=target?"達成！":target>games.length?"今後の公開をお楽しみに":"あと"+(target-count)+"個";
      r.append(b,n,ss);rewards.append(r);
    }
    drawList();
  }
  el("prevSheet").addEventListener("click",()=>{if(pageIndex>0){pageIndex--;drawSheet();}});
  el("nextSheet").addEventListener("click",()=>{if(pageIndex<pageCount-1){pageIndex++;drawSheet();}});
  for(const button of document.querySelectorAll("[data-filter]")){
    button.addEventListener("click",()=>{
      filter=button.dataset.filter;
      for(const other of document.querySelectorAll("[data-filter]"))other.setAttribute("aria-pressed",String(other===button));
      drawList();
    });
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
  el("editName").addEventListener("click",()=>{
    editing=true;
    el("nickname").readOnly=false;
    el("editName").hidden=true;
    el("saveName").hidden=false;
    el("cancelName").hidden=false;
    el("nameStatus").textContent="";
    el("nickname").focus();
  });
  el("cancelName").addEventListener("click",()=>{endEditing(nickname);el("nameStatus").textContent="";});
  el("nicknameForm").addEventListener("submit",async e=>{
    e.preventDefault();if(!editing||el("saveName").disabled)return;
    const button=el("saveName");button.disabled=true;el("cancelName").disabled=true;el("nickname").readOnly=true;
    const value=el("nickname").value.trim();
    try{await window.KabaStamp.setNickname(value);nickname=value;endEditing(nickname);el("nameStatus").textContent="保存しました。";}
    catch(error){console.error(error);el("nameStatus").textContent="保存できませんでした。もう一度お試しください。";el("nickname").readOnly=false;}
    finally{button.disabled=false;el("cancelName").disabled=false;}
  });
  window.addEventListener("pageshow",e=>{if(e.persisted){setAuthBusy(false);el("authStatus").textContent="";load()}});
  load();
})();
