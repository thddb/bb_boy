import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,onAuthStateChanged,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendPasswordResetEmail,signOut} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,doc,getDoc,setDoc,getDocs,collection,deleteDoc,updateDoc,writeBatch,serverTimestamp,query,where} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const cfg={apiKey:"AIzaSyDgu93UfzThArwTLL48FQzBR0kP3WzNGxs",authDomain:"ccu-baseball-team.firebaseapp.com",projectId:"ccu-baseball-team",storageBucket:"ccu-baseball-team.firebasestorage.app",messagingSenderId:"809746376032",appId:"1:809746376032:web:14f0f3c3c5f0b0bb6fea05"};

const app=initializeApp(cfg),auth=getAuth(app),db=getFirestore(app);
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};
const shiftDays=(isoDate,delta)=>{const dt=new Date((isoDate||today())+'T00:00:00');dt.setDate(dt.getDate()+delta);return dt.getFullYear()+'-'+pad(dt.getMonth()+1)+'-'+pad(dt.getDate())};
const md=d=>(+d.slice(5,7))+'/'+(+d.slice(8,10));
const wd=d=>'日一二三四五六'[new Date(d+'T00:00').getDay()];
const hm=t=>pad(t.getHours())+':'+pad(t.getMinutes());
const nd=s=>String(s).split('-').map((x,i)=>i?x.padStart(2,'0'):x).join('-');
const dark=()=>document.documentElement.dataset.theme==='dark';
const f3=n=>n.toFixed(3).replace(/^0/,'');
const zh=(a,b)=>String(a).localeCompare(String(b),'zh-Hant');
const TABS=[['checkin','簽到'],['roster','球員'],['stats','數據'],['lineup','排陣容']];
const POS=[['P','投手',240,330],['C','捕手',240,425],['1B','一壘',350,318],['2B','二壘',298,238],['3B','三壘',130,318],['SS','游擊',182,238],['LF','左外野',105,165],['CF','中外野',240,95],['RF','右外野',375,165],['DH','指定打擊',430,420]];
const PN=Object.fromEntries(POS.map(p=>[p[0],p[1]]));
const OLD={投:'P',捕:'C',一:'1B',二:'2B',三:'3B',游:'SS',左:'LF',中:'CF',右:'RF',DH:'DH'};
let U,P,tab='checkin',mode='login',busy=0,LD=today(),C=null,RT=0,EDIT=null;
let SF='all',SK='ops',SD=-1,TR=null,TM='avg';
let PF='',PT='',PTARGET='';
let EP_ID=null,EG_ID=null;

function log(m){const l=$('#log'),d=document.createElement('div');d.textContent=m;l.append(d);while(l.children.length>3)l.firstChild.remove();setTimeout(()=>d.remove(),4500)}
function msg(x){return({'auth/email-already-in-use':'這個 Email 已經註冊過','auth/weak-password':'密碼至少 6 碼','auth/invalid-credential':'Email 或密碼錯誤','auth/invalid-email':'Email 格式不正確','permission-denied':'沒有權限做這件事'})[x.code]||('錯誤：'+(x.code||x.message))}

function csv(t){return t.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim()).map(l=>{const o=[];let c='',q=0;for(let i=0;i<l.length;i++){const ch=l[i];if(ch=='"'&&q&&l[i+1]=='"'){c+='"';i++}else if(ch=='"')q=!q;else if(ch==','&&!q){o.push(c);c=''}else c+=ch}o.push(c);return o.map(s=>s.trim())})}
async function loadGames(){return (await getDocs(collection(db,'games'))).docs.map(x=>({_id:x.id,...x.data()}))}
function agg(rows){const m={};rows.forEach(r=>{const p=m[r.player]??={player:r.player,g:new Set(),AB:0,H:0,D2:0,D3:0,HR:0,RBI:0,BB:0,SO:0,SF:0};p.g.add(r.date+r.opp);['AB','H','D2','D3','HR','RBI','BB','SO','SF'].forEach(k=>p[k]+=+r[k]||0)});return Object.values(m).map(p=>{const tb=p.H+p.D2+2*p.D3+3*p.HR,ob=p.AB+p.BB+p.SF,obp=ob?(p.H+p.BB)/ob:0,slg=p.AB?tb/p.AB:0;return{...p,G:p.g.size,avg:p.AB?p.H/p.AB:0,obp,slg,ops:obp+slg}})}
const ip2outs=v=>{const n=parseFloat(v)||0,w=Math.floor(n),f=Math.round((n-w)*10);return w*3+(f===1?1:f===2?2:0)};
const outs2ip=o=>`${Math.floor(o/3)}.${o%3}`;
const calcPer9=(n,o)=>o<=0?(n>0?'∞':'0.00'):((n*27)/o).toFixed(2);
const calcEra=(er,o)=>calcPer9(er,o);
const calcBb9=(bb,o)=>calcPer9(bb,o);
const calcK9=(so,o)=>calcPer9(so,o);
function calcStamina(pitches7d){
  const cap=120;
  const pct=Math.max(0,Math.min(100,Math.round(100-(pitches7d/cap)*100)));
  let status='充沛（可正常出賽）',warn=false;
  if(pct<25){status='高疲勞（建議休息）';warn=true}
  else if(pct<50){status='偏疲勞（控制用球）';warn=true}
  else if(pct<80){status='尚可（短局數／後援留意）'}
  return {pct,status,warn};
}
async function upd(id,v,m){await updateDoc(doc(db,'users',id),v);if(id===U?.uid)Object.assign(P,v);log(m);render()}
const gkey=r=>nd(r.date)+'|'+r.opp;

/* ---------- 球場圖 ---------- */
const FIELD=`<svg viewBox="0 0 480 450" aria-hidden="true"><path d="M240 440 L18 218 A314 314 0 0 1 462 218 Z" fill="#3E8E5A"/><path d="M240 440 L120 320 A170 170 0 0 1 360 320 Z" fill="#C9935E"/><polygon points="240,410 315,335 240,260 165,335" fill="#3E8E5A"/><line x1="240" y1="440" x2="18" y2="218" stroke="#fff" stroke-width="2"/><line x1="240" y1="440" x2="462" y2="218" stroke="#fff" stroke-width="2"/><circle cx="240" cy="335" r="16" fill="#C9935E"/>${[[240,410],[315,335],[240,260],[165,335]].map(([x,y])=>`<rect x="${x-6}" y="${y-6}" width="12" height="12" fill="#fff" transform="rotate(45 ${x} ${y})"/>`).join('')}</svg>`;

/* ---------- 趨勢圖（打者表現與投手用球數折線圖） ---------- */
function trendSvg(pts,name,lab,fmtVal=f3){
  if(pts.length<2)return '<p class="empty">至少要有兩筆紀錄才畫得出折線圖。</p>';
  const W=420,H=210,l=46,r=22,t=26,b=30,vs=pts.map(p=>p.v);
  let lo=Math.min(...vs),hi=Math.max(...vs);
  if(hi===lo){lo=Math.max(0,lo-10);hi=hi+10}
  else{const padV=(hi-lo)*0.15;lo=Math.max(0,lo-padV);hi=hi+padV}
  const X=i=>l+(W-l-r)*i/(pts.length-1),Y=v=>t+(H-t-b)*(1-(v-lo)/(hi-lo));
  const grid=[lo,(lo+hi)/2,hi].map(v=>`<line x1="${l}" y1="${Y(v)}" x2="${W-r}" y2="${Y(v)}" stroke="var(--line)"/><text x="${l-6}" y="${Y(v)+4}" font-size="11" fill="var(--dim)" text-anchor="end">${fmtVal(v)}</text>`).join('');
  const dots=pts.map((p,i)=>`<circle cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${i===pts.length-1?5:3.5}" fill="${i===pts.length-1?'var(--acc)':'var(--pri)'}"/>`).join('');
  const n=pts.length-1,last=pts[n];
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(name)}的${lab}從第 1 筆的 ${fmtVal(pts[0].v)} 變化到第 ${n+1} 筆的 ${fmtVal(last.v)}">${grid}<polyline fill="none" stroke="var(--pri)" stroke-width="3" stroke-linejoin="round" points="${pts.map((p,i)=>X(i).toFixed(1)+','+Y(p.v).toFixed(1)).join(' ')}"/>${dots}<text x="${X(n)}" y="${Y(last.v)-10}" font-size="12" font-weight="700" fill="var(--fg)" text-anchor="end">${fmtVal(last.v)}</text><text x="${l}" y="${H-8}" font-size="11" fill="var(--dim)">${md(pts[0].d)}</text><text x="${W-r}" y="${H-8}" font-size="11" fill="var(--dim)" text-anchor="end">${md(last.d)}</text></svg>`}

