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
const TABS=[['checkin','簽到'],['roster','球員'],['live','比賽紀錄'],['stats','數據'],['lineup','排陣容'],['prep','備忘／測驗']];
const POS=[['P','投手',240,330],['C','捕手',240,425],['1B','一壘',350,318],['2B','二壘',298,238],['3B','三壘',130,318],['SS','游擊',182,238],['LF','左外野',105,165],['CF','中外野',240,95],['RF','右外野',375,165],['DH','指定打擊',430,420]];
const PN=Object.fromEntries(POS.map(p=>[p[0],p[1]]));
const OLD={投:'P',捕:'C',一:'1B',二:'2B',三:'3B',游:'SS',左:'LF',中:'CF',右:'RF',DH:'DH'};
const DEFAULT_PITCH_CAP=75;
let U,P,tab='checkin',mode='login',busy=0,LD=today(),C=null,RT=0,EDIT=null;
let SF='all',SK='ops',SD=-1,TR=null,TM='avg';
let PF='',PT='',PTARGET='',GAME_VIEW=null,ONLY_THIS_GAME=false,EDIT_GSUM=false;
let EP_ID=null,EG_ID=null,EF_ID=null;
let LIVE=null;
let ATT_FROM=shiftDays(today(),-30),ATT_TO=today();
let URL_CI=(()=>{const p=new URLSearchParams(location.search);return p.get('ci_code')?{date:p.get('ci_date')||today(),code:p.get('ci_code')}:null})();
const genCode=()=>{const s='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let o='';for(let i=0;i<5;i++)o+=s[Math.floor(Math.random()*s.length)];return o};
const timeToMin=hmStr=>{if(!hmStr||!hmStr.includes(':'))return null;const [h,m]=hmStr.split(':').map(Number);return h*60+m};
const nowHm=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};

let QUIZ_BANK=[
  {id:'q1',q:'無人出局一壘有人，右外野深遠安打，游擊手（SS）與二壘手（2B）的轉傳分工原則為何？',opts:['游擊手負責外野轉傳（Cutoff），二壘手補位二壘壘包','二壘手跑向右外野轉傳，游擊手守在三壘','兩人同時衝向外野接球，三壘手補二壘'],ans:0,exp:'右外野方向深遠安打通常由游擊手擔任第一線 Cutoff 對準三壘或本壘，二壘手負責看管二壘壘包。'},
  {id:'q2',q:'一出局一、三壘有人，打者擊出二壘方向滾地球（雙殺機會），游擊手與一壘手的第一時間動作是？',opts:['游擊手快速踩二壘轉傳一壘，三壘手注意三壘跑者動向','二壘手直接傳本壘，游擊手原地不動','一壘手離開壘包去幫二壘手接球'],ans:0,exp:'一出局拚雙殺優先抓二壘再轉傳一壘結束半局；三壘手需同時牽制三壘跑者避免提前起跑。'},
  {id:'q3',q:'無人出局二壘有人，打者擺出短打姿勢點向三壘方向，三壘手衝前處理時誰要補三壘？',opts:['游擊手（SS）補位三壘','左外野手衝進來補三壘','捕手跑去補三壘'],ans:0,exp:'三壘手趨前處理短打時，游擊手必須第一時間移動補位三壘，防止二壘跑者趁隙上三壘。'},
  {id:'q4',q:'一壘有人、投手牽制一壘暴傳球滾向界外區，誰應該第一時間在一壘後方補位？',opts:['右外野手（RF）','中外野手（CF）','三壘手（3B）'],ans:0,exp:'投球或牽制往一壘方向時，右外野手每一球都應向一壘後方移動補位。'},
  {q:'兩出局滿壘、兩好三壞滿球數，打者擊出內野滾地球，守備方最穩當的選擇是？',opts:['傳向最近且有封殺狀態的壘包（如二壘或一壘）抓第三個出局數','一定要傳本壘觸殺跑者','等跑者跑過再傳三壘'],ans:0,exp:'兩出局滿壘所有跑者皆為強迫進壘（Force Play），傳向最近且最穩的封殺壘包即可結束該局。'},
  {q:'無人出局一壘有人，左外野前落地安打，一壘跑者積極衝向三壘時，左外野手回傳目標應對準？',opts:['三壘轉傳手（三壘手／游擊手對準三壘壘包）','直接高拋傳向一壘','傳給二壘手慢慢處理'],ans:0,exp:'左外野前安打應壓低球路對準三壘轉傳線，阻止跑者多推進一個壘包。'}
];
const GEN_TEMPLATES=[
  {q:'無人出局一、二壘有人，打者執行犧牲觸擊，一壘手與三壘手衝前處理時，二壘與游擊如何補位？',opts:['二壘手補一壘，游擊手補三壘','游擊手補一壘，二壘手補三壘','投手補一壘，捕手補三壘'],ans:0,exp:'一、二壘有人觸擊時，一壘手與三壘手趨前守備，二壘手通常往一壘補位、游擊手往三壘補位。'},
  {q:'一出局三壘有人，打者擊出內野滾地球，內野手第一時間的守備判斷原則是？',opts:['看球與跑者位置決定抓本壘或一壘，不盲目硬傳本壘造成雙失','不管怎樣一定要傳本壘','直接傳向二壘'],ans:0,exp:'一出局三壘有人滾地球需視三壘跑者啟動時機與傳球距離決定抓本壘或一壘，避免傳球失誤讓跑者免費回來。'},
  {q:'兩人出局二壘有人，打者擊出中外野平飛安打，二壘跑者繞過三壘往本壘衝，中外野手應傳向哪裡？',opts:['直接回傳本壘或內野轉傳線阻止得分','傳向二壘抓回壘跑者','慢慢傳回內野'],ans:0,exp:'兩人出局二壘有人安打時二壘跑者大多直接繞三壘拚本壘，外野手應果斷對準本壘或轉傳手回傳。'},
  {q:'一壘有人、暗號下達打帶跑（Hit & Run），打者與一壘跑者最需要注意什麼？',opts:['跑者起跑時打者盡量把球打向地面或反方向，避免擊出高飛球雙殺','打者一定要等球進壘再看狀況','跑者等球落地再起跑'],ans:0,exp:'打帶跑戰術下，跑者提前起跑，打者需設法把球打進場內（尤其地面或反方向），避免平飛球或高飛球讓跑者回壘不及。'}
];
let QUIZ_IDX=0,QUIZ_ANS=null,QUIZ_DONE=false,QUIZ_RECORDS=[],QUIZ_EDIT_ID=null,GEN_PTR=0;

function log(m){const l=$('#log'),d=document.createElement('div');d.textContent=m;l.append(d);while(l.children.length>3)l.firstChild.remove();setTimeout(()=>d.remove(),4500)}
function msg(x){return({'auth/email-already-in-use':'這個 Email 已經註冊過','auth/weak-password':'密碼至少 6 碼','auth/invalid-credential':'Email 或密碼錯誤','auth/invalid-email':'Email 格式不正確','permission-denied':'沒有權限做這件事'})[x.code]||('錯誤：'+(x.code||x.message))}
const safeGet=async colName=>{try{return await getDocs(collection(db,colName))}catch{return null}};

function csv(t){return t.replace(/^﻿/,'').split(/\r?\n/).filter(l=>l.trim()).map(l=>{const o=[];let c='',q=0;for(let i=0;i<l.length;i++){const ch=l[i];if(ch=='"'&&q&&l[i+1]=='"'){c+='"';i++}else if(ch=='"')q=!q;else if(ch==','&&!q){o.push(c);c=''}else c+=ch}o.push(c);return o.map(s=>s.trim())})}
async function loadGames(){const s=await safeGet('games');return (s?.docs||[]).map(x=>({_id:x.id,...x.data()}))}
function agg(rows){const m={};rows.forEach(r=>{const p=m[r.player]??={player:r.player,g:new Set(),AB:0,H:0,D2:0,D3:0,HR:0,RBI:0,BB:0,SO:0,SF:0};p.g.add(r.gameId||(r.date+r.opp));['AB','H','D2','D3','HR','RBI','BB','SO','SF'].forEach(k=>p[k]+=+r[k]||0)});return Object.values(m).map(p=>{const tb=p.H+p.D2+2*p.D3+3*p.HR,ob=p.AB+p.BB+p.SF,obp=ob?(p.H+p.BB)/ob:0,slg=p.AB?tb/p.AB:0;return{...p,G:p.g.size,avg:p.AB?p.H/p.AB:0,obp,slg,ops:obp+slg}})}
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
const gkey=r=>r.gameId||(nd(r.date)+'|'+r.opp);

