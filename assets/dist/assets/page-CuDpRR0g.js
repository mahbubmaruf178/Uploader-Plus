import{n as $e,i as a,e as g,S as E,f as i,g as ge,m as ve,p as Ae,t as b,h as Ee,F as q,A as je,o as Ge,k as Ve}from"./vendor-solid-CXvCTU3Q.js";import{p as We,i as Je,h as p,s as y,c as ke,m as Ke,I as C,g as Me,E as Qe}from"./index-BptmDHRU.js";const xe=["mp4","mp5","mkv","mp3"],ze=()=>We.value.map(e=>({id:e.id,name:e.display_name,icon:t=>Je(e.id,t)})),U=e=>{if(!Array.isArray(e)||e.length===0)return[...xe];const t=e.map(n=>String(n||"").trim().toLowerCase().replace(/^\./,"")).filter(Boolean);return t.length>0?Array.from(new Set(t)):[...xe]},I=(e,t=[])=>{const n=(e||"doodstream").toLowerCase(),o=(t||[]).find(l=>l.host?.toLowerCase()===n&&l.title);return o?o.title:`${n} upload`},Ze=`
  /* Status pill */
  .am-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 700;
    padding: 4px 10px;
    border-radius: 999px;
  }
  .am-status-active {
    background: rgba(16, 185, 129, 0.1);
    color: #10b981;
    border: 1px solid rgba(16, 185, 129, 0.25);
  }
  .am-status-paused {
    background: rgba(245, 158, 11, 0.1);
    color: #f59e0b;
    border: 1px solid rgba(245, 158, 11, 0.25);
  }
  .am-pulse-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.2);
  }

  /* Host selector buttons */
  .am-host-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 14px;
    border-radius: 12px;
    background: #090e17;
    border: 1px solid #1e293b;
    color: #94a3b8;
    cursor: pointer;
    transition: all 0.15s ease;
  }
  .am-host-btn:hover {
    border-color: #334155;
    color: #f1f5f9;
  }
  .am-host-btn-active {
    background: rgba(99, 102, 241, 0.15);
    border-color: #6366f1;
    color: #fff;
    box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.2);
  }

  /* Inputs */
  .am-input {
    width: 100%;
    background: #090e17;
    border: 1px solid #1e293b;
    border-radius: 10px;
    padding: 8px 12px;
    color: #e2e8f0;
    font-size: 13px;
    outline: none;
    transition: all 0.15s;
  }
  .am-input:focus {
    border-color: #6366f1;
    box-shadow: 0 0 0 2px rgba(99, 102, 241, 0.15);
  }

  /* Toggle Switch */
  .am-toggle-track {
    width: 44px;
    height: 24px;
    border-radius: 999px;
    background: #1e293b;
    position: relative;
    transition: background 0.2s ease;
  }
  .am-toggle-on {
    background: #4f46e5;
  }
  .am-toggle-thumb {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #fff;
    position: absolute;
    top: 3px;
    left: 3px;
    transition: transform 0.2s ease;
  }
  .am-toggle-on .am-toggle-thumb {
    transform: translateX(20px);
  }

  /* Tag container */
  .am-tag-container {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    background: #090e17;
    border: 1px solid #1e293b;
    border-radius: 12px;
    padding: 8px 12px;
    min-height: 48px;
  }
  .am-tag {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: #1e293b;
    border: 1px solid #334155;
    color: #f1f5f9;
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 12px;
  }
  .am-tag-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #6366f1;
  }
  .am-tag-close {
    background: none;
    border: none;
    color: #94a3b8;
    cursor: pointer;
    font-size: 10px;
    padding: 0 2px;
    transition: color 0.1s;
  }
  .am-tag-close:hover {
    color: #f43f5e;
  }
  .am-tag-input {
    background: transparent;
    border: none;
    outline: none;
    font-size: 12px;
    color: #fff;
    width: 80px;
  }

  /* Badges */
  .am-host-badge {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.3px;
  }
  .am-badge-doodstream { background: rgba(168, 85, 247, 0.12); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.28); }
  .am-badge-streamtape { background: rgba(14, 165, 233, 0.12); color: #38bdf8; border: 1px solid rgba(14, 165, 233, 0.28); }
  .am-badge-google_drive { background: rgba(16, 185, 129, 0.12); color: #34d399; border: 1px solid rgba(16, 185, 129, 0.28); }
  .am-badge-onedrive { background: rgba(56, 189, 248, 0.12); color: #38bdf8; border: 1px solid rgba(56, 189, 248, 0.28); }
  .am-badge-dropbox { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-cloudflare_r2 { background: rgba(249, 115, 22, 0.12); color: #fb923c; border: 1px solid rgba(249, 115, 22, 0.28); }
  .am-badge-pikpak { background: rgba(99, 102, 241, 0.12); color: #818cf8; border: 1px solid rgba(99, 102, 241, 0.28); }
  .am-badge-pikpak_share { background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.28); }
  .am-badge-mega { background: rgba(244, 63, 94, 0.12); color: #fb7185; border: 1px solid rgba(244, 63, 94, 0.28); }
  .am-badge-terabox { background: rgba(6, 182, 212, 0.12); color: #22d3ee; border: 1px solid rgba(6, 182, 212, 0.28); }
  .am-badge-mixdrop { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-lulustream { background: rgba(236, 72, 153, 0.12); color: #f472b6; border: 1px solid rgba(236, 72, 153, 0.28); }
  .am-badge-voe { background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.28); }
  .am-badge-ftp { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-netstorage { background: rgba(20, 184, 166, 0.12); color: #2dd4bf; border: 1px solid rgba(20, 184, 166, 0.28); }
  .am-badge-s3 { background: rgba(245, 158, 11, 0.12); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.28); }
  .am-badge-cloudinary { background: rgba(59, 130, 246, 0.12); color: #60a5fa; border: 1px solid rgba(59, 130, 246, 0.28); }
  .am-badge-pcloud { background: rgba(6, 182, 212, 0.12); color: #22d3ee; border: 1px solid rgba(6, 182, 212, 0.28); }
  .am-badge-protondrive { background: rgba(139, 92, 246, 0.12); color: #a78bfa; border: 1px solid rgba(139, 92, 246, 0.28); }
  .am-badge-storj { background: rgba(14, 165, 233, 0.12); color: #38bdf8; border: 1px solid rgba(14, 165, 233, 0.28); }

  /* Toast */
  .am-toast {
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 18px;
    border-radius: 12px;
    font-size: 13px;
    font-weight: 600;
    z-index: 9999;
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);
    animation: amSlideIn 0.2s ease-out;
  }
  .am-toast-success { background: #064e3b; border: 1px solid #059669; color: #ecfdf5; }
  .am-toast-error { background: #7f1d1d; border: 1px solid #dc2626; color: #fef2f2; }
  @keyframes amSlideIn {
    from { opacity: 0; transform: translateY(-10px); }
    to { opacity: 1; transform: translateY(0); }
  }
`,L=y({targets:[]}),Q=y([]),_e=y(!0),Be=y(!1),De=y(null),be=y([]);y("");y(!1);const ne=y(""),fe=y(""),he=y(null),B=y(null),Te=y(!1),j=y({enabled:!0,host:"doodstream",account_title:"doodstream upload",folder_id:"",extensions:[...xe],rotate_accounts:!1,fallback_host:"",fallback_account_title:"",fallback_folder_id:""});y(!1);y({file_path:"",host:"doodstream",account_title:"doodstream upload",folder_id:""});y(null);y(null);let Fe=null;const oe=(e,t="success")=>{t!=="info"&&(Fe&&clearTimeout(Fe),De.value={message:e,type:t},Fe=setTimeout(()=>{De.value=null},4e3))},Ie=ke(()=>(L.value.targets||[]).some(e=>e.enabled!==!1)),Ne=ke(()=>{const e=L.value.targets||[];return e.length>0&&e.every(t=>t.enabled!==!1)}),Re=ke(()=>Array.from(new Set((L.value.targets||[]).filter(e=>e.enabled!==!1).flatMap(e=>e.extensions||xe)))),pe=ke(()=>{const e=Q.value||[],t=new Set(e.map(n=>String(n?.host||"").trim().toLowerCase()).filter(Boolean));return ze().filter(n=>t.has(n.id))});ke(()=>{const e=be.value;return{uploadingCount:e.filter(t=>t.status==="UPLOADING").length,completedCount:e.filter(t=>t.status==="COMPLETED").length,failedCount:e.filter(t=>t.status==="FAILED").length}});const Pe=(e,t=Q.value)=>{if(!e)return;let n=[];Array.isArray(e.targets)?n=e.targets:e.host&&String(e.host).trim()&&(n=[{enabled:e.enabled!==!1,host:e.host,account_title:e.account_title||"",folder_id:e.folder_id||"",extensions:e.extensions||[...xe]}]);const o=n.filter(l=>!!String(l?.host||"").trim().toLowerCase()).map(l=>{const c=String(l.host||"").trim().toLowerCase();return{enabled:l.enabled!==!1,host:c,account_title:l.account_title||I(c,t),folder_id:l.folder_id||"",extensions:U(l.extensions||e.extensions),rotate_accounts:!!l.rotate_accounts,fallback_host:String(l.fallback_host||"").trim().toLowerCase(),fallback_account_title:String(l.fallback_account_title||"").trim(),fallback_folder_id:String(l.fallback_folder_id||"").trim()}});L.value={targets:o}},qe=()=>{_e.value=!0,p.send("automotion/get-config",{}),p.send("automotion/history",{})},et=async(e,t)=>{const n=(e.targets||[]).filter(o=>o&&o.host);Be.value=!0;try{const o=await p.request("automotion/save-config",{enabled:n.some(l=>l.enabled!==!1),targets:n});o&&o.status==="ok"?(oe("AutoMotion configuration updated successfully!"),o.config&&Pe(o.config)):(t&&(L.value=t),oe(o?.message||"Failed to save configuration","error"))}catch(o){t&&(L.value=t),oe(o?.message||"Failed to save configuration","error")}finally{Be.value=!1}},Le=(e,t=!1)=>{const n=L.value,l={targets:(e||[]).filter(c=>c&&String(c.host||"").trim()!=="").map(c=>{const w=String(c.host).trim().toLowerCase();return{enabled:c.enabled!==!1,host:w,account_title:c.account_title||I(w,Q.value),folder_id:c.folder_id||"",extensions:U(c.extensions),rotate_accounts:!!c.rotate_accounts,fallback_host:String(c.fallback_host||"").trim().toLowerCase(),fallback_account_title:String(c.fallback_account_title||"").trim(),fallback_folder_id:String(c.fallback_folder_id||"").trim()}})};L.value=l,t&&et(l,n)},tt=e=>(L.value.targets||[]).some(t=>t.enabled!==!1&&t.host?.toLowerCase()===e.toLowerCase()),at=e=>{const t=(L.value.targets||[]).map(n=>({...n,enabled:e}));Le(t,!0)},Ue=(e,t,n=!1)=>{const o=(L.value.targets||[]).map((l,c)=>c===e?{...l,...t}:l);Le(o,n)},lt=e=>{const t=L.value.targets[e];t&&$e(()=>{he.value=e,ne.value="",B.value={enabled:t.enabled!==!1,host:t.host||"doodstream",account_title:t.account_title||I(t.host,Q.value),folder_id:t.folder_id||"",extensions:U(t.extensions),rotate_accounts:!!t.rotate_accounts,fallback_host:t.fallback_host||"",fallback_account_title:t.fallback_account_title||"",fallback_folder_id:t.fallback_folder_id||""}})},Oe=(e,t)=>{const n=U(e),o=String(t||"").split(/[,\s]+/).map(l=>l.trim().toLowerCase().replace(/^\./,"")).filter(Boolean);return o.length===0?n:U([...n,...o])},nt=e=>{const t=B.value;if(!t)return;const n=Oe(t.extensions,ne.value);Ue(e,{...t,extensions:n},!0),$e(()=>{he.value=null,B.value=null,ne.value=""})},Ye=()=>{$e(()=>{he.value=null,B.value=null,ne.value=""})},ot=()=>{const e=pe.value;if(e.length===0){oe("No hosts configured yet. Add an account in Host Manager first.","error");return}const n=(e.find(o=>!tt(o.id))||e[0]).id;$e(()=>{fe.value="",j.value={enabled:!0,host:n,account_title:I(n,Q.value),folder_id:"",extensions:[...xe],rotate_accounts:!1,fallback_host:"",fallback_account_title:"",fallback_folder_id:""},Te.value=!0})},st=()=>{const e=L.value.targets||[],t=j.value,n=(t.host||"doodstream").toLowerCase(),o=t.account_title||I(n,Q.value),l=Oe(t.extensions,fe.value);Le([...e,{enabled:t.enabled!==!1,host:n,account_title:o,folder_id:(t.folder_id||"").trim(),extensions:l,rotate_accounts:!!t.rotate_accounts,fallback_host:(t.fallback_host||"").trim().toLowerCase(),fallback_account_title:(t.fallback_account_title||"").trim(),fallback_folder_id:(t.fallback_folder_id||"").trim()}],!0),$e(()=>{Te.value=!1,fe.value=""})},rt=async e=>{const n=(L.value.targets||[])[e];if(!n||!await Ke({title:"Delete Target Rule",message:`Are you sure you want to delete target rule #${e+1} (${n.host}${n.account_title?` — ${n.account_title}`:""})?`,confirmText:"Delete Rule",variant:"danger"}))return;const l=L.value.targets||[];if(!l[e])return;const c=he.value;c===e?Ye():c!==null&&c>e&&(he.value=c-1),Le(l.filter((w,S)=>S!==e),!0)},it=()=>{const e=l=>{if(_e.value=!1,l&&l.status==="ok"){const c=Array.isArray(l.accounts)?l.accounts:Q.value;l.accounts&&(Q.value=l.accounts),l.config&&Pe(l.config,c)}},t=l=>{l&&l.status==="ok"&&Array.isArray(l.tasks)&&(be.value=l.tasks)},n=l=>{l&&l.status==="ok"?(Array.isArray(l.tasks)&&(be.value=l.tasks),l.message&&oe(l.message)):oe(l?.message||"Task action failed","error")},o=l=>{const c=l?.data||l;if(!c||!c.id)return;const w=be.value,S=w.findIndex(m=>m.id===c.id);if(S>=0){const m=[...w];m[S]={...m[S],...c},be.value=m}else be.value=[c,...w]};return p.on("automotion/get-config",e),p.on("automotion/history",t),p.on("automotion/delete-task",n),p.on("automotion/pause-task",n),p.on("automotion/update-task",n),p.on("automotion/add-task",n),p.on("automotion/task-queued",o),p.on("automotion/task-started",o),p.on("automotion/task-progress",o),p.on("automotion/task-paused",o),p.on("automotion/task-completed",o),p.on("automotion/task-failed",o),p.subscribe("automotion"),qe(),()=>{p.unsubscribe("automotion"),p.off("automotion/get-config",e),p.off("automotion/history",t),p.off("automotion/delete-task",n),p.off("automotion/pause-task",n),p.off("automotion/update-task",n),p.off("automotion/add-task",n),p.off("automotion/task-queued",o),p.off("automotion/task-started",o),p.off("automotion/task-progress",o),p.off("automotion/task-paused",o),p.off("automotion/task-completed",o),p.off("automotion/task-failed",o)}};var ct=b("<span><span class=am-pulse-dot>"),dt=b('<div class="flex flex-col sm:flex-row sm:items-center justify-between pb-4 sm:pb-6 border-b border-slate-800/80 gap-3 sm:gap-4"><div><div class="flex flex-wrap items-center gap-2.5 sm:gap-3"><span class="text-indigo-400 flex items-center"></span><h1 class="text-xl sm:text-2xl font-bold tracking-tight text-white">Auto Motion Middleware</h1></div><p class="text-xs sm:text-sm text-slate-400 mt-1">Automatic post-download middleware: when a download completes, files matching each target&apos;s configured extensions (<span class="text-indigo-300 font-mono font-bold"></span>) are automatically uploaded to every enabled target host.</p></div><div class="flex items-center gap-3 shrink-0"><button class="px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 transition-all flex items-center gap-2 cursor-pointer"> <span>Refresh'),ut=b('<span class="am-status-pill am-status-paused"><span class=am-pulse-dot></span>Loading...');function gt(){return(()=>{var e=dt(),t=e.firstChild,n=t.firstChild,o=n.firstChild;o.nextSibling;var l=n.nextSibling,c=l.firstChild,w=c.nextSibling,S=t.nextSibling,m=S.firstChild,H=m.firstChild;return a(o,()=>C.bot("w-6 h-6")),a(n,g(E,{get when(){return!_e.value},get fallback(){return ut()},get children(){var _=ct();return _.firstChild,a(_,()=>Ie.value?"Active Pipeline":"Paused",null),i(()=>ge(_,`am-status-pill ${Ie.value?"am-status-active":"am-status-paused"}`)),_}}),null),a(w,(()=>{var _=ve(()=>!!_e.value);return()=>_()?"loading...":ve(()=>Re.value.length>0)()?Re.value.join(", "):"none"})()),Ae(m,"click",qe,!0),a(m,()=>C.refresh("w-3.5 h-3.5"),H),e})()}Ee(["click"]);var bt=b('<span class="inline-flex items-center gap-1"><span>'),ft=b("<div>"),pt=b('<span class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300"title="No account is currently configured for this host in Host Manager">(Not Configured)'),xt=b('<span class="px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">Auto-Rotate Accounts'),ht=b('<span class="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] font-bold text-amber-300">Failover → '),mt=b('<div class=space-y-2><div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3"><div class="flex flex-wrap items-center gap-3"><label class="flex items-center cursor-pointer select-none"title="Toggle this target rule"><input type=checkbox class=sr-only><div><div class=am-toggle-thumb></div></div></label><span class="text-xs font-mono font-bold text-slate-500">#</span><span></span><div class="text-xs text-slate-200 font-semibold">Account: <span class="text-indigo-300 font-mono"></span></div><div class="text-xs text-slate-400">Folder: <span class="font-mono text-slate-300"></span></div></div><div class="flex items-center gap-1.5 shrink-0"><button type=button class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-indigo-300 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/20 transition-colors cursor-pointer flex items-center gap-1.5"title="Edit target host"> <span>Edit</span></button><button type=button title="Delete target host"class="px-2.5 py-1.5 rounded-lg text-xs font-bold text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 transition-colors cursor-pointer flex items-center gap-1.5"> <span>Delete</span></button></div></div><div class="flex flex-wrap items-center gap-1.5 pl-1"><span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Extensions:'),vt=b('<span class="px-2 py-0.5 rounded bg-slate-800/80 border border-slate-700/70 text-[10px] font-mono font-bold text-indigo-300 uppercase">.'),_t=b('<div class=sm:col-span-4><label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Backup Account</label><select class="am-input text-xs">'),$t=b('<div class=sm:col-span-4><label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Backup Folder ID</label><input type=text placeholder="Root folder"class="am-input font-mono text-xs">'),kt=b('<div class=space-y-3><div class="flex items-center justify-between"><span class="text-xs font-bold text-indigo-300 flex items-center gap-1.5"> <span>Editing Target #</span></span><label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300"><input type=checkbox><span>Enabled</span></label></div><div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"><div class=sm:col-span-4><label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Host</label><select class="am-input text-xs"></select></div><div class=sm:col-span-4><label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Account</label><select class="am-input text-xs"></select></div><div class=sm:col-span-4><label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Remote Folder ID</label><input type=text placeholder="Root folder"class="am-input font-mono text-xs"></div></div><div><label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Extensions for Target #</label><div class=am-tag-container><div class="flex items-center gap-1.5"><input type=text placeholder="Add ext..."class=am-tag-input><button type=button class="px-2 py-0.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer flex items-center"></button></div></div></div><div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5"><label class="flex items-center gap-2 cursor-pointer text-xs text-slate-200 font-semibold"><input type=checkbox class=accent-indigo-500><span>Auto-rotate across other accounts on this host on failure/quota</span></label><div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5"><div class=sm:col-span-4><label class="block text-[10px] font-bold text-indigo-300 uppercase tracking-wider mb-1">Backup Failover Host</label><select class="am-input text-xs"><option value>None (No Failover)</option></select></div></div></div><div class="flex items-center justify-end gap-2"><button type=button class="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer flex items-center gap-1.5"> <span>Save Target</span></button><button type=button class="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer">Cancel'),Se=b("<option>"),wt=b("<option selected>"),Ct=b('<span class=am-tag><span class=am-tag-dot></span><span class="font-mono uppercase font-bold text-xs">.</span><button type=button class="am-tag-close flex items-center justify-center">');function yt(e){const t=()=>B.value,n=()=>he.value===e.idx&&!!t(),o=()=>Q.value,l=()=>{const f=t();return n()&&f?f.host:e.target.host||"doodstream"},c=()=>o().filter(f=>f.host?.toLowerCase()===l().toLowerCase()),w=()=>{const f=t()?.fallback_host||"";return o().filter(s=>s.host?.toLowerCase()===f.toLowerCase())},S=()=>{const f=pe.value,s=l().toLowerCase();if(!s||f.some($=>$.id===s))return f;const h=ze().find($=>$.id===s);return[...f,{id:s,name:`${h?h.name:s} (Not Configured)`,icon:h?h.icon:C.cloud}]},m=()=>{const f=String(e.target.host||"").trim().toLowerCase();return pe.value.some(s=>s.id===f)},H=()=>U(e.target.extensions),_=()=>{const f=t();if(!f)return;const s=String(ne.value||"").trim().toLowerCase().replace(/^\./,"");if(!s)return;const h=U(f.extensions);h.includes(s)||(B.value={...f,extensions:[...h,s]}),ne.value=""},se=f=>{const s=t();if(!s)return;const h=U(s.extensions);if(h.length<=1){oe("At least one extension is required per target","error");return}B.value={...s,extensions:h.filter($=>$!==f)}},te=f=>{const s=Me(f||"doodstream");return(()=>{var h=bt(),$=h.firstChild;return a(h,()=>s.icon("w-3 h-3"),$),a($,()=>s.upperLabel),h})()};return(()=>{var f=ft();return a(f,g(E,{get when(){return ve(()=>!!n())()&&t()},get fallback(){return(()=>{var s=mt(),h=s.firstChild,$=h.firstChild,O=$.firstChild,F=O.firstChild,ae=F.nextSibling,N=O.nextSibling;N.firstChild;var Y=N.nextSibling,W=Y.nextSibling,z=W.firstChild,re=z.nextSibling,J=W.nextSibling,v=J.firstChild,D=v.nextSibling,P=$.nextSibling,M=P.firstChild,Z=M.firstChild,X=M.nextSibling,ie=X.firstChild,G=h.nextSibling;return G.firstChild,F.addEventListener("change",k=>Ue(e.idx,{enabled:k.currentTarget.checked},!0)),a(N,()=>e.idx+1,null),a(Y,()=>te(e.target.host)),a($,g(E,{get when(){return!m()},get children(){return pt()}}),W),a(re,()=>e.target.account_title||I(e.target.host,o())),a(D,()=>e.target.folder_id||"Root (Default)"),M.$$click=()=>lt(e.idx),a(M,()=>C.edit("w-3 h-3"),Z),X.$$click=()=>void rt(e.idx),a(X,()=>C.trash("w-3 h-3"),ie),a(G,g(q,{get each(){return H()},children:k=>(()=>{var R=vt();return R.firstChild,a(R,k,null),R})()}),null),a(G,g(E,{get when(){return e.target.rotate_accounts},get children(){return xt()}}),null),a(G,g(E,{get when(){return e.target.fallback_host},get children(){var k=ht();return k.firstChild,a(k,()=>e.target.fallback_host,null),a(k,(()=>{var R=ve(()=>!!e.target.fallback_account_title);return()=>R()?` (${e.target.fallback_account_title})`:""})(),null),k}}),null),i(k=>{var R=`am-toggle-track ${e.target.enabled!==!1?"am-toggle-on":""}`,K=`am-host-badge ${Me(e.target.host||"doodstream").cls}`;return R!==k.e&&ge(ae,k.e=R),K!==k.t&&ge(Y,k.t=K),k},{e:void 0,t:void 0}),i(()=>F.checked=e.target.enabled!==!1),s})()},children:s=>(()=>{var h=kt(),$=h.firstChild,O=$.firstChild,F=O.firstChild,ae=F.nextSibling;ae.firstChild;var N=O.nextSibling,Y=N.firstChild,W=$.nextSibling,z=W.firstChild,re=z.firstChild,J=re.nextSibling,v=z.nextSibling,D=v.firstChild,P=D.nextSibling,M=v.nextSibling,Z=M.firstChild,X=Z.nextSibling,ie=W.nextSibling,G=ie.firstChild;G.firstChild;var k=G.nextSibling,R=k.firstChild,K=R.firstChild,we=K.nextSibling,Ce=ie.nextSibling,ce=Ce.firstChild,ye=ce.firstChild,de=ce.nextSibling,He=de.firstChild,r=He.firstChild,u=r.nextSibling;u.firstChild;var T=Ce.nextSibling,A=T.firstChild,ee=A.firstChild,Xe=A.nextSibling;return a(O,()=>C.edit("w-3.5 h-3.5"),F),a(ae,()=>e.idx+1,null),Y.addEventListener("change",d=>{B.value={...s(),enabled:d.currentTarget.checked}}),J.addEventListener("change",d=>{const x=d.currentTarget.value;B.value={...s(),host:x,account_title:I(x,o()),folder_id:""}}),a(J,g(q,{get each(){return S()},children:d=>(()=>{var x=Se();return a(x,()=>d.name),i(()=>x.selected=s().host===d.id),i(()=>x.value=d.id),x})()})),P.addEventListener("change",d=>{B.value={...s(),account_title:d.currentTarget.value}}),a(P,g(E,{get when(){return c().length>0},get fallback(){return(()=>{var d=wt();return a(d,()=>s().account_title||I(s().host,o())),i(()=>d.value=s().account_title||I(s().host,o())),d})()},get children(){return g(q,{get each(){return c()},children:d=>(()=>{var x=Se();return a(x,()=>d.title),i(()=>x.selected=s().account_title===d.title),i(()=>x.value=d.title),x})()})}})),X.$$input=d=>{B.value={...s(),folder_id:d.currentTarget.value}},a(G,()=>e.idx+1,null),a(k,g(q,{get each(){return U(s().extensions)},children:d=>(()=>{var x=Ct(),le=x.firstChild,V=le.nextSibling;V.firstChild;var ue=V.nextSibling;return a(V,d,null),ue.$$click=()=>se(d),a(ue,()=>C.close("w-2.5 h-2.5")),x})()}),R),K.$$keydown=d=>{d.key==="Enter"&&(d.preventDefault(),_())},K.$$input=d=>{ne.value=d.currentTarget.value},we.$$click=_,a(we,()=>C.plus("w-3 h-3")),ye.addEventListener("change",d=>{B.value={...s(),rotate_accounts:d.currentTarget.checked}}),u.addEventListener("change",d=>{const x=d.currentTarget.value;B.value={...s(),fallback_host:x,fallback_account_title:x?I(x,o()):"",fallback_folder_id:""}}),a(u,g(q,{get each(){return pe.value},children:d=>(()=>{var x=Se();return a(x,()=>d.name),i(()=>x.selected=s().fallback_host===d.id),i(()=>x.value=d.id),x})()}),null),a(de,g(E,{get when(){return s().fallback_host},get children(){return[(()=>{var d=_t(),x=d.firstChild,le=x.nextSibling;return le.addEventListener("change",V=>{B.value={...s(),fallback_account_title:V.currentTarget.value}}),a(le,g(q,{get each(){return w()},children:V=>(()=>{var ue=Se();return a(ue,()=>V.title),i(()=>ue.selected=s().fallback_account_title===V.title),i(()=>ue.value=V.title),ue})()})),i(()=>le.value=s().fallback_account_title||""),d})(),(()=>{var d=$t(),x=d.firstChild,le=x.nextSibling;return le.$$input=V=>{B.value={...s(),fallback_folder_id:V.currentTarget.value}},i(()=>le.value=s().fallback_folder_id||""),d})()]}}),null),A.$$click=()=>nt(e.idx),a(A,()=>C.save("w-3.5 h-3.5"),ee),Ae(Xe,"click",Ye,!0),i(()=>Y.checked=s().enabled!==!1),i(()=>J.value=s().host),i(()=>P.value=s().account_title),i(()=>X.value=s().folder_id||""),i(()=>K.value=ne.value),i(()=>ye.checked=!!s().rotate_accounts),i(()=>u.value=s().fallback_host||""),h})()})),i(()=>ge(f,`p-3.5 rounded-xl border transition-all ${n()?"bg-indigo-950/20 border-indigo-500/50":e.target.enabled!==!1?"bg-slate-900/70 border-slate-800/90":"bg-slate-950/50 border-slate-800/40 opacity-60"}`)),f})()}Ee(["click","input","keydown"]);var St=b('<p class="mt-1 text-[10px] text-amber-400">Add accounts in <!> first.'),me=b("<option>"),Tt=b('<div class=sm:col-span-4><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Backup Account</label><select class="am-input text-xs">'),At=b('<div class=sm:col-span-4><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Backup Folder ID</label><input type=text placeholder="Root folder"class="am-input font-mono text-xs">'),Et=b('<div class="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/40 space-y-3 animate-fadeIn"><div class="flex items-center justify-between"><span class="text-xs font-bold text-indigo-300 flex items-center gap-1.5"> <span>Add New Target Rule</span></span><div class="flex items-center gap-3"><label class="flex items-center gap-2 cursor-pointer text-xs text-slate-300"><input type=checkbox><span>Enabled</span></label><button type=button class="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"> <span>Cancel</span></button></div></div><div class="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"><div class=sm:col-span-4><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Host</label><select class="am-input text-xs"></select></div><div class=sm:col-span-4><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Account Title</label><select class="am-input text-xs"></select></div><div class=sm:col-span-4><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Folder ID (Optional)</label><input type=text placeholder="Root folder"class="am-input font-mono text-xs"></div></div><div><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Extensions for this Target</label><div class=am-tag-container><div class="flex items-center gap-1.5"><input type=text placeholder="Add ext..."class=am-tag-input><button type=button class="px-2 py-0.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded cursor-pointer flex items-center"></button></div></div></div><div class="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2.5"><label class="flex items-center gap-2 cursor-pointer text-xs text-slate-200 font-semibold"><input type=checkbox class=accent-indigo-500><span>Auto-rotate across other accounts on this host if quota/rate limit or error occurs</span></label><div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5"><div class=sm:col-span-4><label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Backup Failover Host (Optional)</label><select class="am-input text-xs"><option value>None (No Failover)</option></select></div></div></div><div class="flex justify-end"><button type=button class="py-2 px-4 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white transition-colors cursor-pointer flex items-center gap-1.5"> <span>Add Target to List'),Lt=b("<option value>None"),Ht=b('<span class=am-tag><span class=am-tag-dot></span><span class="font-mono uppercase font-bold text-xs">.</span><button type=button class="am-tag-close flex items-center justify-center">');function Ft(){const e=()=>j.value,t=()=>fe.value,n=()=>Q.value,o=()=>pe.value,l=()=>n().filter(m=>m.host?.toLowerCase()===e().host.toLowerCase()),c=()=>n().filter(m=>m.host?.toLowerCase()===(e().fallback_host||"").toLowerCase()),w=()=>{const m=String(t()||"").trim().toLowerCase().replace(/^\./,"");if(!m)return;const H=e(),_=U(H.extensions);_.includes(m)||(j.value={...H,extensions:[..._,m]}),fe.value=""},S=m=>{const H=e(),_=U(H.extensions);if(_.length<=1){oe("At least one extension is required per target","error");return}j.value={...H,extensions:_.filter(se=>se!==m)}};return g(E,{get when(){return Te.value},get children(){var m=Et(),H=m.firstChild,_=H.firstChild,se=_.firstChild,te=_.nextSibling,f=te.firstChild,s=f.firstChild,h=f.nextSibling,$=h.firstChild,O=H.nextSibling,F=O.firstChild,ae=F.firstChild,N=ae.nextSibling,Y=F.nextSibling,W=Y.firstChild,z=W.nextSibling,re=Y.nextSibling,J=re.firstChild,v=J.nextSibling,D=O.nextSibling,P=D.firstChild,M=P.nextSibling,Z=M.firstChild,X=Z.firstChild,ie=X.nextSibling,G=D.nextSibling,k=G.firstChild,R=k.firstChild,K=k.nextSibling,we=K.firstChild,Ce=we.firstChild,ce=Ce.nextSibling;ce.firstChild;var ye=G.nextSibling,de=ye.firstChild,He=de.firstChild;return a(_,()=>C.plus("w-3.5 h-3.5"),se),s.addEventListener("change",r=>{j.value={...e(),enabled:r.currentTarget.checked}}),h.$$click=()=>{Te.value=!1},a(h,()=>C.close("w-3.5 h-3.5"),$),N.addEventListener("change",r=>{const u=r.currentTarget.value;j.value={...e(),host:u,account_title:I(u,n()),folder_id:""}}),a(N,g(E,{get when(){return o().length>0},get fallback(){return Lt()},get children(){return g(q,{get each(){return o()},children:r=>(()=>{var u=me();return a(u,()=>r.name),i(()=>u.selected=e().host===r.id),i(()=>u.value=r.id),u})()})}})),a(F,g(E,{get when(){return o().length===0},get children(){var r=St(),u=r.firstChild,T=u.nextSibling;return T.nextSibling,a(r,g(je,{href:"/host",class:"underline font-bold hover:text-amber-300",children:"Host Manager"}),T),r}}),null),z.addEventListener("change",r=>{j.value={...e(),account_title:r.currentTarget.value}}),a(z,g(q,{get each(){return l()},children:r=>(()=>{var u=me();return a(u,()=>r.title),i(()=>u.selected=e().account_title===r.title),i(()=>u.value=r.title),u})()}),null),a(z,g(E,{get when(){return l().length===0},get children(){var r=me();return a(r,()=>I(e().host,n())),i(()=>r.selected=e().account_title===I(e().host,n())),i(()=>r.value=I(e().host,n())),r}}),null),v.$$input=r=>{j.value={...e(),folder_id:r.currentTarget.value}},a(M,g(q,{get each(){return U(e().extensions)},children:r=>(()=>{var u=Ht(),T=u.firstChild,A=T.nextSibling;A.firstChild;var ee=A.nextSibling;return a(A,r,null),ee.$$click=()=>S(r),a(ee,()=>C.close("w-2.5 h-2.5")),u})()}),Z),X.$$keydown=r=>{r.key==="Enter"&&(r.preventDefault(),w())},X.$$input=r=>{fe.value=r.currentTarget.value},ie.$$click=w,a(ie,()=>C.plus("w-3 h-3")),R.addEventListener("change",r=>{j.value={...e(),rotate_accounts:r.currentTarget.checked}}),ce.addEventListener("change",r=>{const u=r.currentTarget.value;j.value={...e(),fallback_host:u,fallback_account_title:u?I(u,n()):"",fallback_folder_id:""}}),a(ce,g(q,{get each(){return o()},children:r=>(()=>{var u=me();return a(u,()=>r.name),i(()=>u.selected=e().fallback_host===r.id),i(()=>u.value=r.id),u})()}),null),a(K,g(E,{get when(){return e().fallback_host},get children(){return[(()=>{var r=Tt(),u=r.firstChild,T=u.nextSibling;return T.addEventListener("change",A=>{j.value={...e(),fallback_account_title:A.currentTarget.value}}),a(T,g(q,{get each(){return c()},children:A=>(()=>{var ee=me();return a(ee,()=>A.title),i(()=>ee.selected=e().fallback_account_title===A.title),i(()=>ee.value=A.title),ee})()})),i(()=>T.value=e().fallback_account_title||""),r})(),(()=>{var r=At(),u=r.firstChild,T=u.nextSibling;return T.$$input=A=>{j.value={...e(),fallback_folder_id:A.currentTarget.value}},i(()=>T.value=e().fallback_folder_id||""),r})()]}}),null),Ae(de,"click",st,!0),a(de,()=>C.check("w-3.5 h-3.5"),He),i(r=>{var u=o().length===0,T=o().length===0;return u!==r.e&&(N.disabled=r.e=u),T!==r.t&&(de.disabled=r.t=T),r},{e:void 0,t:void 0}),i(()=>s.checked=e().enabled!==!1),i(()=>N.value=e().host),i(()=>z.value=e().account_title),i(()=>v.value=e().folder_id||""),i(()=>X.value=t()),i(()=>R.checked=!!e().rotate_accounts),i(()=>ce.value=e().fallback_host||""),m}})}Ee(["click","input","keydown"]);var Dt=b('<div class="bg-[#0D1424] border border-slate-800/80 rounded-2xl p-4 sm:p-6 shadow-xl relative overflow-hidden"><div class="flex flex-wrap items-center justify-between gap-3 mb-5 sm:mb-6 pb-4 border-b border-slate-800/60"><div class="flex items-center gap-2"><span class="text-indigo-400 font-bold text-base flex items-center"></span><h2 class="text-base font-bold text-white">Target Host Rules (<!>)</h2></div><label><span class="text-xs font-bold text-slate-300">Enable All Targets</span><input type=checkbox class=sr-only><div><div class=am-toggle-thumb></div></div></label></div><div class=space-y-5><div class=space-y-3><div class="flex items-center justify-between"><label class="block text-xs font-bold text-slate-400 uppercase tracking-wider">Configured Target Hosts (Each target has its own Enabled, Host, Account, Folder &amp; Extensions)</label><button type=button class="px-3 py-1.5 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"><span>Add Target Host</span></button></div><div class="space-y-2.5 pt-1"></div><span class="text-[11px] text-slate-500 block">Downloaded files matching a target&apos;s extensions will automatically upload to <strong>all <!> enabled target host(s)</strong> concurrently. Changes are saved automatically.'),Mt=b('<div class="p-8 rounded-xl border border-slate-800/80 bg-slate-950/40 text-center space-y-2"><div class="flex justify-center"><svg class="animate-spin h-5 w-5 text-indigo-400"fill=none viewBox="0 0 24 24"><circle class=opacity-25 cx=12 cy=12 r=10 stroke=currentColor stroke-width=4></circle><path class=opacity-75 fill=currentColor d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg></div><p class="text-xs text-slate-400">Loading AutoMotion target rules...'),Bt=b('<p class="text-xs text-slate-400">No host accounts are configured in Host Manager. <!> to enable AutoMotion targets.'),It=b('<div class="p-6 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 text-center space-y-2"><div class="text-sm font-bold text-slate-300">None'),Nt=b('<p class="text-xs text-slate-400">No AutoMotion target rules configured yet. Click <span class="font-semibold text-indigo-300">+ Add Target Host</span> to create one.');function Rt(){const e=()=>L.value.targets||[],t=()=>pe.value,n=()=>e().filter(o=>o.enabled!==!1).length;return(()=>{var o=Dt(),l=o.firstChild,c=l.firstChild,w=c.firstChild,S=w.nextSibling,m=S.firstChild,H=m.nextSibling;H.nextSibling;var _=c.nextSibling,se=_.firstChild,te=se.nextSibling,f=te.nextSibling,s=l.nextSibling,h=s.firstChild,$=h.firstChild,O=$.firstChild,F=O.nextSibling,ae=F.firstChild,N=$.nextSibling,Y=N.nextSibling,W=Y.firstChild,z=W.nextSibling,re=z.firstChild,J=re.nextSibling;return J.nextSibling,a(w,()=>C.settings("w-5 h-5")),a(S,()=>e().length,H),te.addEventListener("change",v=>at(v.currentTarget.checked)),Ae(F,"click",ot,!0),a(F,()=>C.plus("w-3.5 h-3.5"),ae),a(h,g(Ft,{}),N),a(N,g(E,{get when(){return!_e.value||e().length>0},get fallback(){return Mt()},get children(){return g(E,{get when(){return e().length>0},get fallback(){return(()=>{var v=It();return v.firstChild,a(v,g(E,{get when(){return t().length===0},get fallback(){return Nt()},get children(){var D=Bt(),P=D.firstChild,M=P.nextSibling;return M.nextSibling,a(D,g(je,{href:"/host",class:"text-indigo-400 hover:text-indigo-300 font-semibold underline",children:"Configure a host in Host Manager"}),M),D}}),null),v})()},get children(){return g(q,{get each(){return e()},children:(v,D)=>g(yt,{target:v,get idx(){return D()}})})}})}})),a(z,n,J),i(v=>{var D=`flex items-center gap-3 select-none ${e().length===0?"opacity-40 cursor-not-allowed":"cursor-pointer"}`,P=e().length===0,M=`am-toggle-track ${Ne.value?"am-toggle-on":""}`,Z=t().length===0;return D!==v.e&&ge(_,v.e=D),P!==v.t&&(te.disabled=v.t=P),M!==v.a&&ge(f,v.a=M),Z!==v.o&&(F.disabled=v.o=Z),v},{e:void 0,t:void 0,a:void 0,o:void 0}),i(()=>te.checked=Ne.value),o})()}Ee(["click"]);var jt=b('<div class="p-3.5 sm:p-5 lg:p-6 w-full space-y-5 sm:space-y-6"><style>'),zt=b('<div><span class="inline-flex items-center"></span><span>');function Ut(){let e;return Ge(()=>{e=it()}),Ve(()=>{e?.()}),(()=>{var t=jt(),n=t.firstChild;return a(n,Ze),a(t,g(E,{get when(){return De.value},children:o=>(()=>{var l=zt(),c=l.firstChild,w=c.nextSibling;return a(c,(()=>{var S=ve(()=>o().type==="error");return()=>S()?C.alertTriangle("w-4 h-4"):C.checkCircle("w-4 h-4")})()),a(w,()=>o().message),i(()=>ge(l,`am-toast ${o().type==="error"?"am-toast-error":"am-toast-success"}`)),l})()}),null),a(t,g(gt,{}),null),a(t,g(Qe,{name:"AutoMotionTargetsCard",variant:"inline",get children(){return g(Rt,{})}}),null),t})()}export{Ut as AutoMotionManager,Ut as default};