/* ---------- 陣容操作 ---------- */
const who=id=>C.pl.find(p=>p.id===id);
function setPos(k,id){
  C.pos[k]=id;
  if(k==='P'){if(!C.pos.DH&&!C.order.includes('P'))C.order.push('P')}
  else if(!C.order.includes(k)){
    if(k==='DH'&&C.order.includes('P'))C.order[C.order.indexOf('P')]='DH';
    else C.order.push(k)}}
function clrPos(k){
  delete C.pos[k];C.order=C.order.filter(x=>x!==k);
  if(k==='DH'&&C.pos.P&&!C.order.includes('P'))C.order.push('P')}
function lineupLines(){
  const L=C,o=L.order.map((k,i)=>{const p=who(L.pos[k]);return `${i+1}. ${p.num?'#'+p.num+' ':''}${p.name} ${k}`});
  if(L.pos.P&&!L.order.includes('P')){const p=who(L.pos.P);o.push(`P  ${p.num?'#'+p.num+' ':''}${p.name}`)}
  return [`${md(LD)}${L.opp.trim()?' vs '+L.opp.trim():''}・先發陣容`,...o]}

const V={
checkin:{
  async load(){
    const d=today();let mine=null,list=null;
    try{const s=await getDoc(doc(db,'attendance',d+'_'+U.uid));mine=s.exists()?s.data():null}catch{}
    if(P.role==='coach'){
      const [s,us,rp]=await Promise.all([getDocs(query(collection(db,'attendance'),where('date','==',d))),getDocs(collection(db,'users')),getDocs(collection(db,'roster_players'))]);
      const num=Object.fromEntries([
        ...rp.docs.map(x=>x.data()).filter(p=>p.name).map(p=>[p.name,p.num||'']),
        ...us.docs.map(x=>x.data()).filter(u=>u.name).map(u=>[u.name,u.num||''])
      ]);
      list=s.docs.map(x=>x.data()).map(a=>({name:a.name,num:num[a.name]||num[a.uid]||'',t:a.ts?.toDate?.()})).sort((a,b)=>(a.t||0)-(b.t||0))}
    return {d,mine,list}},
  html({d,mine,list}){
    let h=`<div class="cols"><section class="card" style="flex:1 1 320px;max-width:520px" aria-label="簽到"><p class="d">${md(d)}（${wd(d)}）</p><h2 style="font-size:22px">${esc(P.name)}${P.num?` <span class="d" style="font-weight:400">#${esc(P.num)}</span>`:''}</h2>`+
      (mine?`<p class="ok">今天已經簽到${mine.ts?.toDate?' '+hm(mine.ts.toDate()):''}</p>`:'<button class="btn pri big" data-a="ci">簽到</button>')+'</section>';
    if(list)h+=`<section class="card" style="flex:2 1 320px" aria-label="今日簽到名單"><div class="row"><h2>今日簽到</h2><span class="d">${list.length} 人</span></div>`+
      (list.length?'<ul class="list">'+list.map(r=>`<li><span class="d">${r.num?'#'+esc(r.num):''}</span><span>${esc(r.name)}</span><span class="d num">${r.t?hm(r.t):''}</span></li>`).join('')+'</ul>':'<p class="empty">還沒有人簽到。</p>')+'</section>';
    return h+'</div>'}},

roster:{
  async load(){
    const [s,rp]=await Promise.all([getDocs(collection(db,'users')),getDocs(collection(db,'roster_players'))]);
    const users=s.docs.map(x=>({id:x.id,...x.data()})).sort((x,y)=>(x.status=='pending'?0:1)-(y.status=='pending'?0:1)||zh(x.name,y.name));
    const players=rp.docs.map(x=>({id:x.id,...x.data()})).sort((x,y)=>zh(x.name,y.name));
    return {users,players}},
  html({users,players}){
    const isCo=P?.role==='coach';
    const b=(act,id,t)=>`<button class="btn sm" data-a="${act}" data-id="${id}">${t}</button>`;
    const rows=users.map(u=>{
      if(EDIT===u.id)return `<tr><td colspan="6" class="ed"><div class="bar" style="margin-bottom:8px"><strong>${esc(u.name)}</strong><label>背號 <input id="en" inputmode="numeric" maxlength="3" value="${esc(u.num)}" style="width:90px"></label></div><p class="s d" style="margin-bottom:6px">能守的位置（排陣容時會優先列出）</p><div class="chips">${POS.map(([k,n])=>`<label><input type="checkbox" name="ep" value="${k}"${(u.pos||[]).includes(k)?' checked':''}>${n} ${k}</label>`).join('')}</div><div class="bar" style="margin-top:10px"><button class="btn pri sm" data-a="esv" data-id="${u.id}">儲存</button><button class="btn sm" data-a="ecl">取消</button></div></td></tr>`;
      const me=u.id===U.uid;
      return `<tr><td class="l d">${u.num?'#'+esc(u.num):''}</td><td class="l">${esc(u.name)}${me?' <span class="d s">（你）</span>':''}</td><td class="l">${(u.pos||[]).join('、')||'<span class="d">未設定</span>'}</td><td class="l">${u.role==='coach'?'教練':'球員'}${u.wantCoach&&u.role!=='coach'?'<span class="d">（申請教練）</span>':''}</td><td class="l">${u.status==='pending'?'<span class="tag w">待核准</span>':'<span class="tag">已加入</span>'}</td><td class="l"><div class="bar">`+
        (!isCo?'<span class="d s">僅教練可管理</span>':
          b('ed',u.id,'背號／位置')+
          (u.status==='pending'?b('ap',u.id,'核准'):'')+
          (u.role==='coach'?b('dm',u.id,'降為球員'):b('pr',u.id,'升為教練'))+
          (me?'':b('rm',u.id,'移除')))+'</div></td></tr>'}).join('');

    const pRows=players.map(pl=>`<tr><td class="l d">${pl.num?'#'+esc(pl.num):''}</td><td class="l">${esc(pl.name)}</td><td class="l">${(pl.pos||[]).join('、')||'<span class="d">未設定</span>'}</td><td class="l">${isCo?`<button class="btn sm" data-a="pdel" data-id="${pl.id}">減少球員</button>`:'<span class="d s">僅教練可編輯</span>'}</td></tr>`).join('');

    const addPlayerCard=isCo?`<section class="card" aria-label="新增與減少球員"><h2>新增／減少目前球員</h2><p class="d s">只有教練可以在此新增或減少球隊球員名單，排陣容與下載 CSV 範本也會自動帶入。</p><div class="bar"><input id="rpn" placeholder="球員姓名" style="width:150px"><input id="rpnum" inputmode="numeric" maxlength="3" placeholder="背號" style="width:90px"></div><div class="chips">${POS.map(([k,n])=>`<label><input type="checkbox" name="rpp" value="${k}">${n} ${k}</label>`).join('')}</div><div class="bar"><button class="btn acc" data-a="rpadd">新增球員</button></div>`+
      (players.length?`<div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">姓名</th><th class="l">守備位置</th><th class="l">操作</th></tr></thead><tbody>${pRows}</tbody></table></div>`:'<p class="empty">目前沒有額外登錄的球員名單，可在上方新增。</p>')+'</section>':'';

    return `<div style="display:flex;flex-direction:column;gap:20px"><section class="card"><div class="row"><h2>帳號與身分管理</h2><span class="d s">${isCo?'教練可調整自己與他人身分、背號與守備位置':'待核准的帳號排在最前面'}</span></div><div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">姓名</th><th class="l">守備位置</th><th class="l">身分</th><th class="l">狀態</th><th class="l"></th></tr></thead><tbody>${rows}</tbody></table></div></section>${addPlayerCard}</div>`}},

stats:{
  async load(){
    const [g,us,ps,rp]=await Promise.all([loadGames(),getDocs(collection(db,'users')),getDocs(collection(db,'pitching_stats')),getDocs(collection(db,'roster_players'))]);
    const pitch=ps.docs.map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const num=Object.fromEntries([
      ...rp.docs.map(x=>x.data()).filter(p=>p.name).map(p=>[p.name,p.num||'']),
      ...us.docs.map(x=>x.data()).filter(u=>u.name).map(u=>[u.name,u.num||''])
    ]);
    return {g,pitch,num}},
  html({g,pitch,num}){
    const isCo=P?.role==='coach';
    let rows=g;
    if(SF==='last5'){const ks=new Set([...new Set(g.map(gkey))].sort().reverse().slice(0,5));rows=g.filter(r=>ks.has(gkey(r)))}
    const a=agg(rows),nm=p=>`${esc(p.player)}${num[p.player]?' #'+esc(num[p.player]):''}`;
    const top=(k,fmt,ok)=>{const t=a.filter(ok).sort((x,y)=>y[k]-x[k]).slice(0,3);return t.length?t.map((p,i)=>`<div><span>${i+1}. ${nm(p)}</span><strong class="num">${fmt(p[k])}</strong></div>`).join(''):'<p class="d s">還沒有資料</p>'};
    const hasAB=p=>p.AB>0;
    const lb=`<section class="lb" aria-label="打者排行榜"><div class="card"><h2>OPS 排行</h2>${top('ops',f3,hasAB)}</div><div class="card"><h2>打擊率排行</h2>${top('avg',f3,hasAB)}</div><div class="card"><h2>打點排行</h2>${top('RBI',String,p=>p.RBI>0)}</div></section>`;
    a.sort((x,y)=>(SK==='player'?zh(x.player,y.player):x[SK]-y[SK])*SD);
    const cols=[['player','球員',1],['G','出賽'],['AB','打數'],['H','安打'],['HR','全壘打'],['RBI','打點'],['BB','四死球'],['SO','三振'],['avg','打擊率 AVG'],['obp','上壘率 OBP'],['slg','長打率 SLG'],['ops','OPS']];
    const th=cols.map(([k,t,l])=>`<th scope="col"${l?' class="l"':''}${SK===k?` aria-sort="${SD>0?'ascending':'descending'}"`:''}><button data-a="sort" data-v="${k}" class="${SK===k?'on':''}">${t}${SK===k?(SD>0?' ▲':' ▼'):''}</button></th>`).join('');
    const tb=a.map(p=>`<tr><td class="l d">${num[p.player]?'#'+esc(num[p.player]):''}</td><td class="l"><button class="lk" data-a="tr" data-v="${esc(p.player)}">${esc(p.player)}</button></td><td>${p.G}</td><td>${p.AB}</td><td>${p.H}</td><td>${p.HR}</td><td>${p.RBI}</td><td>${p.BB}</td><td>${p.SO}</td><td>${f3(p.avg)}</td><td>${f3(p.obp)}</td><td>${f3(p.slg)}</td><td style="font-weight:700;color:var(--pri)">${f3(p.ops)}</td></tr>`).join('');

    const addBatBar=isCo?`<div class="bar"><input id="gn" placeholder="球員姓名" style="width:110px"><input id="gd" type="date" value="${today()}"><input id="go" placeholder="對手" style="width:90px"><label class="s">打數<input id="gab" type="number" min="0" value="0" style="width:60px"></label><label class="s">安打<input id="gh" type="number" min="0" value="0" style="width:60px"></label><label class="s">2B<input id="gd2" type="number" min="0" value="0" style="width:56px"></label><label class="s">3B<input id="gd3" type="number" min="0" value="0" style="width:56px"></label><label class="s">HR<input id="ghr" type="number" min="0" value="0" style="width:56px"></label><label class="s">打點<input id="grbi" type="number" min="0" value="0" style="width:60px"></label><label class="s">四死<input id="gbb" type="number" min="0" value="0" style="width:60px"></label><label class="s">三振<input id="gso" type="number" min="0" value="0" style="width:60px"></label><label class="s">犧牲<input id="gsf" type="number" min="0" value="0" style="width:56px"></label><button class="btn acc" data-a="gadd">新增打擊</button></div>`:'';

    const gSorted=[...rows].sort((x,y)=>String(y.date||'').localeCompare(String(x.date||''))||zh(x.player,y.player));
    const gDetRows=gSorted.map(r=>{
      if(isCo&&EG_ID===r._id){
        return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l"><input id="eg_p" class="mini" value="${esc(r.player||'')}" style="width:96px"></td><td><input id="eg_d" type="date" class="mini" value="${esc(r.date||'')}"></td><td><input id="eg_o" class="mini" value="${esc(r.opp||'')}" style="width:86px"></td><td><input id="eg_ab" type="number" min="0" class="mini" value="${r.AB??0}" style="width:58px"></td><td><input id="eg_h" type="number" min="0" class="mini" value="${r.H??0}" style="width:58px"></td><td><input id="eg_hr" type="number" min="0" class="mini" value="${r.HR??0}" style="width:58px"></td><td><input id="eg_rbi" type="number" min="0" class="mini" value="${r.RBI??0}" style="width:58px"></td><td><input id="eg_bb" type="number" min="0" class="mini" value="${r.BB??0}" style="width:58px"></td><td><input id="eg_so" type="number" min="0" class="mini" value="${r.SO??0}" style="width:58px"></td><td class="l"><div class="bar"><button class="btn pri sm" data-a="gsave" data-id="${esc(r._id)}">儲存</button><button class="btn sm" data-a="gcancel">取消</button></div></td></tr>`;
      }
      return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l">${esc(r.player)}</td><td>${esc(r.date||'')}</td><td class="l">${esc(r.opp||'')}</td><td>${r.AB??0}</td><td>${r.H??0}</td><td>${r.HR??0}</td><td>${r.RBI??0}</td><td>${r.BB??0}</td><td>${r.SO??0}</td><td class="l">${isCo?`<div class="bar"><button class="btn sm" data-a="gedit" data-id="${esc(r._id)}">修改</button><button class="btn sm" data-a="gdel" data-id="${esc(r._id)}">刪除</button></div>`:''}</td></tr>`;
    }).join('');
    const gDetSec=gSorted.length?`<h3>逐場打擊紀錄（點「修改」可更改該日數據再按「儲存」，或按「刪除」移除）</h3><div class="sc"><table><thead><tr><th scope="col" class="l">背號</th><th scope="col" class="l">球員</th><th scope="col">日期</th><th scope="col" class="l">對手</th><th scope="col">打數</th><th scope="col">安打</th><th scope="col">全壘打</th><th scope="col">打點</th><th scope="col">四死球</th><th scope="col">三振</th><th scope="col" class="l"></th></tr></thead><tbody>${gDetRows}</tbody></table></div>`:'';

    const pill=(v,t,cur,act)=>`<button class="btn pill${cur===v?' on':''}" data-a="${act}" data-v="${v}" aria-pressed="${cur===v}">${t}</button>`;
    let trend='';
    if(TR&&g.some(r=>r.player===TR)){
      const by={};g.filter(r=>r.player===TR).forEach(r=>(by[gkey(r)]??=[]).push(r));
      let acc=[];const pts=Object.keys(by).sort().map(k=>{acc=acc.concat(by[k]);const s=agg(acc)[0];return{d:k.split('|')[0],v:TM==='ops'?s.ops:s.avg}});
      trend=`<section class="card" aria-label="表現趨勢" style="max-width:640px"><div class="row"><h2>表現趨勢：${num[TR]?'#'+esc(num[TR])+' ':''}${esc(TR)}</h2><button class="btn sm" data-a="tr" data-v="">關閉</button></div><p class="d s">${TM==='ops'?'OPS':'打擊率'}，逐場累計（整季）</p>${trendSvg(pts,TR,TM==='ops'?'OPS':'打擊率')}<div class="bar">${pill('avg','打擊率',TM,'tm')}${pill('ops','OPS',TM,'tm')}</div></section>`}

    const refDay=PT||today();
    const d7Start=shiftDays(refDay,-6);
    const pFiltered=pitch.filter(r=>{
      const d=String(r.date||'');
      if(PF&&d<PF)return false;
      if(PT&&d>PT)return false;
      return true;
    });
    const pMap={};
    pFiltered.forEach(r=>{
      const name=r.player||'';
      if(!name)return;
      const d=String(r.date||'');
      const o=r.outs??ip2outs(r.ip);
      const pit=+r.pitches||0;
      const in7d=d>=d7Start&&d<=refDay;
      const cur=pMap[name]??={player:name,g:0,w:0,l:0,outs:0,er:0,uer:0,bb:0,so:0,pitches:0,pitches7d:0};
      cur.g+=1;
      if(r.res==='W')cur.w+=1;
      if(r.res==='L')cur.l+=1;
      cur.outs+=o;
      cur.er+=+r.er||0;
      cur.uer+=+r.uer||0;
      cur.bb+=+r.bb||0;
      cur.so+=+r.so||0;
      cur.pitches+=pit;
      if(in7d)cur.pitches7d+=pit;
    });

    const allPitchers=[...new Set([...Object.keys(pMap),...pitch.map(r=>r.player).filter(Boolean)])].sort(zh);
    const chartPitcher=PTARGET&&allPitchers.includes(PTARGET)?PTARGET:(allPitchers[0]||'');
    const pChron=[...pitch].filter(r=>r.player===chartPitcher).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
    const pPts=pChron.map(r=>({d:String(r.date||''),v:+r.pitches||0}));
    const cur7dPit=pMap[chartPitcher]?.pitches7d??0;
    const curSt=calcStamina(cur7dPit);
    const pChartSec=chartPitcher?`<section class="card" aria-label="投手用球數折線圖" style="max-width:680px"><div class="row"><h2>用球數折線圖：${num[chartPitcher]?'#'+esc(num[chartPitcher])+' ':''}${esc(chartPitcher)}</h2><select id="ptarget" aria-label="選擇投手">${allPitchers.map(n=>`<option value="${esc(n)}"${n===chartPitcher?' selected':''}>${esc(n)}${num[n]?' #'+esc(num[n]):''}</option>`).join('')}</select></div><p class="d s">逐場用球數折線圖（近 7 天累計：${cur7dPit} 球，體力估算 ${curSt.pct}%・${esc(curSt.status)}）</p>${trendSvg(pPts,chartPitcher,'用球數',v=>`${Math.round(v)}球`)}</section>`:'';

    const pSum=Object.values(pMap).map(p=>({...p,eraVal:p.outs>0?(p.er*27)/p.outs:999,st:calcStamina(p.pitches7d)})).sort((a,b)=>a.eraVal-b.eraVal||zh(a.player,b.player));
    const pTopDesc=(k,ok)=>{const t=pSum.filter(ok).sort((x,y)=>y[k]-x[k]||zh(x.player,y.player)).slice(0,3);return t.length?t.map((p,i)=>`<div><span>${i+1}. ${nm(p)}</span><strong class="num">${p[k]}</strong></div>`).join(''):'<p class="d s">還沒有資料</p>'};
    const pTopEra=()=>{const t=pSum.filter(p=>p.outs>0).sort((x,y)=>x.eraVal-y.eraVal||zh(x.player,y.player)).slice(0,3);return t.length?t.map((p,i)=>`<div><span>${i+1}. ${nm(p)}</span><strong class="num">${calcEra(p.er,p.outs)}</strong></div>`).join(''):'<p class="d s">還沒有資料</p>'};
    const plb=`<section class="lb" aria-label="投手排行榜"><div class="card"><h2>勝投王</h2>${pTopDesc('w',p=>p.w>0)}</div><div class="card"><h2>三振王</h2>${pTopDesc('so',p=>p.so>0)}</div><div class="card"><h2>自責分率排行</h2>${pTopEra()}</div></section>`;
    const pSumRows=pSum.map(p=>`<tr><td class="l d">${num[p.player]?'#'+esc(num[p.player]):''}</td><td class="l"><button class="lk" data-a="ptpick" data-v="${esc(p.player)}">${esc(p.player)}</button></td><td>${p.g}</td><td>${p.w}-${p.l}</td><td>${outs2ip(p.outs)}</td><td style="font-weight:700">${p.pitches7d}</td><td><span class="tag${p.st.warn?' w':''}">${p.st.pct}%・${esc(p.st.status)}</span></td><td>${p.er}</td><td>${p.uer}</td><td>${p.bb}</td><td>${p.so}</td><td style="font-weight:700;color:var(--pri)">${calcEra(p.er,p.outs)}</td><td>${calcBb9(p.bb,p.outs)}</td><td>${calcK9(p.so,p.outs)}</td></tr>`).join('');
    const ptb=pFiltered.map(r=>{
      const o=r.outs??ip2outs(r.ip);
      if(isCo&&EP_ID===r.id){
        return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l"><input id="ep_n" class="mini" value="${esc(r.player||'')}" style="width:96px"></td><td><input id="ep_d" type="date" class="mini" value="${esc(r.date||'')}"></td><td><select id="ep_res" class="mini"><option value=""${!r.res?' selected':''}>—</option><option value="W"${r.res==='W'?' selected':''}>勝</option><option value="L"${r.res==='L'?' selected':''}>敗</option></select></td><td><input id="ep_ip" type="number" step="0.1" min="0" class="mini" value="${outs2ip(o)}" style="width:70px"></td><td><input id="ep_pit" type="number" min="0" class="mini" value="${r.pitches??0}" style="width:72px"></td><td><input id="ep_er" type="number" min="0" class="mini" value="${r.er??0}" style="width:58px"></td><td><input id="ep_uer" type="number" min="0" class="mini" value="${r.uer??0}" style="width:58px"></td><td><input id="ep_bb" type="number" min="0" class="mini" value="${r.bb??0}" style="width:58px"></td><td><input id="ep_so" type="number" min="0" class="mini" value="${r.so??0}" style="width:58px"></td><td class="d s">儲存後算</td><td class="d s">—</td><td class="d s">—</td><td class="l"><div class="bar"><button class="btn pri sm" data-a="psave" data-id="${esc(r.id)}">儲存</button><button class="btn sm" data-a="pcancel">取消</button></div></td></tr>`;
      }
      const resTxt=r.res==='W'?'勝':r.res==='L'?'敗':'—';
      return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l">${esc(r.player)}</td><td>${esc(r.date||'')}</td><td>${resTxt}</td><td>${outs2ip(o)}</td><td>${r.pitches??0}</td><td>${r.er??0}</td><td>${r.uer??0}</td><td>${r.bb??0}</td><td>${r.so??0}</td><td style="font-weight:700;color:var(--pri)">${calcEra(+r.er||0,o)}</td><td>${calcBb9(+r.bb||0,o)}</td><td>${calcK9(+r.so||0,o)}</td><td class="l">${isCo?`<div class="bar"><button class="btn sm" data-a="pedit" data-id="${esc(r.id)}">修改</button><button class="btn sm" data-a="pdelrec" data-id="${esc(r.id)}">刪除</button></div>`:''}</td></tr>`;
    }).join('');
    const psec=`${plb}${pChartSec}<section class="card" aria-label="投手數據"><div class="row"><h2>投手數據</h2><div class="bar"><label class="s">起始日期<input id="pfrom" type="date" value="${esc(PF)}"></label><label class="s">結束日期<input id="pto" type="date" value="${esc(PT)}"></label><button class="btn sm" data-a="pclr">清除區間</button></div></div>`+
      `<div class="bar"><input id="pn" placeholder="球員姓名" style="width:115px"><input id="pd" type="date" value="${today()}"><select id="pres" aria-label="勝敗"><option value="">無關勝敗</option><option value="W">勝投 (W)</option><option value="L">敗投 (L)</option></select><label class="s">局數<input id="pip" type="number" step="0.1" min="0" placeholder="5.1" style="width:76px"></label><label class="s">用球數<input id="ppit" type="number" min="0" value="0" style="width:80px"></label><label class="s">責失<input id="per" type="number" min="0" value="0" style="width:64px"></label><label class="s">非責失<input id="puer" type="number" min="0" value="0" style="width:64px"></label><label class="s">四壞<input id="pbb" type="number" min="0" value="0" style="width:64px"></label><label class="s">三振<input id="pso" type="number" min="0" value="0" style="width:64px"></label><span class="pill-note num" id="pera">ERA 0.00</span><button class="btn acc" data-a="padd">新增紀錄</button></div>`+
      (pSum.length?`<h3>區間投手累計與近 7 天體力估算（近 7 天區間：${d7Start} ～ ${refDay}）</h3><div class="sc"><table><thead><tr><th scope="col" class="l">背號</th><th scope="col" class="l">球員</th><th scope="col">出賽</th><th scope="col">勝-敗</th><th scope="col">總局數</th><th scope="col">近7天用球</th><th scope="col" class="l">體力估算</th><th scope="col">責失分</th><th scope="col">非責失分</th><th scope="col">四壞球</th><th scope="col">三振</th><th scope="col">ERA</th><th scope="col">BB/9</th><th scope="col">K/9</th></tr></thead><tbody>${pSumRows}</tbody></table></div>`:'<p class="empty">這個日期區間還沒有投手紀錄。</p>')+
      (pFiltered.length?`<h3>區間內逐場明細（點「修改」可更改該日數據再按「儲存」，或按「刪除」移除）</h3><div class="sc"><table><thead><tr><th scope="col" class="l">背號</th><th scope="col" class="l">球員</th><th scope="col">日期</th><th scope="col">勝敗</th><th scope="col">投球局數</th><th scope="col">用球數</th><th scope="col">責失分</th><th scope="col">非責失分</th><th scope="col">四壞球</th><th scope="col">三振</th><th scope="col">ERA</th><th scope="col">BB/9</th><th scope="col">K/9</th><th scope="col" class="l"></th></tr></thead><tbody>${ptb}</tbody></table></div>`:'')+'</section>';

    return `<div style="display:flex;flex-direction:column;gap:20px">${lb}${trend}<section class="card" aria-label="打者數據"><div class="row"><h2>打者數據</h2><div class="bar" role="group" aria-label="篩選範圍">${pill('all','整季',SF,'sf')}${pill('last5','最近 5 場',SF,'sf')}</div></div>`+
      addBatBar+
      (a.length?`<div class="sc"><table><thead><tr><th scope="col" class="l">背號</th>${th}</tr></thead><tbody>${tb}</tbody></table></div><p class="d s">點欄位標題可以改變排序；點球員名字看他的表現趨勢。</p>`:'<p class="empty">還沒有資料，先在上方新增或於下方匯入一份 CSV。</p>')+
      `${gDetSec}</section>${psec}<section class="card" aria-label="匯入比賽紀錄"><h2>匯入比賽紀錄（CSV）</h2><p class="d s">範本會列出隊員；日期、對手及成績欄請自行填寫。自建 CSV 請存成 UTF-8。同一場同一位球員重複匯入會覆蓋舊資料。</p><div class="bar"><button class="btn" data-a="template">下載 CSV 範本</button><input type="file" id="f" accept=".csv" aria-label="選擇 CSV 檔"><button class="btn acc" data-a="imp">匯入</button></div></section></div>`}},

lineup:{
  async load(){
    const d=LD;
    const [us,at,gm,ls,rp]=await Promise.all([getDocs(collection(db,'users')),getDocs(query(collection(db,'attendance'),where('date','==',d))),loadGames(),getDoc(doc(db,'lineups',d)),getDocs(collection(db,'roster_players'))]);
    const st=Object.fromEntries(agg(gm).map(p=>[p.player,p])),here=new Set(at.docs.map(x=>x.data().uid));
    const activeUsers=us.docs.map(x=>({id:x.id,...x.data()})).filter(u=>u.status==='active').map(u=>({id:u.id,name:u.name,num:u.num||'',pos:u.pos||[],here:here.has(u.id),ops:st[u.name]?.AB?st[u.name].ops:null}));
    const rosterList=rp.docs.map(x=>({id:x.id,...x.data()})).filter(p=>p.name).map(p=>({id:'rp_'+p.id,name:p.name,num:p.num||'',pos:p.pos||[],here:true,ops:st[p.name]?.AB?st[p.name].ops:null}));
    const seen=new Set(activeUsers.map(p=>p.name));
    const pl=[...activeUsers,...rosterList.filter(p=>!seen.has(p.name))];
    const L={date:d,opp:'',pos:{},order:[],sel:null,all:false,pl};
    if(ls.exists()){
      const s=ls.data();L.opp=s.opp||'';
      const add=(e,k)=>{if(!e?.pid||!PN[k]||L.pos[k]||Object.values(L.pos).includes(e.pid))return false;if(!pl.some(p=>p.id===e.pid))pl.push({id:e.pid,name:e.name||'（已移除）',num:e.num||'',pos:[],ghost:1});L.pos[k]=e.pid;return true};
      (s.order||[]).forEach(e=>{const k=OLD[e.pos]||e.pos;if(add(e,k))L.order.push(k)});
      if(s.pitcher)add(s.pitcher,'P')}
    return L},
  html(L){
    const used={};Object.entries(L.pos).forEach(([k,id])=>used[id]=k);
    const spots=POS.map(([k,n,x,y])=>{const p=L.pos[k]&&who(L.pos[k]),s=L.sel===k;
      return `<button class="spot${s?' sel':''}${p?' fill':''}" style="left:${(x/4.8).toFixed(2)}%;top:${(y/4.5).toFixed(2)}%" data-a="spot" data-v="${k}" aria-pressed="${s}" aria-label="${n}：${p?esc(p.name):'尚未選人'}"><b>${k}</b><span>${p?esc(p.name):n}</span></button>`}).join('');
    const bats=L.order.map((k,i)=>{const p=who(L.pos[k]);return `<li class="bat"><b style="color:var(--pri)">${i+1}</b><span class="d num">${p.num?'#'+esc(p.num):''}</span><span>${esc(p.name)}</span><b class="pk">${k}</b><button class="sq" data-a="mv" data-v="${i}" data-d="-1" aria-label="第 ${i+1} 棒往上移"${i?'':' disabled'}>↑</button><button class="sq" data-a="mv" data-v="${i}" data-d="1" aria-label="第 ${i+1} 棒往下移"${i<L.order.length-1?'':' disabled'}>↓</button></li>`}).join('');
    const pp=L.pos.P&&!L.order.includes('P')?who(L.pos.P):null;
    let cand;
    if(!L.sel)cand=`<h2>候選球員</h2><p class="d s">點球場上的位置，這裡會列出能守這個位置的球員。</p><p class="empty">先在球場上點一個位置</p>`;
    else{
      const k=L.sel,cur=L.pos[k];
      const pool=L.pl.filter(p=>!p.ghost&&(L.all||p.here||p.id===cur)&&(!used[p.id]||used[p.id]===k));
      const fit=p=>p.pos.includes(k),srt=(a,b)=>(b.ops??-1)-(a.ops??-1)||zh(a.name,b.name);
      const A=pool.filter(fit).sort(srt),B=pool.filter(p=>!fit(p)).sort(srt);
      const btn=(p,i)=>`<button class="cand${p.id===cur?' on':''}" data-a="pick" data-v="${p.id}"><b style="color:var(--pri)">${i+1}</b><span class="d num">${p.num?'#'+esc(p.num):''}</span><span>${esc(p.name)}${p.id===cur?'<small style="color:var(--pri)">已排入此位置</small>':p.here?'':'<small>今日未簽到</small>'}</span><span class="num"><span class="d s">OPS</span> ${p.ops==null?'—':f3(p.ops)}</span></button>`;
      cand=`<h2>${PN[k]}（${k}）候選球員</h2><p class="d s">依 OPS 由高到低排序</p><label class="s" style="min-height:44px;cursor:pointer"><input type="checkbox" data-a="all"${L.all?' checked':''}>顯示未簽到的球員</label>`+
        (cur?`<button class="btn sm" data-a="clr" style="align-self:flex-start">清空${PN[k]}</button>`:'')+
        (A.length?`<div class="list">${A.map(btn).join('')}</div>`:B.length?'':'<p class="empty">沒有可以排進這個位置的球員</p>')+
        (B.length?`<h3>${A.length?'其他球員':'還沒有人登記守這個位置'}</h3><div class="list">${B.map(btn).join('')}</div>`:'')}
    const n=Object.keys(L.pos).length;
    return `<div style="display:flex;flex-direction:column;gap:20px"><section class="card"><div class="row"><div class="bar"><label>日期 <input type="date" id="ld" value="${LD}"></label><label>對手 <input id="op" value="${esc(L.opp)}" placeholder="對手名稱"></label></div><div class="bar"><button class="btn" data-a="sug">自動建議</button><button class="btn" data-a="rst">清空陣容</button><button class="btn acc" data-a="sv">儲存陣容</button></div></div><p class="d s">自動建議：只用今天有簽到的球員，依登記的守備位置和 OPS 補滿空位，棒次依 OPS 排序。</p></section>
<div class="cols">
<section class="card" style="flex:1 1 300px" aria-label="先發陣容"><h2>先發陣容</h2><p class="d s">用 ↑ ↓ 調整棒次</p>${bats||pp?`<ol class="list">${bats}</ol>`:'<p class="empty">點球場上的位置開始排陣容</p>'}${pp?`<div class="bat p"><span class="d">—</span><span class="d num">${pp.num?'#'+esc(pp.num):''}</span><span>${esc(pp.name)}</span><b class="pk">P</b></div>`:''}<p class="d s">已排 ${n} / 10 個位置（含 DH）</p><div class="bar"><button class="btn sm" data-a="img"${n?'':' disabled'}>存成圖片</button><button class="btn sm" data-a="cp"${n?'':' disabled'}>複製文字版</button></div></section>
<section class="card lu-field" style="flex:2 1 400px;align-items:center" aria-label="球場"><h2 style="align-self:flex-start">點選守備位置</h2><div class="field">${FIELD}${spots}</div><p class="d s">深藍＝目前選取的位置；白底有框＝已排好的位置</p></section>
<section class="card lu-cand" style="flex:1 1 300px" aria-label="候選球員">${cand}</section>
</div></div>`}}
};