function newLiveState(players=[]){
  return {
    date:today(),opp:'',curInn:1,
    starters:[],
    pitchCaps:{},
    posMap:{},
    innings:[{inn:1,subs:[],batLogs:[],oppLogs:[],oppRuns:0,pitLogs:[],pit:{pitcher:players[0]||'',strikes:0,balls:0,fouls:0,outs:0,er:0,uer:0,bb:0,so:0,res:''},fldLogs:[]}],
    curBat:{player:players[0]||'',pitches:[],rbi:0},
    curFld:{player:players[0]||'',pos:''}
  };
}
function saveLiveDraft(){try{if(LIVE)localStorage.setItem('bb_live_draft',JSON.stringify(LIVE))}catch{}}
function loadLiveDraft(){try{const s=localStorage.getItem('bb_live_draft');return s?JSON.parse(s):null}catch{return null}}
function activePlayersInLive(L,fallbackNames=[]){
  const map=new Map();
  (L.starters||[]).forEach(s=>{if(s.player)map.set(s.player,{player:s.player,pos:s.pos||'',order:s.order||''})});
  L.innings.forEach(x=>{
    if(x.inn<=L.curInn){
      (x.subs||[]).forEach(sb=>{
        if(sb.outPlayer&&map.has(sb.outPlayer)){
          const old=map.get(sb.outPlayer);
          map.delete(sb.outPlayer);
          if(sb.inPlayer)map.set(sb.inPlayer,{player:sb.inPlayer,pos:sb.pos||old.pos,order:old.order});
        }else if(sb.inPlayer){
          map.set(sb.inPlayer,{player:sb.inPlayer,pos:sb.pos||'',order:''});
        }
      });
    }
  });
  const list=[...map.values()].map(x=>x.player).filter(Boolean);
  return list.length?list:fallbackNames;
}
function formatGameReport(gm){
  const date=gm.date||today(),opp=gm.opp||'對手',inns=gm.inningsCount||1;
  const ourR=gm.ourRuns??gm.batR??0,oppR=gm.oppRuns??0;
  const resTag=ourR>oppR?'勝':ourR<oppR?'敗':'和';
  const lines=[
    `【中正大學棒球隊・賽後戰報】`,
    `日期：${date}｜對手：${opp}`,
    `比數：我方 ${ourR} ： ${oppR} 對手（${resTag}・打滿 ${inns} 局）`,
    `團隊數據：打擊 ${gm.batH||0} 安打 / ${gm.batAB||0} 打數、守備失誤 ${gm.fldE||0} 次、投手群總用球 ${gm.pitPitches||0} 球`
  ];
  const topBats=(gm.batRows||[]).filter(b=>b.H>0||b.RBI>0).sort((a,b)=>(b.H+b.RBI)-(a.H+a.RBI)).slice(0,3);
  if(topBats.length)lines.push(`打擊亮點：${topBats.map(b=>`${b.player}(${b.AB}AB ${b.H}H${b.HR?' '+b.HR+'HR':''}${b.RBI?' '+b.RBI+'RBI':''})`).join('、')}`);
  const pits=(gm.pitRows||[]);
  if(pits.length)lines.push(`投手群：${pits.map(p=>`${p.player}(${outs2ip(p.outs)}局 ${p.pitches}球 ${p.so}K ${p.er}ER)`).join('、')}`);
  if((gm.subs||[]).length)lines.push(`換人調度：${gm.subs.join('；')}`);
  return lines.join('\n');
}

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
    const d=today();
    const [sessSnap,mineSnap,usSnap,rpSnap,allSessSnap,allAttSnap]=await Promise.all([
      getDoc(doc(db,'practice_sessions',d)).catch(()=>null),
      getDoc(doc(db,'attendance',d+'_'+U.uid)).catch(()=>null),
      safeGet('users'),
      safeGet('roster_players'),
      P.role==='coach'?safeGet('practice_sessions'):Promise.resolve(null),
      P.role==='coach'?safeGet('attendance'):Promise.resolve(null)
    ]);
    const session=sessSnap?.exists?.()?sessSnap.data():null;
    const mine=mineSnap?.exists?.()?mineSnap.data():null;
    const activeUsers=(usSnap?.docs||[]).map(x=>({id:x.id,...x.data()})).filter(u=>u.status==='active');
    const num=Object.fromEntries([
      ...(rpSnap?.docs||[]).map(x=>x.data()).filter(p=>p.name).map(p=>[p.name,p.num||'']),
      ...activeUsers.filter(u=>u.name).map(u=>[u.name,u.num||''])
    ]);
    const sessions=(allSessSnap?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const allAtt=(allAttSnap?.docs||[]).map(x=>({id:x.id,...x.data()}));
    const list=P.role==='coach'?allAtt.filter(a=>a.date===d).map(a=>({
      ...a,num:num[a.name]||'',t:a.ts?.toDate?.()
    })).sort((a,b)=>(a.t||0)-(b.t||0)):null;
    return {d,session,mine,list,activeUsers,num,sessions,allAtt};
  },
  html({d,session,mine,list,activeUsers,num,sessions,allAtt}){
    const isCo=P?.role==='coach';
    const preCode=URL_CI&&URL_CI.date===d?URL_CI.code:'';
    const nowM=timeToMin(nowHm());
    const startM=session?timeToMin(session.startTime):null;
    const endM=session?timeToMin(session.endTime):null;
    const isEnded=session&&endM!==null&&nowM>endM;
    const isLateNow=session&&startM!==null&&nowM>startM&&!isEnded;

    let playerCard=`<section class="card" style="flex:1 1 340px;max-width:520px" aria-label="簽到">
      <p class="d">${md(d)}（${wd(d)}）｜現在時間 ${nowHm()}</p>
      <h2 style="font-size:22px">${esc(P.name)}${P.num?` <span class="d" style="font-weight:400">#${esc(P.num)}</span>`:''}</h2>`;

    if(!session){
      playerCard+=`<p class="ok" style="background:var(--bg);color:var(--dim);border:1px solid var(--line)">今日未設定練球，不需簽到。</p>
        <div class="bar"><button class="btn pri" data-a="tab" data-v="stats">直接去看數據</button><button class="btn sm" data-a="tab" data-v="prep">去備忘／測驗</button></div>`;
    }else if(mine){
      const stTxt=mine.status==='leave'?`已請假（理由：${esc(mine.reason||'未填')}）`
        :mine.status==='late'?`已簽到・遲到（${mine.lateMin?`遲到 ${mine.lateMin} 分鐘`:'超過集合時間'}）`
        :`已準時簽到`;
      const cls=mine.status==='leave'?'ok':mine.status==='late'?'tag w':'ok';
      playerCard+=`<p class="${cls}">${stTxt}${mine.ts?.toDate?' '+hm(mine.ts.toDate()):''}</p>
        <p class="d s">今日練球時間：${esc(session.startTime||'未設')} ～ ${esc(session.endTime||'未設')}</p>`;
    }else{
      playerCard+=`<p class="s"><strong>今日練球：</strong>集合 <strong>${esc(session.startTime||'—')}</strong> ｜ 結束 <strong>${esc(session.endTime||'—')}</strong></p>`;
      if(isEnded){
        playerCard+=`<p class="tag w">已超過練習結束時間，無法再簽到（若未請假將記為無故缺席）</p>`;
      }else{
        playerCard+=isLateNow?`<p class="tag w">已超過集合時間，現在簽到將標記為「遲到」</p>`:'';
        if(session.requireCode){
          playerCard+=`<label style="display:flex;flex-direction:column;gap:4px">現場簽到碼（或掃教練的 QR Code 自動帶入）<input id="ci_code" placeholder="輸入 5 碼簽到碼" value="${esc(preCode)}" style="text-transform:uppercase;letter-spacing:2px;font-weight:700"></label>`;
        }
        playerCard+=`<button class="btn pri big" data-a="ci">${isLateNow?'補簽到（遲到）':'現場簽到'}</button>`;
      }
      playerCard+=`<hr style="border:0;border-top:1px solid var(--line);width:100%">
        <h3 style="margin:0">無法到場？點此請假</h3>
        <div class="bar"><input id="lv_reason" placeholder="請假理由（如：上課、身體不適、返家）" style="flex:1;min-width:180px"><button class="btn sm" data-a="ci_leave">送出請假</button></div>`;
    }
    playerCard+=`</section>`;

    let coachToday='',coachSetup='',coachSummary='';
    if(isCo){
      const qrUrl=session?.code?`${location.origin}${location.pathname}?ci_date=${encodeURIComponent(d)}&ci_code=${encodeURIComponent(session.code)}`:'';
      const qrImg=qrUrl?`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrUrl)}`:'';
      coachSetup=`<section class="card" style="flex:1 1 360px" aria-label="教練設定練球日與簽到碼">
        <h2>設定練球日與現場驗證</h2>
        <div class="bar">
          <label class="s">日期<input id="ps_date" type="date" value="${d}"></label>
          <label class="s">集合時間<input id="ps_start" type="time" value="${esc(session?.startTime||'06:00')}"></label>
          <label class="s">結束時間<input id="ps_end" type="time" value="${esc(session?.endTime||'08:30')}"></label>
        </div>
        <label class="s" style="cursor:pointer"><input type="checkbox" id="ps_req"${session?.requireCode!==false?' checked':''}> 需輸入現場簽到碼／掃 QR Code 才可簽到</label>
        <div class="bar">
          <button class="btn pri sm" data-a="ps_save">儲存／開啟該日點名</button>
          <button class="btn acc sm" data-a="ps_gen">產生新簽到碼 & QR Code</button>
          ${session?`<button class="btn sm" data-a="ps_del" data-id="${d}">取消今日練球</button>`:''}
        </div>
        ${session?.code?`<div class="bar" style="align-items:center;margin-top:8px;padding:10px;border:1px solid var(--line);border-radius:10px">
          <img src="${qrImg}" alt="今日簽到 QR Code" width="120" height="120" style="border-radius:8px;background:#fff;padding:4px">
          <div><p class="d s">現場簽到碼：</p><p style="font-size:28px;font-weight:800;letter-spacing:3px;color:var(--pri)">${esc(session.code)}</p><p class="d s">隊員掃左側 QR Code 會自動帶入此亂碼</p></div>
        </div>`:''}
      </section>`;

      const todayList=(list||[]).map(r=>{
        const badge=r.status==='leave'?`<span class="tag">請假：${esc(r.reason||'')}</span>`
          :r.status==='late'?`<span class="tag w">遲到 ${r.lateMin||''}分</span>`
          :`<span class="tag">準時</span>`;
        return `<li><span class="d">${r.num?'#'+esc(r.num):''}</span><span>${esc(r.name)}</span>${badge}<span class="d num">${r.t?hm(r.t):''}</span></li>`;
      }).join('');
      coachToday=`<section class="card" style="flex:2 1 320px" aria-label="今日點名狀況"><div class="row"><h2>今日點名明細</h2><span class="d">${(list||[]).length} 筆紀錄</span></div>`+
        ((list||[]).length?`<ul class="list">${todayList}</ul>`:'<p class="empty">今日還沒有人簽到或請假。</p>')+'</section>';

      const inRangeSess=sessions.filter(s=>s.date>=ATT_FROM&&s.date<=ATT_TO);
      const sumRows=activeUsers.map(u=>{
        let onTime=0,late=0,leave=0,absent=0;
        const leaveDetails=[];
        inRangeSess.forEach(s=>{
          const rec=allAtt.find(a=>a.date===s.date&&a.uid===u.id);
          if(rec){
            if(rec.status==='leave'){leave++;leaveDetails.push(`${md(s.date)}(${rec.reason||'請假'})`)}
            else if(rec.status==='late')late++;
            else onTime++;
          }else{
            const ended=s.date<d||(s.date===d&&timeToMin(s.endTime)!==null&&nowM>timeToMin(s.endTime));
            if(ended)absent++;
          }
        });
        return `<tr><td class="l d">${u.num?'#'+esc(u.num):''}</td><td class="l">${esc(u.name)}</td><td>${onTime}</td><td style="${late?'color:var(--warn-fg);font-weight:700':''}">${late}</td><td>${leave}${leaveDetails.length?`<div class="d s">${esc(leaveDetails.join('、'))}</div>`:''}</td><td style="${absent?'color:var(--acc);font-weight:700':''}">${absent}</td></tr>`;
      }).join('');

      coachSummary=`<section class="card" aria-label="出缺席統整表">
        <div class="row"><h2>出缺席統整表（區間內共 ${inRangeSess.length} 次練球）</h2><div class="bar"><label class="s">起<input id="att_from" type="date" value="${ATT_FROM}"></label><label class="s">迄<input id="att_to" type="date" value="${ATT_TO}"></label></div></div>
        <p class="d s">「有請假」與「無故缺席」已分開統計；超過集合時間簽到自動標記「遲到」，練球結束後仍未簽到且未請假自動計入「無故缺席」。</p>
        ${inRangeSess.length?`<div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">球員</th><th>準時</th><th>遲到</th><th>有請假（含理由）</th><th>無故缺席</th></tr></thead><tbody>${sumRows}</tbody></table></div>`:'<p class="empty">這個日期區間還沒有設定過練球日。</p>'}
      </section>`;
    }

    return `<div style="display:flex;flex-direction:column;gap:20px"><div class="cols">${playerCard}${coachSetup}</div>${coachToday}${coachSummary}</div>`;
  }},

roster:{
  async load(){
    const [s,rp]=await Promise.all([safeGet('users'),safeGet('roster_players')]);
    const users=(s?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((x,y)=>(x.status=='pending'?0:1)-(y.status=='pending'?0:1)||zh(x.name,y.name));
    const players=(rp?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((x,y)=>zh(x.name,y.name));
    return {users,players}},
  html({users,players}){
    const isCo=P?.role==='coach';
    const b=(act,id,t)=>`<button class="btn sm" data-a="${act}" data-id="${id}">${t}</button>`;
    const rows=users.map(u=>{
      if(EDIT===u.id)return `<tr><td colspan="6" class="ed"><div class="bar" style="margin-bottom:8px"><strong>${esc(u.name)}</strong><label>背號 <input id="en" inputmode="numeric" maxlength="3" value="${esc(u.num)}" style="width:90px"></label><label>單場用球警戒 <input id="epcap" type="number" min="15" max="200" value="${u.pitchCap||DEFAULT_PITCH_CAP}" style="width:84px"> 球</label></div><p class="s d" style="margin-bottom:6px">能守的位置（排陣容時會優先列出）</p><div class="chips">${POS.map(([k,n])=>`<label><input type="checkbox" name="ep" value="${k}"${(u.pos||[]).includes(k)?' checked':''}>${n} ${k}</label>`).join('')}</div><div class="bar" style="margin-top:10px"><button class="btn pri sm" data-a="esv" data-id="${u.id}">儲存</button><button class="btn sm" data-a="ecl">取消</button></div></td></tr>`;
      const me=u.id===U.uid;
      return `<tr><td class="l d">${u.num?'#'+esc(u.num):''}</td><td class="l">${esc(u.name)}${me?' <span class="d s">（你）</span>':''}</td><td class="l">${(u.pos||[]).join('、')||'<span class="d">未設定</span>'}</td><td class="l">${u.role==='coach'?'教練':'球員'}${u.wantCoach&&u.role!=='coach'?'<span class="d">（申請教練）</span>':''}</td><td class="l">${u.status==='pending'?'<span class="tag w">待核准</span>':'<span class="tag">已加入</span>'}</td><td class="l"><div class="bar">`+
        (!isCo?'<span class="d s">僅教練可管理</span>':
          b('ed',u.id,'背號／位置／警戒')+
          (u.status==='pending'?b('ap',u.id,'核准'):'')+
          (u.role==='coach'?b('dm',u.id,'降為球員'):b('pr',u.id,'升為教練'))+
          (me?'':b('rm',u.id,'移除')))+'</div></td></tr>'}).join('');

    const pRows=players.map(pl=>`<tr><td class="l d">${pl.num?'#'+esc(pl.num):''}</td><td class="l">${esc(pl.name)}</td><td class="l">${(pl.pos||[]).join('、')||'<span class="d">未設定</span>'}</td><td class="l s">${pl.pitchCap||DEFAULT_PITCH_CAP} 球</td><td class="l">${isCo?`<button class="btn sm" data-a="pdel" data-id="${pl.id}">減少球員</button>`:'<span class="d s">僅教練可編輯</span>'}</td></tr>`).join('');

    const addPlayerCard=isCo?`<section class="card" aria-label="新增與減少球員"><h2>新增／減少目前球員</h2><p class="d s">只有教練可以在此新增或減少球隊球員名單，排陣容、投手用球警戒與下載 CSV 範本也會自動帶入。</p><div class="bar"><input id="rpn" placeholder="球員姓名" style="width:150px"><input id="rpnum" inputmode="numeric" maxlength="3" placeholder="背號" style="width:90px"><label class="s">單場用球警戒 <input id="rppcap" type="number" min="15" max="200" value="${DEFAULT_PITCH_CAP}" style="width:76px"> 球</label></div><div class="chips">${POS.map(([k,n])=>`<label><input type="checkbox" name="rpp" value="${k}">${n} ${k}</label>`).join('')}</div><div class="bar"><button class="btn acc" data-a="rpadd">新增球員</button></div>`+
      (players.length?`<div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">姓名</th><th class="l">守備位置</th><th class="l">單場警戒</th><th class="l">操作</th></tr></thead><tbody>${pRows}</tbody></table></div>`:'<p class="empty">目前沒有額外登錄的球員名單，可在上方新增。</p>')+'</section>':'';

    return `<div style="display:flex;flex-direction:column;gap:20px"><section class="card"><div class="row"><h2>帳號與身分管理</h2><span class="d s">${isCo?'教練可調整自己與他人身分、背號、守備位置與單場用球警戒':'待核准的帳號排在最前面'}</span></div><div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">姓名</th><th class="l">守備位置</th><th class="l">身分</th><th class="l">狀態</th><th class="l"></th></tr></thead><tbody>${rows}</tbody></table></div></section>${addPlayerCard}</div>`}},

