(() => {
  "use strict";
  const el=id=>document.getElementById(id);
  let cards=[],busy=false,authorized=false,version=0;
  const fmt=new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit"});
  const date=v=>v&&Number.isFinite(Date.parse(v))?fmt.format(new Date(v)).replaceAll("/","."):"—";
  const num=v=>Number(v).toLocaleString("ja-JP");
  const displayName=r=>String(r.nickname||"").trim()||"未登録";
  const status=(msg,kind="")=>{el("status").textContent=msg;el("status").className=kind;};
  function clear(){
    authorized=false;cards=[];el("dashboard").hidden=true;el("rows").replaceChildren();
    for(const id of ["users","earnedUsers","zeroUsers","stamps","ten","linked"])el(id).textContent="0";
  }
  function deny(msg){
    clear();el("accessMessage").textContent=msg;el("access").hidden=false;
    status("管理者ページを表示できません","error");
  }
  function cell(tr,value,cls=""){
    const td=document.createElement("td");td.className=cls;td.textContent=String(value);tr.append(td);return td;
  }
  function render(){
    if(!authorized)return;
    const query=el("query").value.trim().toLocaleLowerCase("ja-JP"),mode=el("mode").value,stampMode=el("stampMode").value;
    const filtered=cards.filter(r=>(stampMode==="all"||(stampMode==="earned"?Number(r.stamp_count)>0:Number(r.stamp_count)===0))&&(mode==="all"||(mode==="linked"?r.google_linked:!r.google_linked))&&(!query||(displayName(r)+" "+r.card_code).toLocaleLowerCase("ja-JP").includes(query)));
    const tbody=el("rows");tbody.replaceChildren();
    for(const r of filtered){
      const tr=document.createElement("tr");
      cell(tr,Number(r.stamp_count)>0?r.rank:"—");const name=cell(tr,displayName(r),"name");
      const code=document.createElement("small");code.className="id";code.textContent=r.card_code;name.append(code);
      cell(tr,num(r.stamp_count),"num");cell(tr,date(r.card_created_at));cell(tr,date(r.last_stamp_at));
      const td=cell(tr,"");const badge=document.createElement("span");badge.className="badge"+(r.google_linked?" linked":"");badge.textContent=r.google_linked?"連携済み":"未連携";td.append(badge);tbody.append(tr);
    }
    el("resultCount").textContent=num(filtered.length)+" / "+num(cards.length)+" 件";
    el("empty").hidden=filtered.length!==0;
  }
  function show(data){
    if(!Array.isArray(data))throw Error("Invalid response");
    cards=data;authorized=true;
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
  async function load(){
    if(busy)return;
    busy=true;const seq=++version;clear();el("access").hidden=true;status("管理者権限を確認中…");
    el("reload").disabled=true;el("retry").disabled=true;
    try{
      if(typeof kabaDb==="undefined")throw Error("Client unavailable");
      const session=await kabaDb.auth.getSession();
      if(seq!==version)return;
      if(session.error||!session.data.session){deny("Googleアカウントで連携・復旧してから、このページを開いてください。");return;}
      const {data,error}=await kabaDb.rpc("kaba_admin_stamp_ranking");
      if(seq!==version)return;
      if(error){
        if(error.code==="42501")deny("このアカウントには管理者権限がありません。");
        else if(error.code==="PGRST202")deny("管理者用SQLがまだ設定されていません。SQL Editorで設定後に再確認してください。");
        else deny("データの取得に失敗しました。通信またはSupabase設定をご確認ください。");
        return;
      }
      show(data);
    }catch{if(seq===version)deny("管理者ページの読み込みに失敗しました。再確認してください。");}
    finally{busy=false;el("reload").disabled=false;el("retry").disabled=false;}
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
  el("query").addEventListener("input",render);el("mode").addEventListener("change",render);el("stampMode").addEventListener("change",render);
  el("reload").addEventListener("click",load);el("retry").addEventListener("click",load);
  window.addEventListener("pagehide",()=>{version++;clear();});
  window.addEventListener("pageshow",e=>{if(e.persisted){busy=false;load();}});
  if(typeof kabaDb!=="undefined"){
    kabaDb.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT"){version++;deny("ログイン状態が解除されました。");}else if(event==="SIGNED_IN"&&authorized){version++;busy=false;load();}});
  }
  load();
})();