function authView(){
  const r=mode==='reg';
  return `<section class="card auth">`+(cfg.apiKey.startsWith('貼上')?'<p class="ok" style="background:var(--warn-bg);color:var(--warn-fg)">還沒填入 firebaseConfig，請先在 index.html 設定。</p>':'')+
  `<h2>${r?'註冊新帳號':'登入'}</h2><label style="display:flex;flex-direction:column;align-items:stretch;gap:4px">Email<input id="em" type="email" autocomplete="email"></label><label style="display:flex;flex-direction:column;align-items:stretch;gap:4px">密碼<input id="pw" type="password" placeholder="至少 6 碼" autocomplete="${r?'new-password':'current-password'}"></label>`+
  (r?`<label style="display:flex;flex-direction:column;align-items:stretch;gap:4px">姓名<input id="nm"></label><label style="display:flex;flex-direction:column;align-items:stretch;gap:4px">身分<select id="wc"><option value="0">我是球員</option><option value="1">我是教練（需現任教練授權）</option></select></label>`:'')+
  `<button class="btn pri big" data-a="${r?'reg':'login'}">${r?'註冊':'登入'}</button><div class="bar"><button class="btn sm" data-a="mode" data-v="${r?'login':'reg'}">${r?'回到登入':'沒有帳號？註冊'}</button>`+
  (r?'':'<button class="btn sm" data-a="reset">忘記密碼？寄送重設連結</button>')+
  '</div><h2 class="d">追蹤中正大學棒球隊</h2><div class="bar" aria-label="社群連結"><a class="social-icon" href="https://www.instagram.com/ccu.baseball/" target="_blank" rel="noopener noreferrer" aria-label="Instagram" title="Instagram"><img src="/assets/instagram.png?v=2" alt=""></a><a class="social-icon" href="https://www.facebook.com/ccubaseball/?locale=zh_TW" target="_blank" rel="noopener noreferrer" aria-label="Facebook" title="Facebook"><img src="/assets/facebook.png" alt=""></a></div></section>'}

