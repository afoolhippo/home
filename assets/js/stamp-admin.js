(() => {
  "use strict";
  const el=id=>document.getElementById(id);
  let cards=[],gameRows=[],detailsReady=false,gameReady=false,busy=false,authorized=false,version=0;
  const fmt=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"});
  const date=v=>v&&Number.isFinite(Date.parse(v))?fmt.format(new Date(v)).replaceAll("/","."):"—";
  const num=v=>Number(v).toLocaleString("ja-JP");
  const displayName=r=>String(r.nickname||"").trim()||"未登録";
  const status=(msg,kind="")=>{el("status").textContent=msg;el("status").className=kind;};
  function clear(){
    authorized=false;cards=[];gameRows=[];detailsReady=false;gameReady=false;el("dashboard").hidden=true;el("rows").replaceChildren();
    el("gameRows").replaceChildren();el("gameResults").hidden=true;el("gameStatus").textContent="集計を確認中…";
    for(const id of ["users","earnedUsers","zeroUsers","stamps","ten","linked"])el(id).textContent="0";
  }
  function deny(msg){
    clear();el("accessMessage").textContent=msg;el("access").hidden=false;
    status("管理者ページを表示できません","error");
  }
  function cell(tr,value,cls=""){
    const td=document.createElement("td");td.className=cls;td.textContent=String(value);tr.append(td);return td;
  }
  function fillHistory(panel,r){
    const heading=document.createElement("p");heading.className="history-title";heading.textContent="獲得済みゲーム（"+num(r.games.length)+"件）";panel.append(heading);
    if(!r.games.length){const empty=document.createElement("p");empty.className="muted";empty.textContent="まだスタンプを獲得していません。";panel.append(empty);return;}
    const catalog=new Map((Array.isArray(window.GAME_CATALOG)?window.GAME_CATALOG:[]).map(g=>["game"+g.no,g]));
    const list=document.createElement("ol");list.className="history-list";
    for(const stamp of r.games){
      const item=document.createElement("li"),label=document.createElement("span"),day=document.createElement("span");
      const id=String(stamp.game_id),game=catalog.get(id);label.textContent=game?.title||id+"（台帳未登録）";day.className="history-day";day.textContent=date(stamp.created_at);
      item.append(label,day);list.append(item);
    }
    panel.append(list);
  }
  function attachHistory(tbody,tr,name,r,index){
    const detail=document.createElement("tr");detail.className="history-row";detail.hidden=true;detail.id="history-"+index;
    const td=document.createElement("td");td.colSpan=6;
    const panel=document.createElement("div");panel.className="history-panel";td.append(panel);detail.append(td);tbody.append(detail);
    const trigger=document.createElement("button");trigger.type="button";trigger.className="history-toggle";trigger.textContent=displayName(r);
    trigger.setAttribute("aria-expanded","false");trigger.setAttribute("aria-controls",detail.id);
    trigger.addEventListener("click",()=>{
      if(!authorized||!detailsReady)return;
      const open=detail.hidden;
      if(open){panel.replaceChildren();fillHistory(panel,r);}else{panel.replaceChildren();}
      detail.hidden=!open;trigger.setAttribute("aria-expanded",String(open));
    });
    name.textContent="";name.append(trigger);
  }
  function render(){
    if(!authorized)return;
    const query=el("query").value.trim().toLocaleLowerCase("ja-JP"),mode=el("mode").value,stampMode=el("stampMode").value;
    const filtered=cards.filter(r=>(stampMode==="all"||(stampMode==="earned"?Number(r.stamp_count)>0:Number(r.stamp_count)===0))&&(mode==="all"||(mode==="linked"?r.google_linked:!r.google_linked))&&(!query||(displayName(r)+" "+r.card_code).toLocaleLowerCase("ja-JP").includes(query)));
    const tbody=el("rows");tbody.replaceChildren();
    for(const [index,r] of filtered.entries()){
      const tr=document.createElement("tr");
      cell(tr,Number(r.stamp_count)>0?r.rank:"—");const name=cell(tr,displayName(r),"name");
      const code=document.createElement("small");code.className="id";code.textContent=r.card_code;name.append(code);
      cell(tr,num(r.stamp_count),"num");cell(tr,date(r.card_created_at));cell(tr,date(r.last_stamp_at));
      const td=cell(tr,"");const badge=document.createElement("span");badge.className="badge"+(r.google_linked?" linked":"");badge.textContent=r.google_linked?"連携済み":"未連携";td.append(badge);tbody.append(tr);
      if(detailsReady){attachHistory(tbody,tr,name,r,index);name.append(code);}
    }
    el("resultCount").textContent=num(filtered.length)+" / "+num(cards.length)+" 件";
    el("empty").hidden=filtered.length!==0;
  }
  function show(data,hasDetails=false){
    if(!Array.isArray(data))throw Error("Invalid response");
    cards=data;authorized=true;detailsReady=hasDetails&&cards.every(r=>Array.isArray(r.games));
    el("detailNotice").hidden=detailsReady;el("detailHint").hidden=!detailsReady;
    const n=cards.length, linked=cards.filter(r=>r.google_linked).length;
    const earned=cards.filter(r=>Number(r.stamp_count)>0).length;
    el("earnedUsers").textContent=num(earned);el("zeroUsers").textContent=num(n-earned);
    el("dateNotice").hidden=!cards.some(r=>!("card_created_at" in r));
    el("users").textContent=num(n);el("stamps").textContent=num(cards.reduce((s,r)=>s+Number(r.stamp_count),0));
    el("ten").textContent=num(cards.filter(r=>Number(r.stamp_count)>=10).length);
    el("linked").textContent=n?String(Math.round(100*linked/n)):"0";
    el("access").hidden=true;el("dashboard").hidden=false;
    status("● 管理者認証済み","ok");render();
  }
  function showGameStats(data){
    if(!Array.isArray(data))throw Error("Invalid game response");
    if(!Array.isArray(window.GAME_CATALOG))throw Error("Game catalog unavailable");
    const counts=new Map(data.map(r=>[String(r.game_id),Number(r.card_count)]));
    if(data.some(r=>!r.game_id||!Number.isSafeInteger(Number(r.card_count))||Number(r.card_count)<0))throw Error("Invalid game count");
    const catalog=new Map(window.GAME_CATALOG.map(g=>["game"+g.no,g]));
    gameRows=[...catalog].filter(([id,g])=>g.status==="公開済"||counts.has(id))
      .map(([id,g])=>({id,title:g.title,url:g.status==="公開済"?g.url:null,count:counts.get(id)||0,published:g.status==="公開済"}));
    for(const [id,count] of counts)if(!catalog.has(id))gameRows.push({id,title:id+"（台帳未登録）",url:null,count,published:false});
    gameRows.sort((a,b)=>b.count-a.count||Number(a.id.replace(/^game/,""))-Number(b.id.replace(/^game/,""))||a.id.localeCompare(b.id));
    let last=-1,rank=0;
    gameRows.forEach((r,i)=>{if(r.count!==last){rank=i+1;last=r.count;}r.rank=r.count>0?rank:"—";});
    gameReady=true;el("gameStatus").textContent="全カードの獲得記録を集計しました。";el("gameResults").hidden=false;renderGames();
  }
  function renderGames(){
    if(!authorized||!gameReady)return;
    const query=el("gameQuery").value.trim().toLocaleLowerCase("ja-JP"),mode=el("gameMode").value;
    const filtered=gameRows.filter(r=>(mode==="all"||(mode==="earned"?r.count>0:r.count===0))&&(!query||(r.title+" "+r.id).toLocaleLowerCase("ja-JP").includes(query)));
    const tbody=el("gameRows");tbody.replaceChildren();const max=gameRows[0]?.count||1;
    for(const r of filtered){
      const tr=document.createElement("tr");cell(tr,r.rank);const name=cell(tr,"","name");
      if(r.url){const a=document.createElement("a");a.href=r.url;a.textContent=r.title;name.append(a);}
      else{name.textContent=r.title;}
      if(!r.published){const note=document.createElement("small");note.className="id";note.textContent="公開対象外・過去の記録";name.append(note);}
      const td=cell(tr,num(r.count),"num");
      const bar=document.createElement("div");bar.className="game-bar";bar.setAttribute("aria-hidden","true");
      const fill=document.createElement("span");fill.style.width=(100*r.count/max)+"%";bar.append(fill);td.append(bar);tbody.append(tr);
    }
    el("gameResultCount").textContent=num(filtered.length)+" / "+num(gameRows.length)+" 作品";
    el("gameEmpty").hidden=filtered.length!==0;
  }
  async function loadGameStats(seq){
    if(!authorized||seq!==version)return;
    try{
      const {data,error}=await kabaDb.rpc("kaba_admin_game_stamp_counts");
      if(seq!==version||!authorized)return;
      if(error){
        if(error.code==="42501"){deny("このアカウントには管理者権限がありません。");return;}
        el("gameStatus").textContent=error.code==="PGRST202"?"ゲーム別集計用SQLが未設定です。SQL Editorで設定してから更新してください。":"ゲーム別集計の取得に失敗しました。更新して再試行してください。";return;
      }
      showGameStats(data);
    }catch{if(seq===version&&authorized)el("gameStatus").textContent="ゲーム別集計を読み込めませんでした。更新して再試行してください。";}
  }
  async function load(){
    if(busy)return;
    busy=true;const seq=++version;clear();el("access").hidden=true;status("管理者権限を確認中…");
    el("reload").disabled=true;el("retry").disabled=true;el("gameReload").disabled=true;
    try{
      if(typeof kabaDb==="undefined")throw Error("Client unavailable");
      const session=await kabaDb.auth.getSession();
      if(seq!==version)return;
      if(session.error||!session.data.session){deny("Googleアカウントで連携・復旧してから、このページを開いてください。");return;}
      let {data,error}=await kabaDb.rpc("kaba_admin_stamp_ranking_details");
      if(seq!==version)return;
      let hasDetails=!error;
      if(error?.code==="PGRST202"){
        ({data,error}=await kabaDb.rpc("kaba_admin_stamp_ranking"));
        hasDetails=false;
      }
      if(seq!==version)return;
      if(error){
        if(error.code==="42501")deny("このアカウントには管理者権限がありません。");
        else if(error.code==="PGRST202")deny("管理者用SQLがまだ設定されていません。SQL Editorで設定後に再確認してください。");
        else deny("データの取得に失敗しました。通信またはSupabase設定をご確認ください。");
        return;
      }
      show(data,hasDetails);
      await loadGameStats(seq);
    }catch{if(seq===version)deny("管理者ページの読み込みに失敗しました。再確認してください。");}
    finally{busy=false;el("reload").disabled=false;el("retry").disabled=false;el("gameReload").disabled=false;}
  }
  // Prefix formula-like strings before quoting for spreadsheet safety.
  function csvField(v){
    let s=String(v??"");
    if(/^[\s\u0000-\u001f]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  el("csv").addEventListener("click",()=>{
    if(!authorized)return;
    const records=[["順位","ニックネーム","カードID","獲得数","カード作成日","最終獲得日","Google連携"],...cards.map(r=>[Number(r.stamp_count)>0?r.rank:"",displayName(r),r.card_code,r.stamp_count,date(r.card_created_at),date(r.last_stamp_at),r.google_linked?"連携済み":"未連携"])];
    const blob=new Blob(["\uFEFF"+records.map(row=>row.map(csvField).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="kaba_stamp_ranking_"+fmt.format(new Date()).replaceAll("/","")+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  el("gameCsv").addEventListener("click",()=>{
    if(!authorized||!gameReady)return;
    const records=[["順位","ゲームID","ゲーム名","獲得カード数","公開状況"],...gameRows.map(r=>[r.rank==="—"?"":r.rank,r.id,r.title,r.count,r.published?"公開済":"公開対象外"])];
    const blob=new Blob(["\uFEFF"+records.map(row=>row.map(csvField).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="kaba_game_stamp_counts_"+fmt.format(new Date()).replaceAll("/","")+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  el("gameQuery").addEventListener("input",renderGames);el("gameMode").addEventListener("change",renderGames);el("gameReload").addEventListener("click",load);
  el("query").addEventListener("input",render);el("mode").addEventListener("change",render);el("stampMode").addEventListener("change",render);
  el("reload").addEventListener("click",load);el("retry").addEventListener("click",load);
  window.addEventListener("pagehide",()=>{version++;clear();});
  window.addEventListener("pageshow",e=>{if(e.persisted){busy=false;load();}});
  if(typeof kabaDb!=="undefined"){
    kabaDb.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT"){version++;deny("ログイン状態が解除されました。");}else if(event==="SIGNED_IN"&&authorized){version++;busy=false;load();}});
  }
  load();
})();