live:{
  async load(){
    const [us,rp]=await Promise.all([safeGet('users'),safeGet('roster_players')]);
    const capMap={};
    (rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).forEach(p=>{capMap[p.name]=+p.pitchCap||DEFAULT_PITCH_CAP});
    (us?.docs||[]).map(x=>x.data()).filter(u=>u.name).forEach(u=>{if(u.pitchCap)capMap[u.name]=+u.pitchCap});
    const names=[...new Set([
      ...(us?.docs||[]).map(x=>x.data()).filter(u=>u.status==='active'&&u.name).map(u=>u.name),
      ...(rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).map(p=>p.name)
    ])].sort(zh);
    if(!LIVE)LIVE=loadLiveDraft()||newLiveState(names);
    if(!Array.isArray(LIVE.starters))LIVE.starters=[];
    if(!LIVE.pitchCaps||typeof LIVE.pitchCaps!=='object')LIVE.pitchCaps={};
    if(!LIVE.posMap||typeof LIVE.posMap!=='object')LIVE.posMap={};
    names.forEach(n=>{if(!LIVE.pitchCaps[n])LIVE.pitchCaps[n]=capMap[n]||DEFAULT_PITCH_CAP});
    LIVE.innings.forEach(x=>{
      if(!Array.isArray(x.subs))x.subs=[];
      if(!Array.isArray(x.batLogs))x.batLogs=[];
      if(!Array.isArray(x.oppLogs))x.oppLogs=[];
      if(!Array.isArray(x.fldLogs))x.fldLogs=[];
      if(!Array.isArray(x.pitLogs))x.pitLogs=[];
      if(typeof x.oppRuns!=='number')x.oppRuns=0;
    });
    const avail=activePlayersInLive(LIVE,names);
    if(!avail.includes(LIVE.curBat.player))LIVE.curBat.player=avail[0]||'';
    if(!avail.includes(LIVE.curFld.player))LIVE.curFld.player=avail[0]||'';
    const curObj=LIVE.innings.find(x=>x.inn===LIVE.curInn)||LIVE.innings[0];
    if(curObj&&!avail.includes(curObj.pit.pitcher))curObj.pit.pitcher=avail[0]||'';
    return {names,avail,capMap};
  },
  html({names,avail}){
    const L=LIVE;
    const cur=L.innings.find(x=>x.inn===L.curInn)||L.innings[0];
    const pSel=(id,val,pool=avail)=>`<select id="${id}">${pool.map(n=>`<option value="${esc(n)}"${n===val?' selected':''}>${esc(n)}</option>`).join('')}${val&&!pool.includes(val)?`<option value="${esc(val)}" selected>${esc(val)}</option>`:''}</select>`;
    const innTabs=L.innings.map(x=>`<button class="btn pill${x.inn===L.curInn?' on':''}" data-a="lv_inn" data-v="${x.inn}">第 ${x.inn} 局</button>`).join('');

    const starterList=L.starters.length?`<div class="sc"><table><thead><tr><th class="l">棒次</th><th class="l">先發球員</th><th class="l">守備位置</th><th class="l"></th></tr></thead><tbody>${L.starters.map((s,i)=>`<tr><td class="l">${s.order?s.order+' 棒':'—'}</td><td class="l"><strong>${esc(s.player)}</strong></td><td class="l">${esc(s.pos||'—')}</td><td class="l"><button class="btn sm" data-a="lv_sdel" data-v="${i}">移除</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">尚未設定先發名單，可按「從排陣容載入」或在下方逐一加入先發球員。</p>';

    const curSubs=cur.subs.length?`<ul class="list">${cur.subs.map((sb,i)=>`<li><span class="d">第 ${cur.inn} 局</span><span><strong>${esc(sb.inPlayer)}</strong> 換下 <strong>${esc(sb.outPlayer)}</strong>${sb.pos?`（${esc(sb.pos)}）`:''}</span><button class="btn sm" data-a="lv_subdel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">第 '+cur.inn+' 局尚無換人紀錄。</p>';
    const allSubs=L.innings.flatMap(x=>(x.subs||[]).map(sb=>`第 ${x.inn} 局：${sb.inPlayer} 換下 ${sb.outPlayer}${sb.pos?'（'+sb.pos+'）':''}`));

    const pitTotal=cur.pit.strikes+cur.pit.balls+cur.pit.fouls;
    const batPitchesTxt=L.curBat.pitches.map(p=>({S:'好球',B:'壞球',F:'界外'}[p]||p)).join(' → ')||'尚未記錄球數';

    const curPitLogsList=(cur.pitLogs||[]).length?`<div class="bar"><span class="d s">本局已退場投手結算：</span>${cur.pitLogs.map((pl,i)=>`<span class="tag">${esc(pl.pitcher)} ${outs2ip(pl.outs)}局/${pl.strikes+pl.balls+pl.fouls}球 <button class="lk" data-a="lv_pldel" data-v="${i}">✕</button></span>`).join('')}</div>`:'';

    const batList=cur.batLogs.length?`<ul class="list">${cur.batLogs.map((b,i)=>`<li><span class="d num">#${i+1}</span><span><strong>${esc(b.player)}</strong>：${esc(b.label)}${b.rbi?`（${b.rbi} 打點）`:''} <span class="d s">［${b.pitches.length} 球：${b.pitches.join('')||'無'}］</span></span><button class="btn sm" data-a="lv_bdel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">這一局還沒有我方打席紀錄。</p>';

    const oppLogList=cur.oppLogs.length?`<ul class="list">${cur.oppLogs.map((o,i)=>`<li><span class="d num">#${i+1}</span><span>對手：<strong>${esc(o.label)}</strong>${o.note?`（${esc(o.note)}）`:''}</span><button class="btn sm" data-a="lv_odel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">這一局還沒有對手打席紀錄。</p>';

    const fldList=cur.fldLogs.length?`<ul class="list">${cur.fldLogs.map((f,i)=>`<li><span class="d">${esc(f.pos||'守備')}</span><span><strong>${esc(f.player)}</strong>：${esc(f.label)}</span><button class="btn sm" data-a="lv_fdel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">這一局還沒有守備紀錄。</p>';

    const bSum={},pSum={},fSum={};
    let ourRuns=0,oppRuns=0,oppHits=0,oppOutsTotal=0;
    L.innings.forEach(x=>{
      oppRuns+=+x.oppRuns||0;
      (x.oppLogs||[]).forEach(o=>{oppHits+=o.H||0;oppOutsTotal+=o.outs||0});
      x.batLogs.forEach(b=>{
        ourRuns+=+b.rbi||0;
        const o=bSum[b.player]??={AB:0,H:0,D2:0,D3:0,HR:0,RBI:0,BB:0,SO:0,SF:0};
        ['AB','H','D2','D3','HR','RBI','BB','SO','SF'].forEach(k=>o[k]+=b[k]||0);
      });
      const allSegs=[...(x.pitLogs||[]),x.pit];
      allSegs.forEach(pt=>{
        const tot=(+pt.strikes||0)+(+pt.balls||0)+(+pt.fouls||0);
        if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.uer>0||pt.bb>0||pt.so>0||pt.res)){
          const o=pSum[pt.pitcher]??={outs:0,pitches:0,strikes:0,balls:0,er:0,uer:0,bb:0,so:0,res:''};
          o.outs+=+pt.outs||0;o.pitches+=tot;o.strikes+=+pt.strikes||0;o.balls+=+pt.balls||0;
          o.er+=+pt.er||0;o.uer+=+pt.uer||0;o.bb+=+pt.bb||0;o.so+=+pt.so||0;
          if(pt.res)o.res=pt.res;
        }
      });
      x.fldLogs.forEach(f=>{
        const o=fSum[f.player]??={PO:0,A:0,E:0,posSet:new Set()};
        o.PO+=f.PO||0;o.A+=f.A||0;o.E+=f.E||0;
        if(f.pos)o.posSet.add(f.pos);
      });
    });

    const curPName=cur.pit.pitcher||'';
    const curPcap=L.pitchCaps[curPName]||DEFAULT_PITCH_CAP;
    const curPitcherTotal=pSum[curPName]?.pitches??pitTotal;
    const pitchWarnBadge=curPitcherTotal>=curPcap
      ?`<span class="tag w">已達 ${esc(curPName)} 單場警戒（${curPitcherTotal} / ${curPcap} 球）</span>`
      :curPitcherTotal>=Math.round(curPcap*0.8)
        ?`<span class="tag w">接近 ${esc(curPName)} 警戒（${curPitcherTotal} / ${curPcap} 球）</span>`
        :`<span class="d s">${esc(curPName)} 本場 ${curPitcherTotal} / ${curPcap} 球</span>`;

    const sumPreview=`<section class="card" aria-label="本場累計預覽"><div class="row"><h2>本場累計預覽（共 ${L.innings.length} 局｜我方 ${ourRuns} 分 ： 對手 ${oppRuns} 分）</h2><div class="bar"><span class="d s">對手累計 ${oppHits} 安打、${oppOutsTotal} 出局</span><button class="btn sm" data-a="lv_copy_report">複製賽後戰報</button></div></div>`+
      (allSubs.length?`<p class="d s"><strong>換人時序：</strong>${esc(allSubs.join(' ／ '))}</p>`:'')+
      `<div class="cols"><div style="flex:1 1 260px"><h3>打擊累計（${Object.keys(bSum).length} 人）</h3>${Object.keys(bSum).length?`<div class="sc"><table><thead><tr><th class="l">球員</th><th>打數</th><th>安打</th><th>全壘打</th><th>打點</th><th>四死</th><th>三振</th></tr></thead><tbody>${Object.entries(bSum).map(([k,v])=>`<tr><td class="l">${esc(k)}</td><td>${v.AB}</td><td>${v.H}</td><td>${v.HR}</td><td>${v.RBI}</td><td>${v.BB}</td><td>${v.SO}</td></tr>`).join('')}</tbody></table></div>`:'<p class="d s">尚無打擊紀錄</p>'}</div>`+
      `<div style="flex:1 1 260px"><h3>投手累計（${Object.keys(pSum).length} 人）</h3>${Object.keys(pSum).length?`<div class="sc"><table><thead><tr><th class="l">投手</th><th>局數</th><th>總用球</th><th>好/壞</th><th>責失</th><th>三振</th></tr></thead><tbody>${Object.entries(pSum).map(([k,v])=>{const cap=L.pitchCaps[k]||DEFAULT_PITCH_CAP;return`<tr><td class="l">${esc(k)}</td><td>${outs2ip(v.outs)}</td><td style="font-weight:700">${v.pitches}/${cap}${v.pitches>=cap?' ⚠️':''}</td><td>${v.strikes}/${v.balls}</td><td>${v.er}</td><td>${v.so}</td></tr>`}).join('')}</tbody></table></div>`:'<p class="d s">尚無投手紀錄</p>'}</div>`+
      `<div style="flex:1 1 240px"><h3>守備累計（${Object.keys(fSum).length} 人）</h3>${Object.keys(fSum).length?`<div class="sc"><table><thead><tr><th class="l">球員</th><th>刺殺</th><th>助殺</th><th>失誤</th><th>守備率</th></tr></thead><tbody>${Object.entries(fSum).map(([k,v])=>{const tc=v.PO+v.A+v.E;return`<tr><td class="l">${esc(k)}</td><td>${v.PO}</td><td>${v.A}</td><td>${v.E}</td><td>${tc?f3((v.PO+v.A)/tc):'—'}</td></tr>`}).join('')}</tbody></table></div>`:'<p class="d s">尚無守備紀錄</p>'}</div></div></section>`;

    return `<div style="display:flex;flex-direction:column;gap:20px">
<section class="card" aria-label="比賽局數與匯入控制">
  <div class="row">
    <div class="bar"><label>日期 <input type="date" id="lv_date" value="${esc(L.date)}"></label><label>對手 <input id="lv_opp" value="${esc(L.opp)}" placeholder="對手名稱"></label></div>
    <div class="bar"><button class="btn" data-a="lv_reset">清空重新開始</button><button class="btn acc" data-a="lv_export">結束比賽並匯入數據</button></div>
  </div>
  <div class="bar">${innTabs}<button class="btn sm" data-a="lv_add_inn">＋ 新增下一局（第 ${L.innings.length+1} 局）</button>${L.innings.length>1?`<button class="btn sm" data-a="lv_del_inn">刪除最後一局</button>`:''}</div>
  <p class="d s">比賽打到第幾局就按「＋ 新增下一局」加到第幾局；時間到結束時直接按「結束比賽並匯入數據」。</p>
</section>

<section class="card" aria-label="今日先發名單">
  <div class="row"><h2>今日先發名單</h2><button class="btn sm" data-a="lv_load_lineup">從排陣容載入當天名單</button></div>
  <div class="bar">
    <label class="s">棒次<select id="lv_s_ord" class="mini"><option value="">先發/守備</option>${[1,2,3,4,5,6,7,8,9].map(n=>`<option value="${n}">${n} 棒</option>`).join('')}</select></label>
    <label class="s">球員${pSel('lv_s_player',names[0]||'',names)}</label>
    <label class="s">位置<select id="lv_s_pos" class="mini"><option value="">位置</option>${POS.map(([k,n])=>`<option value="${k}">${k} ${n}</option>`).join('')}</select></label>
    <button class="btn pri sm" data-a="lv_sadd">加入先發</button>
  </div>
  ${starterList}
</section>

<div class="cols">
  <section class="card" style="flex:1 1 380px" aria-label="進攻半局打者紀錄">
    <h2>第 ${cur.inn} 局・我方進攻（逐球 → 打席結果）</h2>
    <div class="bar"><label>打者 ${pSel('lv_b_player',L.curBat.player,avail)}</label><label>本打席打點 <input id="lv_b_rbi" type="number" min="0" value="${L.curBat.rbi}" style="width:72px"></label></div>
    <div class="bar">
      <button class="btn sm" data-a="lv_bp" data-v="S">好球 (S)</button>
      <button class="btn sm" data-a="lv_bp" data-v="B">壞球 (B)</button>
      <button class="btn sm" data-a="lv_bp" data-v="F">界外球 (F)</button>
      <button class="btn sm" data-a="lv_bp_undo">退一球</button>
    </div>
    <p class="d s">目前球數（共 ${L.curBat.pitches.length} 球）：<strong>${esc(batPitchesTxt)}</strong></p>
    <h3>點選我方打席結果</h3>
    <div class="bar">
      <button class="btn pri sm" data-a="lv_bres" data-v="1B">一壘安打</button>
      <button class="btn pri sm" data-a="lv_bres" data-v="2B">二壘安打</button>
      <button class="btn pri sm" data-a="lv_bres" data-v="3B">三壘安打</button>
      <button class="btn acc sm" data-a="lv_bres" data-v="HR">全壘打</button>
      <button class="btn sm" data-a="lv_bres" data-v="BB">四壞／觸身</button>
      <button class="btn sm" data-a="lv_bres" data-v="SO">三振</button>
      <button class="btn sm" data-a="lv_bres" data-v="FO">飛球接殺</button>
      <button class="btn sm" data-a="lv_bres" data-v="GO">滾地出局</button>
      <button class="btn sm" data-a="lv_bres" data-v="SF">高飛犧牲打</button>
    </div>
    <h3>第 ${cur.inn} 局我方已完成打席</h3>
    ${batList}
  </section>

  <section class="card" style="flex:1 1 380px" aria-label="防守半局投手與對手攻守紀錄">
    <h2>第 ${cur.inn} 局・我方防守（投手用球 ＋ 對手半局攻守）</h2>
    <div class="bar"><label>目前投手 ${pSel('lv_p_player',cur.pit.pitcher,avail)}</label><label class="s">單場警戒<input id="lv_pcap_player" type="number" min="15" max="200" value="${curPcap}" style="width:66px">球</label><select id="lv_p_res" aria-label="勝敗"><option value=""${!cur.pit.res?' selected':''}>無關勝敗</option><option value="W"${cur.pit.res==='W'?' selected':''}>勝投 (W)</option><option value="L"${cur.pit.res==='L'?' selected':''}>敗投 (L)</option></select>${pitchWarnBadge}</div>
    ${curPitLogsList}
    <div class="bar">
      <button class="btn pri sm" data-a="lv_pp" data-v="S">好球 +1（${cur.pit.strikes}）</button>
      <button class="btn sm" data-a="lv_pp" data-v="B">壞球 +1（${cur.pit.balls}）</button>
      <button class="btn sm" data-a="lv_pp" data-v="F">界外 +1（${cur.pit.fouls}）</button>
      <button class="btn sm" data-a="lv_pp_sub">減一球</button>
    </div>
    <p class="d s">此任用球數：<strong>${pitTotal} 球</strong>（好球 ${cur.pit.strikes} / 壞球 ${cur.pit.balls} / 界外 ${cur.pit.fouls}）</p>
    <div class="bar">
      <label class="s">抓出局數<select id="lv_p_outs" class="mini"><option value="0"${cur.pit.outs==0?' selected':''}>0 出局 (0.0)</option><option value="1"${cur.pit.outs==1?' selected':''}>1 出局 (0.1)</option><option value="2"${cur.pit.outs==2?' selected':''}>2 出局 (0.2)</option><option value="3"${cur.pit.outs==3?' selected':''}>3 出局 (1.0)</option></select></label>
      <label class="s">對手本局得分<input id="lv_opp_runs" type="number" min="0" value="${cur.oppRuns}" style="width:60px"></label>
      <label class="s">責失<input id="lv_p_er" type="number" min="0" value="${cur.pit.er}" style="width:60px"></label>
      <label class="s">非責失<input id="lv_p_uer" type="number" min="0" value="${cur.pit.uer}" style="width:60px"></label>
      <label class="s">四壞<input id="lv_p_bb" type="number" min="0" value="${cur.pit.bb}" style="width:60px"></label>
      <label class="s">三振<input id="lv_p_so" type="number" min="0" value="${cur.pit.so}" style="width:60px"></label>
    </div>

    <h3>對手半局結果（免填名字，直接點安打或出局方式）</h3>
    <div class="bar">
      <button class="btn pri sm" data-a="lv_ores" data-v="1B">對手一安</button>
      <button class="btn pri sm" data-a="lv_ores" data-v="2B">對手二安</button>
      <button class="btn pri sm" data-a="lv_ores" data-v="3B">對手三安</button>
      <button class="btn acc sm" data-a="lv_ores" data-v="HR">對手全壘打</button>
      <button class="btn sm" data-a="lv_ores" data-v="BB">四壞／觸身</button>
      <button class="btn sm" data-a="lv_ores" data-v="E">我方失誤上壘</button>
      <button class="btn sm" data-a="lv_ores" data-v="SO">三振出局</button>
      <button class="btn sm" data-a="lv_ores" data-v="GO">滾地出局</button>
      <button class="btn sm" data-a="lv_ores" data-v="FO">飛球接殺</button>
      <button class="btn sm" data-a="lv_ores" data-v="DP">雙殺打 (2出局)</button>
    </div>
    ${oppLogList}

    <h3>第 ${cur.inn} 局換人紀錄（選 P 會自動結算前任投手並開新用球計數）</h3>
    <div class="bar">
      <label class="s">換上${pSel('lv_sub_in',names[0]||'',names)}</label>
      <label class="s">換下${pSel('lv_sub_out',cur.pit.pitcher||avail[0]||names[0]||'',[...new Set([...avail,...names])])}</label>
      <label class="s">位置<select id="lv_sub_pos" class="mini"><option value="">位置</option>${POS.map(([k,n])=>`<option value="${k}">${k} ${n}</option>`).join('')}</select></label>
      <button class="btn sm" data-a="lv_subadd">登記第 ${cur.inn} 局換人</button>
    </div>
    ${curSubs}

    <h3>我方守備機會與失誤登記</h3>
    <div class="bar">
      <label>守備球員 ${pSel('lv_f_player',L.curFld.player,avail)}</label>
      <select id="lv_f_pos" aria-label="守備位置"><option value="">位置</option>${POS.map(([k,n])=>`<option value="${k}"${L.curFld.pos===k?' selected':''}>${k} ${n}</option>`).join('')}</select>
    </div>
    <div class="bar">
      <button class="btn pri sm" data-a="lv_fres" data-v="PO">刺殺 (PO)</button>
      <button class="btn pri sm" data-a="lv_fres" data-v="A">助殺 (A)</button>
      <button class="btn acc sm" data-a="lv_fres" data-v="E">守備失誤 (E)</button>
    </div>
    ${fldList}
  </section>
</div>
${sumPreview}
</div>`;
  }
},