function shell(){
  const ok=P?.status==='active',co=ok&&P.role==='coach';
  if(!co&&tab!=='checkin')tab='checkin';
  $('#nav').innerHTML=ok?TABS.filter((t,i)=>!i||co).map(t=>`<button class="tab${t[0]==tab?' on':''}" data-a="tab" data-v="${t[0]}"${t[0]==tab?' aria-current="page"':''}>${t[1]}</button>`).join(''):'';
  $('#tools').innerHTML=`<button class="btn sm" data-a="th">${dark()?'日間':'夜間'}</button>`+(U?'<button class="btn sm" data-a="lo">登出</button>':'')}

async function render(){
  shell();
  const m=$('#main'),t=++RT;
  if(!U){m.innerHTML=authView();return}
  if(!P){m.innerHTML='<p class="empty">找不到這個帳號的隊員資料，可能已被教練移除。</p>';return}
  if(P.status!=='active'){m.innerHTML=`<p class="empty">${esc(P.name)}，註冊已送出，等教練核准後就能使用。</p>`;return}
  m.innerHTML='<p class="d">讀取中⋯</p>';
  try{const c=await V[tab].load();if(t!==RT)return;C=c;paint()}
  catch(x){if(t===RT){m.innerHTML='';log(msg(x))}}}
function paint(){$('#main').innerHTML=V[tab].html(C)}

const A={
  tab(d){tab=d.v;EDIT=null;EP_ID=null;EG_ID=null;render()},
  th(){const t=dark()?'light':'dark';document.documentElement.dataset.theme=t;try{localStorage.setItem('th',t)}catch{}shell();if(C&&U&&P?.status==='active')paint()},
  lo(){signOut(auth)},
  mode(d){mode=d.v;render()},
  async login(){await signInWithEmailAndPassword(auth,$('#em').value.trim(),$('#pw').value)},
  async reset(){
    const email=$('#em').value.trim();
    if(!email)return log('請先輸入註冊時使用的 Email');
    try{await sendPasswordResetEmail(auth,email);log('密碼重設連結已寄出，請查看信箱（含垃圾郵件）')}
    catch(x){log(msg(x))}},
  async reg(){
    const n=$('#nm').value.trim();if(!n)return log('請填寫姓名');
    busy=1;
    try{const e=$('#em').value.trim(),c=await createUserWithEmailAndPassword(auth,e,$('#pw').value);
      const p={name:n,email:e,role:'player',status:'pending',wantCoach:$('#wc').value==='1',created:serverTimestamp()};
      await setDoc(doc(db,'users',c.user.uid),p);U=c.user;P=p;log('註冊完成，等待教練核准')}
    catch(x){log(msg(x))}
    busy=0;render()},
  async ci(){const d=today();await setDoc(doc(db,'attendance',d+'_'+U.uid),{uid:U.uid,name:P.name,date:d,ts:serverTimestamp()});log('簽到完成');render()},
  ap(d){return upd(d.id,{status:'active'},'已核准')},
  pr(d){if(d.id===U.uid||confirm('確定要把這位球員升為教練？'))return upd(d.id,{role:'coach',status:'active'},'已升為教練')},
  dm(d){if(d.id===U.uid&&!confirm('確定要把自己的身分降為球員？降為後將無法進入教練管理分頁，需由其他教練改回。'))return;if(d.id!==U.uid&&!confirm('確定要把這位教練降為球員？'))return;return upd(d.id,{role:'player'},'已降為球員')},
  async rm(d){if(d.id===U.uid)return log('不能移除自己的帳號');if(!confirm('確定要從名單移除這個帳號？'))return;await deleteDoc(doc(db,'users',d.id));log('已移除');render()},
  ed(d){EDIT=d.id;paint();$('#en')?.focus()},
  ecl(){EDIT=null;paint()},
  async esv(d){
    const num=$('#en').value.trim();
    if(!/^\d{0,3}$/.test(num))return log('背號請填 0–3 位數字');
    const pos=$$('[name=ep]:checked').map(x=>x.value);
    await updateDoc(doc(db,'users',d.id),{num,pos});
    if(d.id===U.uid)Object.assign(P,{num,pos});
    EDIT=null;log('已更新背號和守備位置');render()},
  async rpadd(){
    if(P?.role!=='coach')return log('只有教練可以新增球員');
    const name=$('#rpn').value.trim(),num=$('#rpnum').value.trim();
    if(!name)return log('請填寫球員姓名');
    if(!/^\d{0,3}$/.test(num))return log('背號請填 0–3 位數字');
    const pos=$$('[name=rpp]:checked').map(x=>x.value);
    await setDoc(doc(db,'roster_players','rp_'+Date.now()),{name,num,pos,ts:serverTimestamp()});
    log('已新增球員');render()},
  async pdel(d){
    if(P?.role!=='coach')return log('只有教練可以減少球員');
    if(!confirm('確定要從球員名單移除這位球員？'))return;
    await deleteDoc(doc(db,'roster_players',d.id));
    log('已減少球員');render()},
  pclr(){PF='';PT='';paint()},
  ptpick(d){PTARGET=d.v||'';paint();$('[aria-label="投手用球數折線圖"]')?.scrollIntoView({behavior:'smooth',block:'nearest'})},
  async padd(){
    const player=$('#pn').value.trim(),date=$('#pd').value,res=$('#pres').value;
    if(!player||!date)return log('請填寫球員姓名與日期');
    const ipRaw=parseFloat($('#pip').value)||0,outs=ip2outs(ipRaw);
    const pitches=+$('#ppit').value||0;
    const er=+$('#per').value||0,uer=+$('#puer').value||0,bb=+$('#pbb').value||0,so=+$('#pso').value||0;
    await setDoc(doc(db,'pitching_stats',[date,player,Date.now()].join('_')),{player,date,res,ip:ipRaw,outs,pitches,er,uer,bb,so,era:calcEra(er,outs),ts:serverTimestamp()});
    log('已新增投手紀錄');render()},
  pedit(d){EP_ID=d.id;paint()},
  pcancel(){EP_ID=null;paint()},
  async psave(d){
    if(P?.role!=='coach')return log('只有教練可以修改數據');
    const player=$('#ep_n').value.trim(),date=$('#ep_d').value,res=$('#ep_res').value;
    if(!player||!date)return log('請填寫球員姓名與日期');
    const ipRaw=parseFloat($('#ep_ip').value)||0,outs=ip2outs(ipRaw);
    const pitches=+$('#ep_pit').value||0;
    const er=+$('#ep_er').value||0,uer=+$('#ep_uer').value||0,bb=+$('#ep_bb').value||0,so=+$('#ep_so').value||0;
    await updateDoc(doc(db,'pitching_stats',d.id),{player,date,res,ip:ipRaw,outs,pitches,er,uer,bb,so,era:calcEra(er,outs)});
    EP_ID=null;log('已儲存修改的投手紀錄');render()},
  async pdelrec(d){
    if(P?.role!=='coach')return log('只有教練可以刪除數據');
    if(!confirm('確定要刪除這筆投手紀錄？'))return;
    await deleteDoc(doc(db,'pitching_stats',d.id));
    if(EP_ID===d.id)EP_ID=null;
    log('已刪除投手紀錄');render()},
  async gadd(){
    if(P?.role!=='coach')return log('只有教練可以新增數據');
    const player=$('#gn').value.trim(),date=$('#gd').value.replace(/\//g,'-'),opp=$('#go').value.trim();
    if(!player||!date)return log('請填寫球員姓名與日期');
    const row={
      player,date,opp,
      AB:+$('#gab').value||0,H:+$('#gh').value||0,D2:+$('#gd2').value||0,D3:+$('#gd3').value||0,HR:+$('#ghr').value||0,
      RBI:+$('#grbi').value||0,BB:+$('#gbb').value||0,SO:+$('#gso').value||0,SF:+$('#gsf').value||0
    };
    await setDoc(doc(db,'games',[date,opp,player,Date.now()].join('_').replace(/\//g,'-')),row);
    log('已新增打擊紀錄');render()},
  gedit(d){EG_ID=d.id;paint()},
  gcancel(){EG_ID=null;paint()},
  async gsave(d){
    if(P?.role!=='coach')return log('只有教練可以修改數據');
    const player=$('#eg_p').value.trim(),date=$('#eg_d').value.replace(/\//g,'-'),opp=$('#eg_o').value.trim();
    if(!player||!date)return log('請填寫球員姓名與日期');
    const AB=+$('#eg_ab').value||0,H=+$('#eg_h').value||0,HR=+$('#eg_hr').value||0,RBI=+$('#eg_rbi').value||0,BB=+$('#eg_bb').value||0,SO=+$('#eg_so').value||0;
    await updateDoc(doc(db,'games',d.id),{player,date,opp,AB,H,HR,RBI,BB,SO});
    EG_ID=null;log('已儲存修改的打擊紀錄');render()},
  async gdel(d){
    if(P?.role!=='coach')return log('只有教練可以刪除數據');
    if(!confirm('確定要刪除這筆打擊紀錄？'))return;
    await deleteDoc(doc(db,'games',d.id));
    if(EG_ID===d.id)EG_ID=null;
    log('已刪除打擊紀錄');render()},
  async template(){
    const [us,rp]=await Promise.all([getDocs(collection(db,'users')),getDocs(collection(db,'roster_players'))]);
    const names=new Set([
      ...us.docs.map(x=>x.data()).filter(u=>u.status==='active'&&u.name).map(u=>u.name),
      ...rp.docs.map(x=>x.data()).filter(p=>p.name).map(p=>p.name)
    ]);
    const headers='日期,對手,球員,打數,安打,二壘安打,三壘安打,全壘打,打點,四死球,三振,高飛犧牲打';
    const cell=value=>{
      let text=String(value??'');
      if(/^[\t\r\n]/.test(text)||/^[\s\u0000-\u001f]*[=+\-@]/.test(text))text="'"+text;
      return /[",\r\n]/.test(text)?`"${text.replace(/"/g,'""')}"`:text};
    const rows=[headers,...[...names].sort(zh).map(name=>['','',name,'','','','','','','','',''].map(cell).join(','))];
    download(new Blob(['﻿'+rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}),'比賽紀錄範本.csv')},
  async imp(){
    const f=$('#f').files[0];if(!f)return log('請先選擇 CSV 檔');
    const r=csv(await f.text()),H=r.shift()||[];
    const K={日期:'date',對手:'opp',球員:'player',打數:'AB',安打:'H',二壘安打:'D2',三壘安打:'D3',全壘打:'HR',打點:'RBI',四死球:'BB',三振:'SO',高飛犧牲打:'SF'},ix=H.map(h=>K[h]);
    if(!ix.includes('date')||!ix.includes('player'))return log('找不到「日期」「球員」欄位，請確認標題列');
    const rows=r.map(c=>{const o={};ix.forEach((k,i)=>k&&(o[k]=c[i]??''));o.date=o.date.replace(/\//g,'-');['AB','H','D2','D3','HR','RBI','BB','SO','SF'].forEach(k=>o[k]=+o[k]||0);o.opp=o.opp||'';return o}).filter(o=>o.date&&o.player);
    for(let i=0;i<rows.length;i+=400){const b=writeBatch(db);rows.slice(i,i+400).forEach(o=>b.set(doc(db,'games',[o.date,o.opp,o.player].join('_').replace(/\//g,'-')),o));await b.commit()}
    log(`已匯入 ${rows.length} 筆`);render()},
  sort(d){if(SK===d.v)SD=-SD;else{SK=d.v;SD=d.v==='player'?1:-1}paint()},
  sf(d){SF=d.v;paint()},
  tr(d){TR=d.v||null;paint();if(TR)$('[aria-label="表現趨勢"]')?.scrollIntoView({behavior:'smooth',block:'nearest'})},
  tm(d){TM=d.v;paint()},
  spot(d){C.sel=d.v;paint()},
  all(d,el){C.all=el.checked;paint()},
  pick(d){if(C.pos[C.sel]===d.v)return;if(C.pos[C.sel])C.pos[C.sel]=d.v;else setPos(C.sel,d.v);paint()},
  clr(){clrPos(C.sel);paint()},
  mv(d){const i=+d.v,j=i+ +d.d,o=C.order;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];paint();$(`[data-a=mv][data-v="${j}"][data-d="${d.d}"]`)?.focus()},
  rst(){if(Object.keys(C.pos).length&&!confirm('確定要清空這天的陣容？（按「儲存陣容」後才會寫入）'))return;Object.assign(C,{pos:{},order:[],sel:null});paint()},
  sug(){
    const here=C.pl.filter(p=>!p.ghost&&p.here);if(!here.length)return log('今天還沒有人簽到');
    const used=new Set(Object.values(C.pos)),ops=id=>who(id)?.ops??-1;
    const ok=(p,k)=>p.pos.length?p.pos.includes(k):k!=='P'&&k!=='C';
    let n=0;
    for(const k of ['P','C','SS','2B','CF','3B','1B','LF','RF','DH']){
      if(C.pos[k])continue;
      const p=here.filter(p=>!used.has(p.id)&&ok(p,k)).sort((a,b)=>(b.ops??-1)-(a.ops??-1))[0];
      if(p){setPos(k,p.id);used.add(p.id);n++}}
    C.order.sort((a,b)=>ops(C.pos[b])-ops(C.pos[a]));
    paint();log(n?`已補上 ${n} 個位置，棒次依 OPS 排序，請再確認`:'沒有可以補上的球員（可以到「球員」設定守備位置）')},
  async sv(){
    const order=C.order.map(k=>{const p=who(C.pos[k]);return{pid:p.id,name:p.name,num:p.num||'',pos:k}});
    const pp=C.pos.P?who(C.pos.P):null;
    await setDoc(doc(db,'lineups',LD),{date:LD,opp:C.opp.trim(),order,pitcher:pp?{pid:pp.id,name:pp.name,num:pp.num||''}:null,saved:serverTimestamp()});
    log(`陣容已儲存（${Object.keys(C.pos).length} 個位置）`)},
  async cp(){
    try{await navigator.clipboard.writeText(lineupLines().join('\n'));log('已複製，可以直接貼到球隊群組')}
    catch{log('無法複製，請確認瀏覽器允許剪貼簿')}},
  async img(){
    await document.fonts.ready;
    const [title,...rows]=lineupLines(),s=2,W=360,H=72+rows.length*30+16,c=document.createElement('canvas'),x=c.getContext('2d');
    c.width=W*s;c.height=H*s;x.scale(s,s);
    x.fillStyle='#1F3A5F';x.beginPath();x.roundRect(0,0,W,H,16);x.fill();
    const F='"Noto Sans TC",sans-serif';
    x.fillStyle='rgba(255,255,255,.85)';x.font='14px '+F;x.fillText(title,20,34);
    x.fillStyle='#fff';x.font='17px '+F;
    rows.forEach((r,i)=>x.fillText(r,20,72+i*30));
    c.toBlob(b=>{download(b,`先發陣容_${LD}.png`);log('圖片已下載')})}
};
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),0)}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)Promise.resolve(A[b.dataset.a](b.dataset,b)).catch(x=>log(msg(x)))});
document.addEventListener('change',e=>{
  if(e.target.id==='ld'&&e.target.value){LD=e.target.value;render()}
  if(e.target.id==='pfrom'){PF=e.target.value;paint()}
  if(e.target.id==='pto'){PT=e.target.value;paint()}
  if(e.target.id==='ptarget'){PTARGET=e.target.value;paint()}
});
document.addEventListener('input',e=>{
  if(e.target.id==='op'&&C)C.opp=e.target.value;
  if(['pip','per'].includes(e.target.id)&&$('#pera')){
    const o=ip2outs($('#pip')?.value),er=+$('#per')?.value||0;
    $('#pera').textContent='ERA '+calcEra(er,o);
  }
});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.target.id==='pw'||e.target.id==='em'))$(mode==='reg'?'[data-a=reg]':'[data-a=login]')?.click()});

onAuthStateChanged(auth,async u=>{
  if(busy)return;
  U=u;P=null;C=null;
  if(u){try{
    const ref=doc(db,'users',u.uid),s=await getDoc(ref);
    if(s.exists()){
      const profile=s.data();
      if(!profile.status){
        const role=profile.role==='coach'?'coach':'player';
        const migrated={name:profile.name||u.displayName||'',email:profile.email||u.email||'',role,status:role==='coach'?'active':'pending',wantCoach:profile.wantCoach||false,created:serverTimestamp()};
        await setDoc(ref,migrated,{merge:true});
        P={...profile,...migrated};
      }else P=profile;
    }
  }catch(x){log(msg(x))}}
  render()});
render();