stats:{
  async load(){
    const [g,us,ps,rp,fs,gs]=await Promise.all([
      loadGames(),
      safeGet('users'),
      safeGet('pitching_stats'),
      safeGet('roster_players'),
      safeGet('fielding_stats'),
      safeGet('game_summaries')
    ]);
    const capMap={};
    (rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).forEach(p=>{capMap[p.name]=+p.pitchCap||DEFAULT_PITCH_CAP});
    (us?.docs||[]).map(x=>x.data()).filter(u=>u.name).forEach(u=>{if(u.pitchCap)capMap[u.name]=+u.pitchCap});
    const pitch=(ps?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const field=(fs?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const gameSummaries=(gs?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const num=Object.fromEntries([
      ...(rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).map(p=>[p.name,p.num||'']),
      ...(us?.docs||[]).map(x=>x.data()).filter(u=>u.name).map(u=>[u.name,u.num||''])
    ]);
    return {g,pitch,field,gameSummaries,num,capMap}},
  html({g,pitch,field,gameSummaries,num,capMap}){
    const isCo=P?.role==='coach';
    let rows=g;
    if(SF==='last5'){const ks=new Set([...new Set(g.map(gkey))].sort().reverse().slice(0,5));rows=g.filter(r=>ks.has(gkey(r)))}
    if(ONLY_THIS_GAME&&GAME_VIEW){rows=rows.filter(r=>r.gameId===GAME_VIEW)}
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
      if(ONLY_THIS_GAME&&GAME_VIEW&&r.gameId!==GAME_VIEW)return false;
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
    const plb=`<section id="sec_pitch" class="lb" aria-label="投手排行榜"><div class="card"><h2>勝投王</h2>${pTopDesc('w',p=>p.w>0)}</div><div class="card"><h2>三振王</h2>${pTopDesc('so',p=>p.so>0)}</div><div class="card"><h2>自責分率排行</h2>${pTopEra()}</div></section>`;
    const pSumRows=pSum.map(p=>`<tr><td class="l d">${num[p.player]?'#'+esc(num[p.player]):''}</td><td class="l"><button class="lk" data-a="ptpick" data-v="${esc(p.player)}">${esc(p.player)}</button></td><td>${p.g}</td><td>${p.w}-${p.l}</td><td>${outs2ip(p.outs)}</td><td style="font-weight:700">${p.pitches7d}</td><td><span class="tag${p.st.warn?' w':''}">${p.st.pct}%・${esc(p.st.status)}</span></td><td>${p.er}</td><td>${p.uer}</td><td>${p.bb}</td><td>${p.so}</td><td style="font-weight:700;color:var(--pri)">${calcEra(p.er,p.outs)}</td><td>${calcBb9(p.bb,p.outs)}</td><td>${calcK9(p.so,p.outs)}</td></tr>`).join('');
    const ptb=pFiltered.map(r=>{
      const o=r.outs??ip2outs(r.ip);
      if(isCo&&EP_ID===r.id){
        return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l"><input id="ep_n" class="mini" value="${esc(r.player||'')}" style="width:96px"></td><td><input id="ep_d" type="date" class="mini" value="${esc(r.date||'')}"></td><td><select id="ep_res" class="mini"><option value=""${!r.res?' selected':''}>—</option><option value="W"${r.res==='W'?' selected':''}>勝</option><option value="L"${r.res==='L'?' selected':''}>敗</option></select></td><td><input id="ep_ip" type="number" step="0.1" min="0" class="mini" value="${outs2ip(o)}" style="width:70px"></td><td><input id="ep_pit" type="number" min="0" class="mini" value="${r.pitches??0}" style="width:72px"></td><td><input id="ep_er" type="number" min="0" class="mini" value="${r.er??0}" style="width:58px"></td><td><input id="ep_uer" type="number" min="0" class="mini" value="${r.uer??0}" style="width:58px"></td><td><input id="ep_bb" type="number" min="0" class="mini" value="${r.bb??0}" style="width:58px"></td><td><input id="ep_so" type="number" min="0" class="mini" value="${r.so??0}" style="width:58px"></td><td class="d s">儲存後算</td><td class="d s">—</td><td class="d s">—</td><td class="l"><div class="bar"><button class="btn pri sm" data-a="psave" data-id="${esc(r.id)}">儲存</button><button class="btn sm" data-a="pcancel">取消</button></div></td></tr>`;
      }
      const resTxt=r.res==='W'?'勝':r.res==='L'?'敗':'—';
      const pCap=capMap[r.player]||DEFAULT_PITCH_CAP;
      const overWarn=(+r.pitches||0)>=pCap?` ⚠️(警戒${pCap})`:'';
      return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l">${esc(r.player)}</td><td>${esc(r.date||'')}</td><td>${resTxt}</td><td>${outs2ip(o)}</td><td>${r.pitches??0}${overWarn}</td><td>${r.er??0}</td><td>${r.uer??0}</td><td>${r.bb??0}</td><td>${r.so??0}</td><td style="font-weight:700;color:var(--pri)">${calcEra(+r.er||0,o)}</td><td>${calcBb9(+r.bb||0,o)}</td><td>${calcK9(+r.so||0,o)}</td><td class="l">${isCo?`<div class="bar"><button class="btn sm" data-a="pedit" data-id="${esc(r.id)}">修改</button><button class="btn sm" data-a="pdelrec" data-id="${esc(r.id)}">刪除</button></div>`:''}</td></tr>`;
    }).join('');
    const psec=`${plb}${pChartSec}<section class="card" aria-label="投手數據"><div class="row"><h2>投手數據</h2><div class="bar"><label class="s">起始日期<input id="pfrom" type="date" value="${esc(PF)}"></label><label class="s">結束日期<input id="pto" type="date" value="${esc(PT)}"></label><button class="btn sm" data-a="pclr">清除區間</button></div></div>`+
      `<div class="bar"><input id="pn" placeholder="球員姓名" style="width:115px"><input id="pd" type="date" value="${today()}"><select id="pres" aria-label="勝敗"><option value="">無關勝敗</option><option value="W">勝投 (W)</option><option value="L">敗投 (L)</option></select><label class="s">局數<input id="pip" type="number" step="0.1" min="0" placeholder="5.1" style="width:76px"></label><label class="s">用球數<input id="ppit" type="number" min="0" value="0" style="width:80px"></label><label class="s">責失<input id="per" type="number" min="0" value="0" style="width:64px"></label><label class="s">非責失<input id="puer" type="number" min="0" value="0" style="width:64px"></label><label class="s">四壞<input id="pbb" type="number" min="0" value="0" style="width:64px"></label><label class="s">三振<input id="pso" type="number" min="0" value="0" style="width:64px"></label><span class="pill-note num" id="pera">ERA 0.00</span><button class="btn acc" data-a="padd">新增紀錄</button></div>`+
      (pSum.length?`<h3>區間投手累計與近 7 天體力估算（近 7 天區間：${d7Start} ～ ${refDay}）</h3><div class="sc"><table><thead><tr><th scope="col" class="l">背號</th><th scope="col" class="l">球員</th><th scope="col">出賽</th><th scope="col">勝-敗</th><th scope="col">總局數</th><th scope="col">近7天用球</th><th scope="col" class="l">體力估算</th><th scope="col">責失分</th><th scope="col">非責失分</th><th scope="col">四壞球</th><th scope="col">三振</th><th scope="col">ERA</th><th scope="col">BB/9</th><th scope="col">K/9</th></tr></thead><tbody>${pSumRows}</tbody></table></div>`:'<p class="empty">這個日期區間還沒有投手紀錄。</p>')+
      (pFiltered.length?`<h3>區間內逐場明細（點「修改」可更改該日數據再按「儲存」，或按「刪除」移除）</h3><div class="sc"><table><thead><tr><th scope="col" class="l">背號</th><th scope="col" class="l">球員</th><th scope="col">日期</th><th scope="col">勝敗</th><th scope="col">投球局數</th><th scope="col">用球數</th><th scope="col">責失分</th><th scope="col">非責失分</th><th scope="col">四壞球</th><th scope="col">三振</th><th scope="col">ERA</th><th scope="col">BB/9</th><th scope="col">K/9</th><th scope="col" class="l"></th></tr></thead><tbody>${ptb}</tbody></table></div>`:'')+'</section>';

    const fFiltered=field.filter(r=>!(ONLY_THIS_GAME&&GAME_VIEW&&r.gameId!==GAME_VIEW));
    const fMap={};
    fFiltered.forEach(r=>{
      const name=r.player||'';if(!name)return;
      const cur=fMap[name]??={player:name,g:new Set(),PO:0,A:0,E:0,posCounts:{}};
      cur.g.add(r.gameId||((r.date||'')+(r.opp||'')));
      cur.PO+=+r.PO||0;
      cur.A+=+r.A||0;
      cur.E+=+r.E||0;
      if(r.pos)cur.posCounts[r.pos]=(cur.posCounts[r.pos]||0)+1;
    });
    const fSum=Object.values(fMap).map(p=>{
      const TC=p.PO+p.A+p.E;
      const fld=TC>0?(p.PO+p.A)/TC:null;
      const posSummary=Object.entries(p.posCounts).sort((x,y)=>y[1]-x[1]).map(([k,n])=>`${k}(${n})`).join('、')||'—';
      return {...p,G:p.g.size,TC,fld,posSummary};
    }).sort((a,b)=>(b.fld??-1)-(a.fld??-1)||b.TC-a.TC||zh(a.player,b.player));

    const fSumRows=fSum.map(p=>`<tr><td class="l d">${num[p.player]?'#'+esc(num[p.player]):''}</td><td class="l">${esc(p.player)}</td><td class="l s">${esc(p.posSummary)}</td><td>${p.G}</td><td>${p.TC}</td><td>${p.PO}</td><td>${p.A}</td><td>${p.E}</td><td style="font-weight:700;color:var(--pri)">${p.fld==null?'—':f3(p.fld)}</td></tr>`).join('');

    const fDetRows=fFiltered.map(r=>{
      const tc=(+r.PO||0)+(+r.A||0)+(+r.E||0);
      const fld=tc>0?f3(((+r.PO||0)+(+r.A||0))/tc):'—';
      if(isCo&&EF_ID===r.id){
        return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l"><input id="ef_p" class="mini" value="${esc(r.player||'')}" style="width:96px"></td><td><input id="ef_d" type="date" class="mini" value="${esc(r.date||'')}"></td><td class="l"><input id="ef_o" class="mini" value="${esc(r.opp||'')}" style="width:86px"></td><td class="l"><input id="ef_pos" class="mini" value="${esc(r.pos||'')}" style="width:58px"></td><td><input id="ef_po" type="number" min="0" class="mini" value="${r.PO??0}" style="width:58px"></td><td><input id="ef_a" type="number" min="0" class="mini" value="${r.A??0}" style="width:58px"></td><td><input id="ef_e" type="number" min="0" class="mini" value="${r.E??0}" style="width:58px"></td><td class="d s">儲存後算</td><td class="l"><div class="bar"><button class="btn pri sm" data-a="fsave" data-id="${esc(r.id)}">儲存</button><button class="btn sm" data-a="fcancel">取消</button></div></td></tr>`;
      }
      return `<tr><td class="l d">${num[r.player]?'#'+esc(num[r.player]):''}</td><td class="l">${esc(r.player)}</td><td>${esc(r.date||'')}</td><td class="l">${esc(r.opp||'')}</td><td class="l">${esc(r.pos||'—')}</td><td>${r.PO??0}</td><td>${r.A??0}</td><td>${r.E??0}</td><td style="font-weight:700;color:var(--pri)">${fld}</td><td class="l">${isCo?`<div class="bar"><button class="btn sm" data-a="fedit" data-id="${esc(r.id)}">修改</button><button class="btn sm" data-a="fdel" data-id="${esc(r.id)}">刪除</button></div>`:''}</td></tr>`;
    }).join('');

    const addFldBar=isCo?`<div class="bar"><input id="fn" placeholder="球員姓名" style="width:110px"><input id="fd" type="date" value="${today()}"><input id="fo" placeholder="對手" style="width:90px"><input id="fpos" placeholder="位置(如SS)" style="width:84px"><label class="s">刺殺PO<input id="fpo" type="number" min="0" value="0" style="width:60px"></label><label class="s">助殺A<input id="fa" type="number" min="0" value="0" style="width:60px"></label><label class="s">失誤E<input id="fe" type="number" min="0" value="0" style="width:60px"></label><button class="btn acc" data-a="fadd">新增守備</button></div>`:'';

    const fsec=`<section id="sec_field" class="card" aria-label="守備數據與守備率"><div class="row"><h2>守備數據與守備率（FLD%）</h2><span class="d s">守備率 = (刺殺 PO + 助殺 A) ÷ 守備機會 (PO + A + E)</span></div>${addFldBar}`+
      (fSum.length?`<h3>守備累計排行與位置輪替分布</h3><div class="sc"><table><thead><tr><th scope="col" class="l">背號</th><th scope="col" class="l">球員</th><th scope="col" class="l">守備位置分布</th><th scope="col">出賽</th><th scope="col">守備機會</th><th scope="col">刺殺 PO</th><th scope="col">助殺 A</th><th scope="col">失誤 E</th><th scope="col">守備率 FLD%</th></tr></thead><tbody>${fSumRows}</tbody></table></div>`:'<p class="empty">還沒有守備紀錄，可在上方新增或透過「比賽紀錄」匯入。</p>')+
      (fFiltered.length?`<h3>逐場守備明細</h3><div class="sc"><table><thead><tr><th scope="col" class="l">背號</th><th scope="col" class="l">球員</th><th scope="col">日期</th><th scope="col" class="l">對手</th><th scope="col" class="l">位置</th><th scope="col">刺殺</th><th scope="col">助殺</th><th scope="col">失誤</th><th scope="col">守備率</th><th scope="col" class="l"></th></tr></thead><tbody>${fDetRows}</tbody></table></div>`:'')+'</section>';

    const selGame=GAME_VIEW?gameSummaries.find(x=>x.id===GAME_VIEW):null;
    const gameDetailCard=selGame?`<section class="card" aria-label="單場完整紀錄"><div class="row"><h2>單場明細：${esc(selGame.date||'')} vs ${esc(selGame.opp||'未填對手')}（共 ${selGame.inningsCount||1} 局｜我方 ${selGame.ourRuns??selGame.batR??0} ： 對手 ${selGame.oppRuns??0}）</h2><div class="bar"><button class="btn pill${ONLY_THIS_GAME?' on':''}" data-a="gfilter">${ONLY_THIS_GAME?'顯示全部比賽明細':'只看此場打/投/守明細'}</button>${isCo?`<button class="btn sm" data-a="gedit_sum">${EDIT_GSUM?'取消編輯總覽':'修改整場總覽'}</button>`:''}<button class="btn pri sm" data-a="greport" data-id="${esc(selGame.id)}">複製賽後戰報</button><button class="btn sm" data-a="gview" data-v="">關閉明細</button></div></div>`+
      (isCo&&EDIT_GSUM?`<div class="bar"><label class="s">日期<input id="egs_d" type="date" value="${esc(selGame.date||'')}"></label><label class="s">對手<input id="egs_o" value="${esc(selGame.opp||'')}" style="width:100px"></label><label class="s">局數<input id="egs_i" type="number" min="1" value="${selGame.inningsCount||1}" style="width:62px"></label><label class="s">我方得分<input id="egs_ur" type="number" min="0" value="${selGame.ourRuns??selGame.batR??0}" style="width:62px"></label><label class="s">對手得分<input id="egs_or" type="number" min="0" value="${selGame.oppRuns??0}" style="width:62px"></label><button class="btn pri sm" data-a="gsave_sum" data-id="${esc(selGame.id)}">儲存總覽</button></div>`:'')+
      ((selGame.subs||[]).length?`<p class="d s"><strong>換人時序：</strong>${esc(selGame.subs.join(' ／ '))}</p>`:'')+
      ((selGame.oppSummary||[]).length?`<h3>對手各局攻守摘要</h3><p class="d s">${esc(selGame.oppSummary.join(' ｜ '))}</p>`:'')+
      ((selGame.batRows||[]).length?`<h3>本場打擊</h3><div class="sc"><table><thead><tr><th class="l">球員</th><th>打數</th><th>安打</th><th>全壘打</th><th>打點</th><th>四死</th><th>三振</th></tr></thead><tbody>${selGame.batRows.map(b=>`<tr><td class="l">${esc(b.player)}</td><td>${b.AB}</td><td>${b.H}</td><td>${b.HR}</td><td>${b.RBI}</td><td>${b.BB}</td><td>${b.SO}</td></tr>`).join('')}</tbody></table></div>`:'')+
      ((selGame.pitRows||[]).length?`<h3>本場投手</h3><div class="sc"><table><thead><tr><th class="l">投手</th><th>局數</th><th>用球</th><th>好/壞</th><th>責失</th><th>三振</th></tr></thead><tbody>${selGame.pitRows.map(pt=>`<tr><td class="l">${esc(pt.player)}</td><td>${outs2ip(pt.outs)}</td><td>${pt.pitches}</td><td>${pt.strikes}/${pt.balls}</td><td>${pt.er}</td><td>${pt.so}</td></tr>`).join('')}</tbody></table></div>`:'')+
      ((selGame.fldRows||[]).length?`<h3>本場守備</h3><div class="sc"><table><thead><tr><th class="l">球員</th><th>位置</th><th>刺殺</th><th>助殺</th><th>失誤</th><th>守備率</th></tr></thead><tbody>${selGame.fldRows.map(fd=>{const tc=(fd.PO||0)+(fd.A||0)+(fd.E||0);return`<tr><td class="l">${esc(fd.player)}</td><td>${esc(fd.pos||'—')}</td><td>${fd.PO}</td><td>${fd.A}</td><td>${fd.E}</td><td>${tc?f3(((fd.PO||0)+(fd.A||0))/tc):'—'}</td></tr>`}).join('')}</tbody></table></div>`:'')+'</section>':'';

    const gameRows=gameSummaries.map(gm=>{
      const ftc=gm.fldTC||0,ffld=ftc>0?f3(((gm.fldPO||0)+(gm.fldA||0))/ftc):'—';
      const scoreTxt=`${gm.ourRuns??gm.batR??0} ： ${gm.oppRuns??0}`;
      return `<tr><td>${esc(gm.date||'')}</td><td class="l"><strong>${esc(gm.opp||'未填對手')}</strong></td><td>${scoreTxt}</td><td>${gm.inningsCount||1} 局</td><td>${gm.batH||0}H / ${gm.batAB||0}AB</td><td>對手 ${gm.oppHits??0}H / ${gm.oppOuts??0}出局</td><td>${outs2ip(gm.pitOuts||0)}（${gm.pitPitches||0}球）</td><td>${ffld}（${gm.fldE||0}E）</td><td class="l"><div class="bar"><button class="btn sm" data-a="gview" data-v="${esc(gm.id)}">查看整場</button><button class="btn sm" data-a="greport" data-id="${esc(gm.id)}">複製戰報</button>${isCo?`<button class="btn sm" data-a="gsumdel" data-id="${esc(gm.id)}">刪除整場</button>`:''}</div></td></tr>`;
    }).join('');

    const gamesSec=`<section id="sec_games" class="card" aria-label="整場比賽紀錄"><div class="row"><h2>整場比賽紀錄（單場總覽）</h2><span class="d s">刪除整場會一併同步移除該場的打擊、投手與守備單筆數據</span></div>`+
      (gameSummaries.length?`<div class="sc"><table><thead><tr><th>日期</th><th class="l">對手</th><th>比數(我:敵)</th><th>打滿局數</th><th>我方打擊</th><th>對手攻守</th><th>投手局數／用球</th><th>守備率／失誤</th><th class="l"></th></tr></thead><tbody>${gameRows}</tbody></table></div>`:'<p class="empty">還沒有整場比賽紀錄，到「比賽紀錄」打完後按「結束比賽並匯入數據」就會出現在這裡。</p>')+'</section>';

    const sideRail=`<nav aria-label="區塊定位" style="position:fixed;right:6px;top:50%;transform:translateY(-50%);z-index:35;display:flex;flex-direction:column;gap:4px;padding:4px;border-radius:10px;background:var(--card);border:1px solid var(--line);box-shadow:0 4px 14px rgba(0,0,0,.14);opacity:.9">`+
      `<button class="btn sm" style="padding:4px 6px;font-size:11px;min-height:28px" data-a="jump" data-v="sec_games">比賽</button>`+
      `<button class="btn sm" style="padding:4px 6px;font-size:11px;min-height:28px" data-a="jump" data-v="sec_bat">打擊</button>`+
      `<button class="btn pri sm" style="padding:4px 6px;font-size:11px;min-height:28px" data-a="jump" data-v="sec_pitch">投手</button>`+
      `<button class="btn sm" style="padding:4px 6px;font-size:11px;min-height:28px" data-a="jump" data-v="sec_field">守備</button>`+
      `<button class="btn sm" style="padding:4px 6px;font-size:11px;min-height:28px" data-a="jump" data-v="sec_csv">CSV</button>`+
      `<button class="btn sm" style="padding:4px 6px;font-size:11px;min-height:28px" data-a="jump" data-v="top">↑</button></nav>`;

    return `${sideRail}<div style="display:flex;flex-direction:column;gap:20px;padding-right:42px">${gamesSec}${gameDetailCard}<div id="sec_bat">${lb}</div>${trend}<section class="card" aria-label="打者數據"><div class="row"><h2>打者數據</h2><div class="bar" role="group" aria-label="篩選範圍">${pill('all','整季',SF,'sf')}${pill('last5','最近 5 場',SF,'sf')}${ONLY_THIS_GAME&&GAME_VIEW?`<button class="btn pill on" data-a="gfilter">只看此場中</button>`:''}</div></div>`+
      addBatBar+
      (a.length?`<div class="sc"><table><thead><tr><th scope="col" class="l">背號</th>${th}</tr></thead><tbody>${tb}</tbody></table></div><p class="d s">點欄位標題可以改變排序；點球員名字看他的表現趨勢。</p>`:'<p class="empty">還沒有資料，先在上方新增或於下方匯入一份 CSV。</p>')+
      `${gDetSec}</section>${psec}${fsec}<section id="sec_csv" class="card" aria-label="匯入比賽紀錄"><h2>匯入比賽紀錄（CSV）</h2><p class="d s">範本會列出隊員；日期、對手及成績欄請自行填寫。自建 CSV 請存成 UTF-8。同一場同一位球員重複匯入會覆蓋舊資料。</p><div class="bar"><button class="btn" data-a="template">下載 CSV 範本</button><input type="file" id="f" accept=".csv" aria-label="選擇 CSV 檔"><button class="btn acc" data-a="imp">匯入</button></div></section></div>`}},

lineup:{
  async load(){
    const d=LD;
    const [us,at,gm,ls,rp,fs]=await Promise.all([safeGet('users'),getDocs(query(collection(db,'attendance'),where('date','==',d))),loadGames(),getDoc(doc(db,'lineups',d)),safeGet('roster_players'),safeGet('fielding_stats')]);
    const st=Object.fromEntries(agg(gm).map(p=>[p.player,p])),here=new Set(at.docs.map(x=>x.data().uid));
    const capMap={};
    (rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).forEach(p=>{capMap[p.name]=+p.pitchCap||DEFAULT_PITCH_CAP});
    (us?.docs||[]).map(x=>x.data()).filter(u=>u.name).forEach(u=>{if(u.pitchCap)capMap[u.name]=+u.pitchCap});
    const expMap={};
    (fs?.docs||[]).map(x=>x.data()).forEach(r=>{if(r.player&&r.pos){expMap[r.player]??={};expMap[r.player][r.pos]=(expMap[r.player][r.pos]||0)+1}});
    const fmtExp=name=>expMap[name]?Object.entries(expMap[name]).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${k}×${n}`).join(' '):'';
    const activeUsers=(us?.docs||[]).map(x=>({id:x.id,...x.data()})).filter(u=>u.status==='active').map(u=>({id:u.id,name:u.name,num:u.num||'',pos:u.pos||[],here:here.has(u.id),ops:st[u.name]?.AB?st[u.name].ops:null,exp:fmtExp(u.name),pitchCap:capMap[u.name]||DEFAULT_PITCH_CAP}));
    const rosterList=(rp?.docs||[]).map(x=>({id:x.id,...x.data()})).filter(p=>p.name).map(p=>({id:'rp_'+p.id,name:p.name,num:p.num||'',pos:p.pos||[],here:true,ops:st[p.name]?.AB?st[p.name].ops:null,exp:fmtExp(p.name),pitchCap:capMap[p.name]||DEFAULT_PITCH_CAP}));
    const seen=new Set(activeUsers.map(p=>p.name));
    const pl=[...activeUsers,...rosterList.filter(p=>!seen.has(p.name))];
    const L={date:d,opp:'',pos:{},order:[],sel:null,all:false,pl};
    if(ls.exists()){
      const s=ls.data();L.opp=s.opp||'';
      const add=(e,k)=>{if(!e?.pid||!PN[k]||L.pos[k]||Object.values(L.pos).includes(e.pid))return false;if(!pl.some(p=>p.id===e.pid))pl.push({id:e.pid,name:e.name||'（已移除）',num:e.num||'',pos:[],ghost:1,exp:'',pitchCap:DEFAULT_PITCH_CAP});L.pos[k]=e.pid;return true};
      (s.order||[]).forEach(e=>{const k=OLD[e.pos]||e.pos;if(add(e,k))L.order.push(k)});
      if(s.pitcher)add(s.pitcher,'P')}
    return L},
  html(L){
    const used={};Object.entries(L.pos).forEach(([k,id])=>used[id]=k);
    const spots=POS.map(([k,n,x,y])=>{const p=L.pos[k]&&who(L.pos[k]),s=L.sel===k;
      return `<button class="spot${s?' sel':''}${p?' fill':''}" style="left:${(x/4.8).toFixed(2)}%;top:${(y/4.5).toFixed(2)}%" data-a="spot" data-v="${k}" aria-pressed="${s}" aria-label="${n}：${p?esc(p.name):'尚未選人'}"><b>${k}</b><span>${p?esc(p.name):n}</span></button>`}).join('');
    const bats=L.order.map((k,i)=>{const p=who(L.pos[k]);return `<li class="bat"><b style="color:var(--pri)">${i+1}</b><span class="d num">${p.num?'#'+esc(p.num):''}</span><span>${esc(p.name)}</span><b class="pk">${k}</b><button class="sq" data-a="mv" data-v="${i}" data-d="-1" aria-label="第 ${i+1} 棒往上移"${i?'':' disabled'}>↑</button><button class="sq" data-a="mv" data-v="${i}" data-d="1" aria-label="第 ${i+1} 棒往下移"${i<L.order.length-1?'':' disabled'}>↓</button></li>`}).join('');
    const pp=L.pos.P&&!L.order.includes('P')?who(L.pos.P):null;
    const pCapBox=L.sel==='P'&&L.pos.P?`<label class="s">此投手單場用球警戒<input id="lu_pcap" type="number" min="15" max="200" value="${who(L.pos.P)?.pitchCap||DEFAULT_PITCH_CAP}" style="width:74px">球</label>`:'';
    let cand;
    if(!L.sel)cand=`<h2>候選球員</h2><p class="d s">點球場上的位置，這裡會列出能守這個位置的球員。</p><p class="empty">先在球場上點一個位置</p>`;
    else{
      const k=L.sel,cur=L.pos[k];
      const pool=L.pl.filter(p=>!p.ghost&&(L.all||p.here||p.id===cur)&&(!used[p.id]||used[p.id]===k));
      const fit=p=>p.pos.includes(k),srt=(a,b)=>(b.ops??-1)-(a.ops??-1)||zh(a.name,b.name);
      const A=pool.filter(fit).sort(srt),B=pool.filter(p=>!fit(p)).sort(srt);
      const btn=(p,i)=>`<button class="cand${p.id===cur?' on':''}" data-a="pick" data-v="${p.id}"><b style="color:var(--pri)">${i+1}</b><span class="d num">${p.num?'#'+esc(p.num):''}</span><span>${esc(p.name)}${p.exp?`<small>實戰守備：${esc(p.exp)}</small>`:''}${p.id===cur?'<small style="color:var(--pri)">已排入此位置</small>':p.here?'':'<small>今日未簽到</small>'}</span><span class="num"><span class="d s">OPS</span> ${p.ops==null?'—':f3(p.ops)}</span></button>`;
      cand=`<h2>${PN[k]}（${k}）候選球員</h2><p class="d s">依 OPS 由高到低排序（顯示實戰守備輪替紀錄）</p><label class="s" style="min-height:44px;cursor:pointer"><input type="checkbox" data-a="all"${L.all?' checked':''}>顯示未簽到的球員</label>`+
        (cur?`<button class="btn sm" data-a="clr" style="align-self:flex-start">清空${PN[k]}</button>`:'')+
        (A.length?`<div class="list">${A.map(btn).join('')}</div>`:B.length?'':'<p class="empty">沒有可以排進這個位置的球員</p>')+
        (B.length?`<h3>${A.length?'其他球員':'還沒有人登記守這個位置'}</h3><div class="list">${B.map(btn).join('')}</div>`:'')}
    const n=Object.keys(L.pos).length;
    return `<div style="display:flex;flex-direction:column;gap:20px"><section class="card"><div class="row"><div class="bar"><label>日期 <input type="date" id="ld" value="${LD}"></label><label>對手 <input id="op" value="${esc(L.opp)}" placeholder="對手名稱"></label>${pCapBox}</div><div class="bar"><button class="btn" data-a="sug">自動建議</button><button class="btn" data-a="rst">清空陣容</button><button class="btn acc" data-a="sv">儲存陣容</button></div></div><p class="d s">自動建議：只用今天有簽到的球員，依登記的守備位置和 OPS 補滿空位，棒次依 OPS 排序。</p></section>
<div class="cols">
<section class="card" style="flex:1 1 300px" aria-label="先發陣容"><h2>先發陣容</h2><p class="d s">用 ↑ ↓ 調整棒次</p>${bats||pp?`<ol class="list">${bats}</ol>`:'<p class="empty">點球場上的位置開始排陣容</p>'}${pp?`<div class="bat p"><span class="d">—</span><span class="d num">${pp.num?'#'+esc(pp.num):''}</span><span>${esc(pp.name)}</span><b class="pk">P</b></div>`:''}<p class="d s">已排 ${n} / 10 個位置（含 DH）</p><div class="bar"><button class="btn sm" data-a="img"${n?'':' disabled'}>存成圖片</button><button class="btn sm" data-a="cp"${n?'':' disabled'}>複製文字版</button></div></section>
<section class="card lu-field" style="flex:2 1 400px;align-items:center" aria-label="球場"><h2 style="align-self:flex-start">點選守備位置</h2><div class="field">${FIELD}${spots}</div><p class="d s">深藍＝目前選取的位置；白底有框＝已排好的位置</p></section>
<section class="card lu-cand" style="flex:1 1 300px" aria-label="候選球員">${cand}</section>
</div></div>`}},

prep:{
  async load(){
    const [ns,qs]=await Promise.all([safeGet('team_notes'),safeGet('quiz_questions')]);
    const notes=(ns?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const dbQs=(qs?.docs||[]).map(x=>({id:x.id,...x.data()}));
    if(dbQs.length)QUIZ_BANK=dbQs;
    return {notes};
  },
  html({notes}){
    const isCo=P?.role==='coach';
    const totalQ=QUIZ_BANK.length;

    let quizCard='';
    if(!totalQ){
      quizCard=`<section class="card" aria-label="守備站位與戰術快問快答"><h2>守備補位與戰術情境測驗</h2><p class="empty">目前沒有題目，教練可在下方新增或按「AI 自動生成題目」。</p></section>`;
    }else if(QUIZ_DONE){
      const okCnt=QUIZ_RECORDS.filter(r=>r.correct).length;
      const ansCnt=QUIZ_RECORDS.length;
      const pct=ansCnt?Math.round((okCnt/ansCnt)*100):0;
      const reviewItems=QUIZ_RECORDS.map((r,idx)=>`<li style="flex-direction:column;align-items:flex-start;gap:4px"><div><strong>第 ${idx+1} 題：${esc(r.q)}</strong> <span class="tag${r.correct?'':' w'}">${r.correct?'答對':'答錯'}</span></div><div class="s">你的作答：${esc(r.chosenTxt)}｜正確答案：<strong>${esc(r.rightTxt)}</strong></div><div class="d s">解析：${esc(r.exp)}</div></li>`).join('');
      quizCard=`<section class="card" aria-label="測驗成績與解析">
        <div class="row"><h2>測驗結束・成績與解析</h2><span class="tag${pct>=80?'':' w'}">得分 ${okCnt} / ${ansCnt}（${pct}%）</span></div>
        <p class="ok">本回合測驗已完成！下方為作答解析：</p>
        <ul class="list">${reviewItems}</ul>
        <div class="bar" style="margin-top:12px"><button class="btn pri big" data-a="qz_restart">再來測驗一次</button></div>
      </section>`;
    }else{
      const idx=Math.min(QUIZ_IDX,totalQ-1);
      const q=QUIZ_BANK[idx];
      const optBtns=(q.opts||[]).map((txt,i)=>{
        const chosen=QUIZ_ANS===i;
        const right=QUIZ_ANS!==null&&i===q.ans;
        const cls=right?'btn pri sm':chosen?'btn acc sm':'btn sm';
        return `<button class="${cls}" style="justify-content:flex-start;text-align:left;width:100%" data-a="qz_pick" data-v="${i}">${['A','B','C'][i]}. ${esc(txt)}</button>`;
      }).join('');
      const feedback=QUIZ_ANS!==null
        ?`<p class="ok" style="margin-top:8px">${QUIZ_ANS===q.ans?'答對了！':'這題選錯囉，正確答案是 '+['A','B','C'][q.ans]+'。'} ${esc(q.exp||'')}</p>`
        :'';
      const nextBtnTxt=idx+1>=totalQ?'完成並看成績與解析':'下一題';
      quizCard=`<section class="card" aria-label="守備站位與戰術快問快答">
        <div class="row"><h2>守備補位與戰術情境測驗（第 ${idx+1} / ${totalQ} 題）</h2><div class="bar"><span class="d s">已作答 ${QUIZ_RECORDS.length} 題</span><button class="btn sm" data-a="qz_finish">提前交卷看成績</button></div></div>
        <p style="font-size:17px;font-weight:700">${esc(q.q)}</p>
        <div style="display:flex;flex-direction:column;gap:8px">${optBtns}</div>
        ${feedback}
        <div class="bar" style="margin-top:8px"><button class="btn pri sm" data-a="qz_next" ${QUIZ_ANS===null?'disabled':''}>${nextBtnTxt}</button><button class="btn sm" data-a="qz_restart">重新測驗</button></div>
      </section>`;
    }

    const qManageCard=isCo?`<section class="card" aria-label="教練出題與AI自動生成">
      <div class="row"><h2>測驗題庫管理（教練專屬）</h2><button class="btn acc sm" data-a="qz_ai_gen">✨ AI 自動生成題目</button></div>
      <p class="d s">教練可直接新增／修改／刪除題目，也可點「AI 自動生成題目」讓系統出新情境題。</p>
      <div class="bar"><input id="qq_q" placeholder="題目敘述" style="flex:1;min-width:240px"><select id="qq_ans" class="mini"><option value="0">正解：A</option><option value="1">正解：B</option><option value="2">正解：C</option></select></div>
      <div class="bar"><input id="qq_o0" placeholder="選項 A" style="flex:1;min-width:140px"><input id="qq_o1" placeholder="選項 B" style="flex:1;min-width:140px"><input id="qq_o2" placeholder="選項 C" style="flex:1;min-width:140px"></div>
      <div class="bar"><input id="qq_exp" placeholder="題目解析說明" style="flex:1;min-width:240px"><button class="btn pri sm" data-a="qq_add">新增題目</button></div>
      <div class="sc"><table><thead><tr><th class="l">#</th><th class="l">題目</th><th class="l">正解</th><th class="l">操作</th></tr></thead><tbody>${QUIZ_BANK.map((item,i)=>{
        if(QUIZ_EDIT_ID===item.id){
          return `<tr><td colspan="4" class="ed"><div style="display:flex;flex-direction:column;gap:8px"><input id="eqq_q" value="${esc(item.q)}"><div class="bar"><input id="eqq_o0" value="${esc(item.opts?.[0]||'')}" placeholder="選項A" style="flex:1"><input id="eqq_o1" value="${esc(item.opts?.[1]||'')}" placeholder="選項B" style="flex:1"><input id="eqq_o2" value="${esc(item.opts?.[2]||'')}" placeholder="選項C" style="flex:1"><select id="eqq_ans" class="mini"><option value="0"${item.ans===0?' selected':''}>正解A</option><option value="1"${item.ans===1?' selected':''}>正解B</option><option value="2"${item.ans===2?' selected':''}>正解C</option></select></div><input id="eqq_exp" value="${esc(item.exp||'')}" placeholder="解析"><div class="bar"><button class="btn pri sm" data-a="qq_save" data-id="${esc(item.id)}">儲存題目</button><button class="btn sm" data-a="qq_cancel">取消</button></div></div></td></tr>`;
        }
        return `<tr><td class="l d">${i+1}</td><td class="l">${esc(item.q)}</td><td class="l"><strong>${['A','B','C'][item.ans]||'A'}</strong></td><td class="l"><div class="bar"><button class="btn sm" data-a="qq_edit" data-id="${esc(item.id)}">修改</button><button class="btn sm" data-a="qq_del" data-id="${esc(item.id)}">刪除</button></div></td></tr>`;
      }).join('')}</tbody></table></div>
    </section>`:'';

    const noteForm=isCo?`<div class="bar"><input id="nt_title" placeholder="標題（如：週二早練暗號／轉傳重點）" style="width:240px"><input id="nt_body" placeholder="內容說明..." style="flex:1;min-width:220px"><button class="btn acc" data-a="nt_add">新增備忘</button></div>`:'';
    const noteList=notes.length?`<ul class="list">${notes.map(n=>`<li><span class="d">${esc(n.date||'')}</span><span><strong>${esc(n.title||'備忘')}</strong>：${esc(n.body||'')}</span>${isCo?`<button class="btn sm" data-a="nt_del" data-id="${esc(n.id)}">刪除</button>`:''}</li>`).join('')}</ul>`:'<p class="empty">目前沒有球隊練球備忘，教練可在上方新增暗號或守備提醒。</p>';

    return `<div style="display:flex;flex-direction:column;gap:20px">
${quizCard}
${qManageCard}
<section class="card" aria-label="練球與賽前重點備忘錄">
  <div class="row"><h2>練球重點與暗號備忘錄</h2><span class="d s">全隊隊員皆可檢視賽前提醒與守備暗號</span></div>
  ${noteForm}
  ${noteList}
</section>
</div>`;
  }
}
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
  const playerAllowed=new Set(['checkin','stats','prep']);
  if(!co&&!playerAllowed.has(tab))tab='checkin';
  $('#nav').innerHTML=ok?TABS.filter(t=>co||playerAllowed.has(t[0])).map(t=>`<button class="tab${t[0]==tab?' on':''}" data-a="tab" data-v="${t[0]}"${t[0]==tab?' aria-current="page"':''}>${t[1]}</button>`).join(''):'';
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
  tab(d){tab=d.v;EDIT=null;EP_ID=null;EG_ID=null;EF_ID=null;QUIZ_EDIT_ID=null;EDIT_GSUM=false;render()},
  jump(d){if(d.v==='top'){window.scrollTo({top:0,behavior:'smooth'});return}document.getElementById(d.v)?.scrollIntoView({behavior:'smooth',block:'start'})},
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
  async ci(){
    const d=today();
    const sSnap=await getDoc(doc(db,'practice_sessions',d));
    if(!sSnap.exists())return log('今日未設定練球，不需簽到');
    const sess=sSnap.data();
    const nowM=timeToMin(nowHm()),startM=timeToMin(sess.startTime),endM=timeToMin(sess.endTime);
    if(endM!==null&&nowM>endM)return log('已超過練習結束時間，無法再簽到');
    if(sess.requireCode!==false){
      const inp=($('#ci_code')?.value||'').trim().toUpperCase();
      if(!inp||inp!==String(sess.code||'').toUpperCase())return log('現場簽到碼不正確，請重新確認或掃描現場 QR Code');
    }
    const isLate=startM!==null&&nowM>startM;
    const lateMin=isLate?(nowM-startM):0;
    await setDoc(doc(db,'attendance',d+'_'+U.uid),{
      uid:U.uid,name:P.name,date:d,status:isLate?'late':'on_time',lateMin,reason:'',ts:serverTimestamp()
    });
    if(URL_CI){URL_CI=null;history.replaceState({},'',location.pathname)}
    log(isLate?`已補簽到（遲到 ${lateMin} 分鐘）`:'準時簽到完成');
    render()},
  async ci_leave(){
    const d=today(),reason=($('#lv_reason')?.value||'').trim();
    if(!reason)return log('請填寫請假理由');
    await setDoc(doc(db,'attendance',d+'_'+U.uid),{
      uid:U.uid,name:P.name,date:d,status:'leave',lateMin:0,reason,ts:serverTimestamp()
    });
    log('已送出今日請假');render()},
  async ps_save(){
    if(P?.role!=='coach')return log('只有教練可以設定練球日');
    const date=$('#ps_date')?.value||today();
    const startTime=$('#ps_start')?.value||'06:00';
    const endTime=$('#ps_end')?.value||'08:30';
    const requireCode=!!$('#ps_req')?.checked;
    const prev=(await getDoc(doc(db,'practice_sessions',date))).data();
    const code=prev?.code||genCode();
    await setDoc(doc(db,'practice_sessions',date),{date,startTime,endTime,requireCode,code,ts:serverTimestamp()});
    log(`已儲存 ${date} 練球設定（${startTime}～${endTime}）`);render()},
  async ps_gen(){
    if(P?.role!=='coach')return log('只有教練可以產生簽到碼');
    const date=$('#ps_date')?.value||today();
    const startTime=$('#ps_start')?.value||'06:00';
    const endTime=$('#ps_end')?.value||'08:30';
    const requireCode=!!$('#ps_req')?.checked;
    const code=genCode();
    await setDoc(doc(db,'practice_sessions',date),{date,startTime,endTime,requireCode,code,ts:serverTimestamp()});
    log(`已產生新簽到碼：${code}`);render()},
  async ps_del(d){
    if(P?.role!=='coach')return log('只有教練可以取消練球日');
    if(!confirm(`確定要取消 ${d.id} 的練球點名？`))return;
    await deleteDoc(doc(db,'practice_sessions',d.id));
    log('已取消該日練球點名');render()},
  ap(d){return upd(d.id,{status:'active'},'已核准')},
  pr(d){if(d.id===U.uid||confirm('確定要把這位球員升為教練？'))return upd(d.id,{role:'coach',status:'active'},'已升為教練')},
  dm(d){if(d.id===U.uid&&!confirm('確定要把自己的身分降為球員？降為後將無法進入教練管理分頁，需由其他教練改回。'))return;if(d.id!==U.uid&&!confirm('確定要把這位教練降為球員？'))return;return upd(d.id,{role:'player'},'已降為球員')},
  async rm(d){if(d.id===U.uid)return log('不能移除自己的帳號');if(!confirm('確定要從名單移除這個帳號？'))return;await deleteDoc(doc(db,'users',d.id));log('已移除');render()},
  ed(d){EDIT=d.id;paint();$('#en')?.focus()},
  ecl(){EDIT=null;paint()},
  async esv(d){
    const num=$('#en').value.trim();
    if(!/^\d{0,3}$/.test(num))return log('背號請填 0–3 位數字');
    const pitchCap=Math.max(15,Math.min(200,+$('#epcap')?.value||DEFAULT_PITCH_CAP));
    const pos=$$('[name=ep]:checked').map(x=>x.value);
    await updateDoc(doc(db,'users',d.id),{num,pos,pitchCap});
    if(d.id===U.uid)Object.assign(P,{num,pos,pitchCap});
    EDIT=null;log('已更新背號、守備位置與單場用球警戒');render()},
  async rpadd(){
    if(P?.role!=='coach')return log('只有教練可以新增球員');
    const name=$('#rpn').value.trim(),num=$('#rpnum').value.trim();
    if(!name)return log('請填寫球員姓名');
    if(!/^\d{0,3}$/.test(num))return log('背號請填 0–3 位數字');
    const pitchCap=Math.max(15,Math.min(200,+$('#rppcap')?.value||DEFAULT_PITCH_CAP));
    const pos=$$('[name=rpp]:checked').map(x=>x.value);
    await setDoc(doc(db,'roster_players','rp_'+Date.now()),{name,num,pos,pitchCap,ts:serverTimestamp()});
    log('已新增球員');render()},
  async pdel(d){
    if(P?.role!=='coach')return log('只有教練可以減少球員');
    if(!confirm('確定要從球員名單移除這位球員？'))return;
    await deleteDoc(doc(db,'roster_players',d.id));
    log('已減少球員');render()},

  /* ---------- Live 比賽紀錄、換投自動結算與戰報 ---------- */
  lv_inn(d){LIVE.curInn=+d.v;saveLiveDraft();paint()},
  lv_add_inn(){
    const next=LIVE.innings.length+1;
    const prev=LIVE.innings[LIVE.innings.length-1];
    LIVE.innings.push({inn:next,subs:[],batLogs:[],oppLogs:[],oppRuns:0,pitLogs:[],pit:{pitcher:prev?.pit?.pitcher||'',strikes:0,balls:0,fouls:0,outs:0,er:0,uer:0,bb:0,so:0,res:''},fldLogs:[]});
    LIVE.curInn=next;saveLiveDraft();paint()},
  lv_del_inn(){
    if(LIVE.innings.length<=1)return;
    if(!confirm(`確定要刪除第 ${LIVE.innings.length} 局的紀錄？`))return;
    LIVE.innings.pop();
    if(LIVE.curInn>LIVE.innings.length)LIVE.curInn=LIVE.innings.length;
    saveLiveDraft();paint()},
  lv_sadd(){
    const player=$('#lv_s_player')?.value;if(!player)return log('請選擇先發球員');
    const order=$('#lv_s_ord')?.value||'',pos=$('#lv_s_pos')?.value||'';
    LIVE.starters.push({order,player,pos});
    if(pos&&player)LIVE.posMap[pos]=player;
    if(!LIVE.curBat.player)LIVE.curBat.player=player;
    if(!LIVE.curFld.player)LIVE.curFld.player=player;
    saveLiveDraft();paint()},
  lv_sdel(d){LIVE.starters.splice(+d.v,1);saveLiveDraft();paint()},
  async lv_load_lineup(){
    const dateKey=LIVE.date||today();
    const s=await getDoc(doc(db,'lineups',dateKey));
    if(!s.exists())return log('這一天還沒有儲存過的先發陣容');
    const data=s.data();
    const list=(data.order||[]).map((e,i)=>({order:String(i+1),player:e.name||'',pos:e.pos||''})).filter(x=>x.player);
    if(data.pitcher?.name&&!list.some(x=>x.player===data.pitcher.name)){
      list.push({order:'',player:data.pitcher.name,pos:'P'});
    }
    if(!list.length)return log('該日陣容裡沒有球員資料');
    LIVE.starters=list;
    list.forEach(item=>{if(item.pos&&item.player)LIVE.posMap[item.pos]=item.player});
    if(data.opp)LIVE.opp=data.opp;
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    if(cur&&data.pitcher?.name)cur.pit.pitcher=data.pitcher.name;
    saveLiveDraft();log(`已載入 ${list.length} 位先發球員與位置配置`);paint()},
  lv_subadd(){
    const inPlayer=$('#lv_sub_in')?.value,outPlayer=$('#lv_sub_out')?.value,pos=$('#lv_sub_pos')?.value||'';
    if(!inPlayer)return log('請選擇換上球員');
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.subs.push({inPlayer,outPlayer,pos});
    if(pos)LIVE.posMap[pos]=inPlayer;
    if(pos==='P'||outPlayer===cur.pit.pitcher){
      const pt=cur.pit,tot=pt.strikes+pt.balls+pt.fouls;
      if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.uer>0||pt.bb>0||pt.so>0||pt.res)){
        cur.pitLogs.push({...pt});
      }
      cur.pit={pitcher:inPlayer,strikes:0,balls:0,fouls:0,outs:0,er:0,uer:0,bb:0,so:0,res:''};
      log(`已結算 ${outPlayer} 數據並切換投手為 ${inPlayer}`);
    }else{
      if(pos&&LIVE.curFld.pos===pos)LIVE.curFld.player=inPlayer;
      log(`已記錄第 ${cur.inn} 局換人${pos?'（'+pos+'）':''}`);
    }
    saveLiveDraft();paint()},
  lv_subdel(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.subs.splice(+d.v,1);saveLiveDraft();paint()},
  lv_pldel(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.pitLogs.splice(+d.v,1);saveLiveDraft();paint()},
  lv_bp(d){LIVE.curBat.pitches.push(d.v);saveLiveDraft();paint()},
  lv_bp_undo(){LIVE.curBat.pitches.pop();saveLiveDraft();paint()},
  lv_bres(d){
    const player=$('#lv_b_player')?.value||LIVE.curBat.player;
    if(!player)return log('請選擇打者');
    const rbi=+$('#lv_b_rbi')?.value||0;
    const map={
      '1B':{label:'一壘安打',AB:1,H:1,D2:0,D3:0,HR:0,BB:0,SO:0,SF:0},
      '2B':{label:'二壘安打',AB:1,H:1,D2:1,D3:0,HR:0,BB:0,SO:0,SF:0},
      '3B':{label:'三壘安打',AB:1,H:1,D2:0,D3:1,HR:0,BB:0,SO:0,SF:0},
      'HR':{label:'全壘打',AB:1,H:1,D2:0,D3:0,HR:1,BB:0,SO:0,SF:0},
      'BB':{label:'四壞／觸身保送',AB:0,H:0,D2:0,D3:0,HR:0,BB:1,SO:0,SF:0},
      'SO':{label:'三振',AB:1,H:0,D2:0,D3:0,HR:0,BB:0,SO:1,SF:0},
      'FO':{label:'飛球接殺',AB:1,H:0,D2:0,D3:0,HR:0,BB:0,SO:0,SF:0},
      'GO':{label:'滾地出局',AB:1,H:0,D2:0,D3:0,HR:0,BB:0,SO:0,SF:0},
      'SF':{label:'高飛犧牲打',AB:0,H:0,D2:0,D3:0,HR:0,BB:0,SO:0,SF:1}
    };
    const info=map[d.v];if(!info)return;
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.batLogs.push({player,pitches:[...LIVE.curBat.pitches],rbi,...info});
    LIVE.curBat={player,pitches:[],rbi:0};
    saveLiveDraft();paint()},
  lv_bdel(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.batLogs.splice(+d.v,1);saveLiveDraft();paint()},
  lv_ores(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    const map={
      '1B':{label:'一壘安打',H:1,outs:0,note:''},
      '2B':{label:'二壘安打',H:1,outs:0,note:''},
      '3B':{label:'三壘安打',H:1,outs:0,note:''},
      'HR':{label:'全壘打',H:1,outs:0,note:''},
      'BB':{label:'四壞／觸身保送',H:0,outs:0,note:'投手四壞+1'},
      'E':{label:'我方失誤上壘',H:0,outs:0,note:'記得下方登記失誤球員'},
      'SO':{label:'三振出局',H:0,outs:1,note:'投手三振+1'},
      'GO':{label:'滾地出局',H:0,outs:1,note:''},
      'FO':{label:'飛球接殺',H:0,outs:1,note:''},
      'DP':{label:'雙殺打',H:0,outs:2,note:'2出局'}
    };
    const info=map[d.v];if(!info)return;
    cur.oppLogs.push({...info});
    if(d.v==='BB')cur.pit.bb=(+cur.pit.bb||0)+1;
    if(d.v==='SO')cur.pit.so=(+cur.pit.so||0)+1;
    if(info.outs>0)cur.pit.outs=Math.min(3,(+cur.pit.outs||0)+info.outs);
    saveLiveDraft();paint()},
  lv_odel(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.oppLogs.splice(+d.v,1);saveLiveDraft();paint()},
  lv_pp(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    if(d.v==='S')cur.pit.strikes++;
    if(d.v==='B')cur.pit.balls++;
    if(d.v==='F')cur.pit.fouls++;
    saveLiveDraft();paint()},
  lv_pp_sub(){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    if(cur.pit.fouls>0)cur.pit.fouls--;
    else if(cur.pit.balls>0)cur.pit.balls--;
    else if(cur.pit.strikes>0)cur.pit.strikes--;
    saveLiveDraft();paint()},
  lv_fres(d){
    const player=$('#lv_f_player')?.value||LIVE.curFld.player;
    if(!player)return log('請選擇守備球員');
    const pos=$('#lv_f_pos')?.value||LIVE.curFld.pos||'';
    const map={PO:{label:'刺殺 (PO)',PO:1,A:0,E:0},A:{label:'助殺 (A)',PO:0,A:1,E:0},E:{label:'守備失誤 (E)',PO:0,A:0,E:1}};
    const info=map[d.v];if(!info)return;
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.fldLogs.push({player,pos,...info});
    LIVE.curFld={player,pos};
    saveLiveDraft();paint()},
  lv_fdel(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    cur.fldLogs.splice(+d.v,1);saveLiveDraft();paint()},
  lv_reset(){
    if(!confirm('確定要清空目前的比賽紀錄表？草稿清空後無法復原。'))return;
    localStorage.removeItem('bb_live_draft');
    LIVE=null;render()},
  async lv_copy_report(){
    const bSum={},pSum={},allSubs=[];
    let ourRuns=0,oppRuns=0,fldE=0;
    LIVE.innings.forEach(x=>{
      oppRuns+=+x.oppRuns||0;
      (x.subs||[]).forEach(sb=>allSubs.push(`第${x.inn}局 ${sb.inPlayer}換${sb.outPlayer}`));
      x.batLogs.forEach(b=>{
        ourRuns+=+b.rbi||0;
        const o=bSum[b.player]??={player:b.player,AB:0,H:0,HR:0,RBI:0};
        o.AB+=b.AB||0;o.H+=b.H||0;o.HR+=b.HR||0;o.RBI+=b.RBI||0;
      });
      [...(x.pitLogs||[]),x.pit].forEach(pt=>{
        const tot=(+pt.strikes||0)+(+pt.balls||0)+(+pt.fouls||0);
        if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.so>0)){
          const o=pSum[pt.pitcher]??={player:pt.pitcher,outs:0,pitches:0,er:0,so:0};
          o.outs+=+pt.outs||0;o.pitches+=tot;o.er+=+pt.er||0;o.so+=+pt.so||0;
        }
      });
      x.fldLogs.forEach(f=>{fldE+=f.E||0});
    });
    const bList=Object.values(bSum),pList=Object.values(pSum);
    const txt=formatGameReport({
      date:LIVE.date,opp:LIVE.opp,inningsCount:LIVE.innings.length,
      ourRuns,oppRuns,batAB:bList.reduce((s,x)=>s+x.AB,0),batH:bList.reduce((s,x)=>s+x.H,0),
      fldE,pitPitches:pList.reduce((s,x)=>s+x.pitches,0),batRows:bList,pitRows:pList,subs:allSubs
    });
    try{await navigator.clipboard.writeText(txt);log('賽後戰報已複製到剪貼簿')}
    catch{log('無法複製，請確認瀏覽器允許剪貼簿')}},
  async lv_export(){
    if(P?.role!=='coach')return log('只有教練可以匯入比賽數據');
    const date=(LIVE.date||today()).replace(/\//g,'-'),opp=(LIVE.opp||'').trim();
    const ts=Date.now(),gameId=[date,opp,ts].join('_').replace(/\//g,'-');
    const bSum={},pSum={},fSum={},allSubs=[],oppSummary=[];
    let ourRuns=0,oppRuns=0,oppHits=0,oppOuts=0;
    LIVE.innings.forEach(x=>{
      oppRuns+=+x.oppRuns||0;
      const oList=(x.oppLogs||[]).map(o=>{oppHits+=o.H||0;oppOuts+=o.outs||0;return o.label});
      if(oList.length||x.oppRuns>0)oppSummary.push(`第${x.inn}局(${x.oppRuns||0}分)：${oList.join('、')||'無'}`);
      (x.subs||[]).forEach(sb=>allSubs.push(`第 ${x.inn} 局：${sb.inPlayer} 換下 ${sb.outPlayer}${sb.pos?'（'+sb.pos+'）':''}`));
      x.batLogs.forEach(b=>{
        ourRuns+=+b.rbi||0;
        const o=bSum[b.player]??={player:b.player,date,opp,gameId,AB:0,H:0,D2:0,D3:0,HR:0,RBI:0,BB:0,SO:0,SF:0};
        ['AB','H','D2','D3','HR','RBI','BB','SO','SF'].forEach(k=>o[k]+=b[k]||0);
      });
      [...(x.pitLogs||[]),x.pit].forEach(pt=>{
        const tot=(+pt.strikes||0)+(+pt.balls||0)+(+pt.fouls||0);
        if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.uer>0||pt.bb>0||pt.so>0||pt.res)){
          const o=pSum[pt.pitcher]??={player:pt.pitcher,date,opp,gameId,outs:0,pitches:0,strikes:0,balls:0,er:0,uer:0,bb:0,so:0,res:''};
          o.outs+=+pt.outs||0;o.pitches+=tot;o.strikes+=+pt.strikes||0;o.balls+=+pt.balls||0;
          o.er+=+pt.er||0;o.uer+=+pt.uer||0;o.bb+=+pt.bb||0;o.so+=+pt.so||0;
          if(pt.res)o.res=pt.res;
        }
      });
      x.fldLogs.forEach(f=>{
        const o=fSum[f.player]??={player:f.player,date,opp,gameId,pos:f.pos||'',PO:0,A:0,E:0};
        o.PO+=f.PO||0;o.A+=f.A||0;o.E+=f.E||0;
        if(f.pos)o.pos=f.pos;
      });
    });
    const bList=Object.values(bSum),pList=Object.values(pSum),fList=Object.values(fSum);
    if(!bList.length&&!pList.length&&!fList.length&&!allSubs.length&&!oppSummary.length)return log('目前還沒有任何紀錄可以匯入');
    if(!confirm(`確定要匯入這場共 ${LIVE.innings.length} 局的數據？（我方 ${ourRuns} 分：對手 ${oppRuns} 分）`))return;
    const batch=writeBatch(db);
    bList.forEach((o,i)=>batch.set(doc(db,'games',[gameId,o.player,i].join('_')),o));
    pList.forEach((o,i)=>{
      const ipVal=parseFloat(outs2ip(o.outs))||0;
      batch.set(doc(db,'pitching_stats',[gameId,o.player,i].join('_')),{...o,ip:ipVal,era:calcEra(o.er,o.outs),ts:serverTimestamp()});
    });
    fList.forEach((o,i)=>batch.set(doc(db,'fielding_stats',[gameId,o.player,i].join('_')),{...o,ts:serverTimestamp()}));
    const batAB=bList.reduce((s,x)=>s+x.AB,0),batH=bList.reduce((s,x)=>s+x.H,0),batR=bList.reduce((s,x)=>s+x.RBI,0);
    const pitOuts=pList.reduce((s,x)=>s+x.outs,0),pitPitches=pList.reduce((s,x)=>s+x.pitches,0),pitER=pList.reduce((s,x)=>s+x.er,0);
    const fldPO=fList.reduce((s,x)=>s+x.PO,0),fldA=fList.reduce((s,x)=>s+x.A,0),fldE=fList.reduce((s,x)=>s+x.E,0),fldTC=fldPO+fldA+fldE;
    batch.set(doc(db,'game_summaries',gameId),{
      date,opp,inningsCount:LIVE.innings.length,starters:LIVE.starters||[],subs:allSubs,
      ourRuns,oppRuns,oppHits,oppOuts,oppSummary,
      batAB,batH,batR,pitOuts,pitPitches,pitER,fldPO,fldA,fldE,fldTC,
      batRows:bList,pitRows:pList,fldRows:fList,ts:serverTimestamp()
    });
    await batch.commit();
    localStorage.removeItem('bb_live_draft');
    LIVE=null;GAME_VIEW=gameId;ONLY_THIS_GAME=false;EDIT_GSUM=false;tab='stats';
    log('已匯入整場比賽、對手攻守與個人各項數據！');render()},
  gview(d){GAME_VIEW=d.v||null;if(!GAME_VIEW){ONLY_THIS_GAME=false;EDIT_GSUM=false}paint()},
  gfilter(){ONLY_THIS_GAME=!ONLY_THIS_GAME;paint()},
  gedit_sum(){EDIT_GSUM=!EDIT_GSUM;paint()},
  async gsave_sum(d){
    if(P?.role!=='coach')return log('只有教練可以修改整場總覽');
    const date=$('#egs_d')?.value.replace(/\//g,'-')||today();
    const opp=$('#egs_o')?.value.trim()||'';
    const inningsCount=Math.max(1,+($('#egs_i')?.value||1));
    const ourRuns=Math.max(0,+($('#egs_ur')?.value||0));
    const oppRuns=Math.max(0,+($('#egs_or')?.value||0));
    await updateDoc(doc(db,'game_summaries',d.id),{date,opp,inningsCount,ourRuns,oppRuns,batR:ourRuns});
    EDIT_GSUM=false;log('已更新整場比賽總覽');render()},
  async greport(d){
    const gm=C?.gameSummaries?.find(x=>x.id===d.id);
    if(!gm)return;
    try{await navigator.clipboard.writeText(formatGameReport(gm));log('已複製該場賽後戰報')}
    catch{log('無法複製，請確認瀏覽器允許剪貼簿')}},
  async gsumdel(d){
    if(P?.role!=='coach')return log('只有教練可以刪除整場紀錄');
    if(!confirm('確定要刪除這整場比賽？（將一併刪除該場匯入的打擊、投手與守備明細）'))return;
    const batch=writeBatch(db);
    batch.delete(doc(db,'game_summaries',d.id));
    for(const colName of ['games','pitching_stats','fielding_stats']){
      try{
        const snap=await getDocs(query(collection(db,colName),where('gameId','==',d.id)));
        snap.docs.forEach(x=>batch.delete(x.ref));
      }catch{}
    }
    await batch.commit();
    if(GAME_VIEW===d.id){GAME_VIEW=null;ONLY_THIS_GAME=false;EDIT_GSUM=false}
    log('已刪除整場與關聯明細紀錄');render()},

  /* ---------- 守備測驗、出題／AI生成與練球備忘 ---------- */
  qz_pick(d){
    if(QUIZ_ANS!==null||!QUIZ_BANK.length)return;
    const idx=Math.min(QUIZ_IDX,QUIZ_BANK.length-1);
    const q=QUIZ_BANK[idx];
    const chosen=+d.v;
    QUIZ_ANS=chosen;
    QUIZ_RECORDS.push({
      q:q.q,
      chosenTxt:q.opts?.[chosen]||'未作答',
      rightTxt:q.opts?.[q.ans]||'—',
      correct:chosen===q.ans,
      exp:q.exp||''
    });
    paint()},
  qz_next(){
    if(QUIZ_ANS===null)return;
    QUIZ_ANS=null;
    if(QUIZ_IDX+1>=QUIZ_BANK.length){QUIZ_DONE=true}
    else{QUIZ_IDX++}
    paint()},
  qz_finish(){
    if(!QUIZ_RECORDS.length)return log('至少作答一題後再看成績');
    QUIZ_ANS=null;QUIZ_DONE=true;paint()},
  qz_restart(){
    QUIZ_IDX=0;QUIZ_ANS=null;QUIZ_DONE=false;QUIZ_RECORDS=[];paint()},
  async qz_ai_gen(){
    if(P?.role!=='coach')return log('只有教練可以生成新題目');
    const tpl=GEN_TEMPLATES[GEN_PTR%GEN_TEMPLATES.length];
    GEN_PTR++;
    const newQ={
      id:'qq_ai_'+Date.now(),
      q:tpl.q,
      opts:[...tpl.opts],
      ans:tpl.ans,
      exp:tpl.exp,
      ts:serverTimestamp()
    };
    await setDoc(doc(db,'quiz_questions',newQ.id),newQ);
    QUIZ_BANK.push(newQ);
    log('已自動生成並加入一題新測驗題目！');render()},
  async qq_add(){
    if(P?.role!=='coach')return log('只有教練可以新增題目');
    const q=$('#qq_q')?.value.trim();
    const o0=$('#qq_o0')?.value.trim(),o1=$('#qq_o1')?.value.trim(),o2=$('#qq_o2')?.value.trim();
    if(!q||!o0||!o1||!o2)return log('請填寫題目與 A、B、C 三個選項');
    const ans=+($('#qq_ans')?.value||0);
    const exp=$('#qq_exp')?.value.trim()||'';
    const id='qq_'+Date.now();
    await setDoc(doc(db,'quiz_questions',id),{q,opts:[o0,o1,o2],ans,exp,ts:serverTimestamp()});
    log('已新增測驗題目');render()},
  qq_edit(d){QUIZ_EDIT_ID=d.id;paint()},
  qq_cancel(){QUIZ_EDIT_ID=null;paint()},
  async qq_save(d){
    if(P?.role!=='coach')return log('只有教練可以修改題目');
    const q=$('#eqq_q')?.value.trim();
    const o0=$('#eqq_o0')?.value.trim(),o1=$('#eqq_o1')?.value.trim(),o2=$('#eqq_o2')?.value.trim();
    if(!q||!o0||!o1||!o2)return log('題目與三個選項不能為空');
    const ans=+($('#eqq_ans')?.value||0);
    const exp=$('#eqq_exp')?.value.trim()||'';
    await setDoc(doc(db,'quiz_questions',d.id),{q,opts:[o0,o1,o2],ans,exp,ts:serverTimestamp()});
    QUIZ_EDIT_ID=null;log('已儲存修改的題目');render()},
  async qq_del(d){
    if(P?.role!=='coach')return log('只有教練可以刪除題目');
    if(!confirm('確定要刪除這題測驗題目？'))return;
    await deleteDoc(doc(db,'quiz_questions',d.id));
    QUIZ_BANK=QUIZ_BANK.filter(x=>x.id!==d.id);
    if(QUIZ_IDX>=QUIZ_BANK.length)QUIZ_IDX=0;
    log('已刪除題目');render()},
  async nt_add(){
    if(P?.role!=='coach')return log('只有教練可以新增備忘');
    const title=$('#nt_title').value.trim(),body=$('#nt_body').value.trim();
    if(!title&&!body)return log('請輸入標題或內容');
    await setDoc(doc(db,'team_notes','nt_'+Date.now()),{date:today(),title:title||'隊務提醒',body,ts:serverTimestamp()});
    log('已新增練球備忘');render()},
  async nt_del(d){
    if(P?.role!=='coach')return log('只有教練可以刪除備忘');
    await deleteDoc(doc(db,'team_notes',d.id));
    log('已刪除備忘');render()},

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
  async fadd(){
    if(P?.role!=='coach')return log('只有教練可以新增守備數據');
    const player=$('#fn').value.trim(),date=$('#fd').value.replace(/\//g,'-'),opp=$('#fo').value.trim(),pos=$('#fpos').value.trim();
    if(!player||!date)return log('請填寫球員姓名與日期');
    const PO=+$('#fpo').value||0,A=+$('#fa').value||0,E=+$('#fe').value||0;
    await setDoc(doc(db,'fielding_stats',[date,player,Date.now()].join('_').replace(/\//g,'-')),{player,date,opp,pos,PO,A,E,ts:serverTimestamp()});
    log('已新增守備紀錄');render()},
  fedit(d){EF_ID=d.id;paint()},
  fcancel(){EF_ID=null;paint()},
  async fsave(d){
    if(P?.role!=='coach')return log('只有教練可以修改守備數據');
    const player=$('#ef_p').value.trim(),date=$('#ef_d').value.replace(/\//g,'-'),opp=$('#ef_o').value.trim(),pos=$('#ef_pos').value.trim();
    if(!player||!date)return log('請填寫球員姓名與日期');
    const PO=+$('#ef_po').value||0,A=+$('#ef_a').value||0,E=+$('#ef_e').value||0;
    await updateDoc(doc(db,'fielding_stats',d.id),{player,date,opp,pos,PO,A,E});
    EF_ID=null;log('已儲存修改的守備紀錄');render()},
  async fdel(d){
    if(P?.role!=='coach')return log('只有教練可以刪除守備數據');
    if(!confirm('確定要刪除這筆守備紀錄？'))return;
    await deleteDoc(doc(db,'fielding_stats',d.id));
    if(EF_ID===d.id)EF_ID=null;
    log('已刪除守備紀錄');render()},

  async template(){
    const [us,rp]=await Promise.all([safeGet('users'),safeGet('roster_players')]);
    const names=new Set([
      ...(us?.docs||[]).map(x=>x.data()).filter(u=>u.status==='active'&&u.name).map(u=>u.name),
      ...(rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).map(p=>p.name)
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
    if(pp&&LIVE){
      LIVE.pitchCaps[pp.name]=pp.pitchCap||DEFAULT_PITCH_CAP;
      saveLiveDraft();
    }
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
  if(e.target.id==='att_from'){ATT_FROM=e.target.value;paint()}
  if(e.target.id==='att_to'){ATT_TO=e.target.value;paint()}
  if(e.target.id==='pfrom'){PF=e.target.value;paint()}
  if(e.target.id==='pto'){PT=e.target.value;paint()}
  if(e.target.id==='ptarget'){PTARGET=e.target.value;paint()}
  if(LIVE){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    if(e.target.id==='lv_date'){LIVE.date=e.target.value;saveLiveDraft()}
    if(e.target.id==='lv_b_player'){LIVE.curBat.player=e.target.value;saveLiveDraft()}
    if(e.target.id==='lv_p_player'&&cur){cur.pit.pitcher=e.target.value;saveLiveDraft();paint()}
    if(e.target.id==='lv_p_res'&&cur){cur.pit.res=e.target.value;saveLiveDraft()}
    if(e.target.id==='lv_p_outs'&&cur){cur.pit.outs=+e.target.value||0;saveLiveDraft()}
    if(e.target.id==='lv_f_player'){LIVE.curFld.player=e.target.value;saveLiveDraft()}
    if(e.target.id==='lv_f_pos'){
      LIVE.curFld.pos=e.target.value;
      if(e.target.value&&LIVE.posMap[e.target.value]){
        LIVE.curFld.player=LIVE.posMap[e.target.value];
        saveLiveDraft();paint();
      }else saveLiveDraft();
    }
  }
});
document.addEventListener('input',e=>{
  if(e.target.id==='op'&&C)C.opp=e.target.value;
  if(e.target.id==='lu_pcap'&&C?.pos?.P){
    const p=who(C.pos.P);
    if(p)p.pitchCap=Math.max(15,Math.min(200,+e.target.value||DEFAULT_PITCH_CAP));
  }
  if(['pip','per'].includes(e.target.id)&&$('#pera')){
    const o=ip2outs($('#pip')?.value),er=+$('#per')?.value||0;
    $('#pera').textContent='ERA '+calcEra(er,o);
  }
  if(LIVE){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    if(e.target.id==='lv_opp'){LIVE.opp=e.target.value;saveLiveDraft()}
    if(e.target.id==='lv_pcap_player'&&cur){
      const pName=cur.pit.pitcher;
      if(pName){
        LIVE.pitchCaps[pName]=Math.max(15,Math.min(200,+e.target.value||DEFAULT_PITCH_CAP));
        saveLiveDraft();
        paint();
      }
    }
    if(e.target.id==='lv_b_rbi'){LIVE.curBat.rbi=+e.target.value||0;saveLiveDraft()}
    if(e.target.id==='lv_opp_runs'&&cur){cur.oppRuns=+e.target.value||0;saveLiveDraft()}
    if(e.target.id==='lv_p_er'&&cur){cur.pit.er=+e.target.value||0;saveLiveDraft()}
    if(e.target.id==='lv_p_uer'&&cur){cur.pit.uer=+e.target.value||0;saveLiveDraft()}
    if(e.target.id==='lv_p_bb'&&cur){cur.pit.bb=+e.target.value||0;saveLiveDraft()}
    if(e.target.id==='lv_p_so'&&cur){cur.pit.so=+e.target.value||0;saveLiveDraft()}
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