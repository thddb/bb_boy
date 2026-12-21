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
let EP_ID=null,EG_ID=null,EF_ID=null,EN_ID=null;
let LIVE=null,PBP_SCOPE='inn',PBP_FILTER='all';
let ATT_FROM=shiftDays(today(),-30),ATT_TO=today();
let URL_CI=(()=>{const p=new URLSearchParams(location.search);return p.get('ci_code')?{date:p.get('ci_date')||today(),code:p.get('ci_code')}:null})();
const genCode=()=>{const s='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';let o='';for(let i=0;i<5;i++)o+=s[Math.floor(Math.random()*s.length)];return o};
const genPbpId=()=>'pbp_'+Date.now()+'_'+Math.random().toString(36).slice(2,7);
const timeToMin=hmStr=>{if(!hmStr||!hmStr.includes(':'))return null;const [h,m]=hmStr.split(':').map(Number);return h*60+m};
const nowHm=()=>{const d=new Date();return pad(d.getHours())+':'+pad(d.getMinutes())};

let QUIZ_BANK=[
  {id:'q1',q:'無人出局一壘有人，右外野深遠安打，游擊手（SS）與二壘手（2B）的轉傳分工原則為何？',opts:['游擊手負責外野轉傳（Cutoff），二壘手補位二壘壘包','二壘手跑向右外野轉傳，游擊手守在三壘','兩人同時衝向外野接球，三壘手補二壘'],ans:0,exp:'右外野方向深遠安打通常由游擊手擔任第一線 Cutoff 對準三壘或本壘，二壘手負責看管二壘壘包。'},
  {id:'q2',q:'一出局一、三壘有人，打者擊出二壘方向滾地球（雙殺機會），游擊手與一壘手的第一時間動作是？',opts:['游擊手快速踩二壘轉傳一壘，三壘手注意三壘跑者動向','二壘手直接傳本壘，游擊手原地不動','一壘手離開壘包去幫二壘手接球'],ans:0,exp:'一出局拚雙殺優先抓二壘再轉傳一壘結束半局；三壘手需同時牽制三壘跑者避免提前起跑。'},
  {id:'q3',q:'無人出局二壘有人，打者擺出短打姿勢點向三壘方向，三壘手衝前處理時誰要補三壘？',opts:['游擊手（SS）補位三壘','左外野手衝進來補三壘','捕手跑去補三壘'],ans:0,exp:'三壘手趨前處理短打時，游擊手必須第一時間移動補位三壘，防止二壘跑者趁隙上三壘。'},
  {id:'q4',q:'一壘有人、投手牽制一壘暴傳球滾向界外區，誰應該第一時間在一壘後方補位？',opts:['右外野手（RF）','中外野手（CF）','三壘手（3B）'],ans:0,exp:'投球或牽制往一壘方向時，右外野手每一球都應向一壘後方移動補位。'},
  {id:'q5',q:'兩出局滿壘、兩好三壞滿球數，打者擊出內野滾地球，守備方最穩當的選擇是？',opts:['傳向最近且有封殺狀態的壘包（如二壘或一壘）抓第三個出局數','一定要傳本壘觸殺跑者','等跑者跑過再傳三壘'],ans:0,exp:'兩出局滿壘所有跑者皆為強迫進壘（Force Play），傳向最近且最穩的封殺壘包即可結束該局。'},
  {id:'q6',q:'無人出局一壘有人，左外野前落地安打，一壘跑者積極衝向三壘時，左外野手回傳目標應對準？',opts:['三壘轉傳手（三壘手／游擊手對準三壘壘包）','直接高拋傳向一壘','傳給二壘手慢慢處理'],ans:0,exp:'左外野前安打應壓低球路對準三壘轉傳線，阻止跑者多推進一個壘包。'}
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

function buildPlayerSelect(id,rosterNames,numMap,selectedVal='',extraClass=''){
  const opts=rosterNames.map(n=>`<option value="${esc(n)}"${n===selectedVal?' selected':''}>${numMap[n]?'#'+esc(numMap[n])+' ':''}${esc(n)}</option>`);
  if(selectedVal&&!rosterNames.includes(selectedVal)){
    opts.unshift(`<option value="${esc(selectedVal)}" selected>${esc(selectedVal)}（舊資料）</option>`);
  }
  return `<select id="${id}"${extraClass?` class="${extraClass}"`:''}>${opts.join('')}</select>`;
}
const handTag=h=>h==='L'?'左':h==='R'?'右':h==='S'?'兩':'?';

function baseDiamondSvg(b={},size=56){
  const f1=b[1]?'#1F3A5F':'none',f2=b[2]?'#1F3A5F':'none',f3=b[3]?'#1F3A5F':'none';
  const stroke='var(--fg)';
  return `<svg viewBox="0 0 64 44" width="${size}" height="${Math.round(size*44/64)}" aria-label="壘包狀態" style="flex:0 0 auto">`+
    `<polygon points="32,4 48,16 32,28 16,16" fill="${f2}" stroke="${stroke}" stroke-width="2"/>`+
    `<polygon points="48,16 60,25 48,34 36,25" fill="${f1}" stroke="${stroke}" stroke-width="2"/>`+
    `<polygon points="16,16 28,25 16,34 4,25" fill="${f3}" stroke="${stroke}" stroke-width="2"/>`+
    `</svg>`;
}
function countDots(bCount,sCount,oCount){
  const dot=(on,col)=>`<span style="display:inline-block;width:8px;height:8px;border-radius:50%;border:1px solid var(--fg);background:${on?col:'transparent'}"></span>`;
  return `<div style="display:flex;flex-direction:column;gap:2px;font-size:11px;line-height:1">`+
    `<div style="display:flex;align-items:center;gap:3px"><span class="d">B</span>${[0,1,2].map(i=>dot(i<bCount,'#2E9E5B')).join('')}</div>`+
    `<div style="display:flex;align-items:center;gap:3px"><span class="d">S</span>${[0,1].map(i=>dot(i<sCount,'#E0A800')).join('')}</div>`+
    `<div style="display:flex;align-items:center;gap:3px"><span class="d">O</span>${[0,1].map(i=>dot(i<oCount,'#D9534F')).join('')}</div>`+
    `</div>`;
}
function advanceBasesOnPlay(bases,code,outsBefore,rbiInput=0){
  let b={1:!!bases?.[1],2:!!bases?.[2],3:!!bases?.[3]};
  let runs=0,outsAdd=0;
  if(code==='1B'){if(b[3])runs++;b={1:true,2:b[1],3:b[2]}}
  else if(code==='2B'){if(b[3])runs++;if(b[2])runs++;b={1:false,2:true,3:b[1]}}
  else if(code==='3B'){if(b[3])runs++;if(b[2])runs++;if(b[1])runs++;b={1:false,2:false,3:true}}
  else if(code==='HR'){runs=1+(b[3]?1:0)+(b[2]?1:0)+(b[1]?1:0);b={1:false,2:false,3:false}}
  else if(code==='BB'){if(b[1]&&b[2]&&b[3])runs++;const n2=b[1]||b[2];const n3=(b[1]&&b[2])||b[3];b={1:true,2:n2,3:n3}}
  else if(code==='SF'){if(b[3])runs++;b={1:b[1],2:b[2],3:false};outsAdd=1}
  else if(code==='SO'||code==='FO'||code==='GO'){outsAdd=1}
  else if(code==='DP'){outsAdd=2;b={1:false,2:false,3:false}}
  else if(code==='E'){b={1:true,2:b[2],3:b[3]}}
  const finalRuns=rbiInput>0?rbiInput:runs;
  const nextOuts=outsBefore+outsAdd;
  if(nextOuts>=3)b={1:false,2:false,3:false};
  return {nextBases:b,runs:finalRuns,outsAdd,nextOuts:nextOuts%3,halfCleared:nextOuts>=3};
}

function newLiveState(players=[]){
  return {
    date:today(),opp:'',curInn:1,
    bases:{1:false,2:false,3:false},outs:0,ourRuns:0,oppRuns:0,
    starters:[],batOrder:[],batIdx:0,pitchCaps:{},posMap:{},
    innings:[{inn:1,subs:[],batLogs:[],oppLogs:[],events:[],timeline:[],oppRuns:0,pitLogs:[],pit:{pitcher:players[0]||'',strikes:0,balls:0,fouls:0,outs:0,er:0,uer:0,bb:0,so:0,res:''},fldLogs:[]}],
    curBat:{player:players[0]||'',pitches:[],rbi:0,oppPitName:'',oppPitNum:'',oppPitHand:'R'},
    curOpp:{name:'',num:'',hand:'R'},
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
          const old=map.get(sb.outPlayer);map.delete(sb.outPlayer);
          if(sb.inPlayer)map.set(sb.inPlayer,{player:sb.inPlayer,pos:sb.pos||old.pos,order:old.order});
        }else if(sb.inPlayer)map.set(sb.inPlayer,{player:sb.inPlayer,pos:sb.pos||'',order:''});
      });
    }
  });
  const list=[...map.values()].map(x=>x.player).filter(Boolean);
  return list.length?list:fallbackNames;
}
function syncBatOrderFromStarters(L){
  const ordered=(L.starters||[]).filter(s=>s.order).sort((a,b)=>+a.order-+b.order).map(s=>s.player).filter(Boolean);
  L.batOrder=ordered.length?ordered:(L.starters||[]).map(s=>s.player).filter(Boolean);
  if(!L.batOrder.length){L.batIdx=0;return}
  const ix=L.batOrder.indexOf(L.curBat?.player);
  L.batIdx=ix>=0?ix:0;
  L.curBat.player=L.batOrder[L.batIdx];
}
function removePbpById(innObj,pbpId){
  if(!innObj||!pbpId)return;
  innObj.timeline=(innObj.timeline||[]).filter(it=>it.id!==pbpId);
}
function formatGameReport(gm){
  const date=gm.date||today(),opp=gm.opp||'對手',inns=gm.inningsCount||1;
  const ourR=gm.ourRuns??gm.batR??0,oppR=gm.oppRuns??0;
  const resTag=ourR>oppR?'勝':ourR<oppR?'敗':'和';
  const lines=[
    '【中正大學棒球隊・賽後戰報】',
    `日期：${date}｜對手：${opp}`,
    `比數：我方 ${ourR} ： ${oppR} 對手（${resTag}・打滿 ${inns} 局）`,
    `團隊數據：打擊 ${gm.batH||0} 安打 / ${gm.batAB||0} 打數、守備失誤 ${gm.fldE||0} 次、投手群總用球 ${gm.pitPitches||0} 球`
  ];
  const topBats=(gm.batRows||[]).filter(b=>b.H>0||b.RBI>0).sort((a,b)=>(b.H+b.RBI)-(a.H+a.RBI)).slice(0,3);
  if(topBats.length)lines.push(`打擊亮點：${topBats.map(b=>`${b.player}(${b.AB}AB ${b.H}H${b.HR?' '+b.HR+'HR':''}${b.RBI?' '+b.RBI+'RBI':''})`).join('、')}`);
  const pits=gm.pitRows||[];
  if(pits.length)lines.push(`投手群：${pits.map(p=>`${p.player}(${outs2ip(p.outs)}局 ${p.pitches}球 ${p.so}K ${p.er}ER)`).join('、')}`);
  if((gm.subs||[]).length)lines.push(`換人調度：${gm.subs.join('；')}`);
  if((gm.events||[]).length)lines.push(`半局事件：${gm.events.slice(0,10).join('；')}`);
  return lines.join('\n');
}

const FIELD=`<svg viewBox="0 0 480 450" aria-hidden="true"><path d="M240 440 L18 218 A314 314 0 0 1 462 218 Z" fill="#3E8E5A"/><path d="M240 440 L120 320 A170 170 0 0 1 360 320 Z" fill="#C9935E"/><polygon points="240,410 315,335 240,260 165,335" fill="#3E8E5A"/><line x1="240" y1="440" x2="18" y2="218" stroke="#fff" stroke-width="2"/><line x1="240" y1="440" x2="462" y2="218" stroke="#fff" stroke-width="2"/><circle cx="240" cy="335" r="16" fill="#C9935E"/>${[[240,410],[315,335],[240,260],[165,335]].map(([x,y])=>`<rect x="${x-6}" y="${y-6}" width="12" height="12" fill="#fff" transform="rotate(45 ${x} ${y})"/>`).join('')}</svg>`;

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
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(name)}的${lab}趨勢">${grid}<polyline fill="none" stroke="var(--pri)" stroke-width="3" stroke-linejoin="round" points="${pts.map((p,i)=>X(i).toFixed(1)+','+Y(p.v).toFixed(1)).join(' ')}"/>${dots}<text x="${X(n)}" y="${Y(last.v)-10}" font-size="12" font-weight="700" fill="var(--fg)" text-anchor="end">${fmtVal(last.v)}</text><text x="${l}" y="${H-8}" font-size="11" fill="var(--dim)">${md(pts[0].d)}</text><text x="${W-r}" y="${H-8}" font-size="11" fill="var(--dim)" text-anchor="end">${md(last.d)}</text></svg>`;
}

const who=id=>C.pl.find(p=>p.id===id);
function setPos(k,id){
  C.pos[k]=id;
  if(k==='P'){if(!C.pos.DH&&!C.order.includes('P'))C.order.push('P')}
  else if(!C.order.includes(k)){
    if(k==='DH'&&C.order.includes('P'))C.order[C.order.indexOf('P')]='DH';
    else C.order.push(k);
  }
}
function lineupLines(){
  const L=C,o=L.order.map((k,i)=>{const p=who(L.pos[k]);return `${i+1}. ${p.num?'#'+p.num+' ':''}${p.name} ${k}`});
  if(L.pos.P&&!L.order.includes('P')){const p=who(L.pos.P);o.push(`P  ${p.num?'#'+p.num+' ':''}${p.name}`)}
  return [`${md(LD)}${L.opp.trim()?' vs '+L.opp.trim():''}・先發陣容`,...o];
}

const V={
checkin:{
  async load(){
    const d=today();
    const [sessSnap,mineSnap,usSnap,rpSnap,allSessSnap,allAttSnap]=await Promise.all([
      getDoc(doc(db,'practice_sessions',d)).catch(()=>null),
      getDoc(doc(db,'attendance',d+'_'+U.uid)).catch(()=>null),
      safeGet('users'),safeGet('roster_players'),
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
    const list=P.role==='coach'?allAtt.filter(a=>a.date===d).map(a=>({...a,num:num[a.name]||'',t:a.ts?.toDate?.()})).sort((a,b)=>(a.t||0)-(b.t||0)):null;
    return {d,session,mine,list,activeUsers,num,sessions,allAtt};
  },
  html({d,session,mine,list,activeUsers,sessions,allAtt}){
    const isCo=P?.role==='coach';
    const preCode=URL_CI&&URL_CI.date===d?URL_CI.code:'';
    const nowM=timeToMin(nowHm()),startM=session?timeToMin(session.startTime):null,endM=session?timeToMin(session.endTime):null;
    const isEnded=session&&endM!==null&&nowM>endM,isLateNow=session&&startM!==null&&nowM>startM&&!isEnded;

    let playerCard=`<section class="card" style="flex:1 1 340px;max-width:520px" aria-label="簽到"><p class="d">${md(d)}（${wd(d)}）｜現在時間 ${nowHm()}</p><h2 style="font-size:22px">${esc(P.name)}${P.num?` <span class="d" style="font-weight:400">#${esc(P.num)}</span>`:''}</h2>`;
    if(!session){
      playerCard+=`<p class="ok" style="background:var(--bg);color:var(--dim);border:1px solid var(--line)">今日未設定練球，不需簽到。</p><div class="bar"><button class="btn pri" data-a="tab" data-v="stats">直接去看數據</button><button class="btn sm" data-a="tab" data-v="prep">去備忘／測驗</button></div>`;
    }else if(mine){
      const stTxt=mine.status==='leave'?`已請假（理由：${esc(mine.reason||'未填')}）`:mine.status==='late'?`已簽到・遲到（${mine.lateMin?`遲到 ${mine.lateMin} 分鐘`:'超過集合時間'}）`:'已準時簽到';
      const cls=mine.status==='late'?'tag w':'ok';
      playerCard+=`<p class="${cls}">${stTxt}${mine.ts?.toDate?' '+hm(mine.ts.toDate()):''}</p><p class="d s">今日練球時間：${esc(session.startTime||'未設')} ～ ${esc(session.endTime||'未設')}</p>`;
    }else{
      playerCard+=`<p class="s"><strong>今日練球：</strong>集合 <strong>${esc(session.startTime||'—')}</strong> ｜ 結束 <strong>${esc(session.endTime||'—')}</strong></p>`;
      if(isEnded)playerCard+=`<p class="tag w">已超過練習結束時間，無法再簽到（若未請假將記為無故缺席）</p>`;
      else{
        if(isLateNow)playerCard+=`<p class="tag w">已超過集合時間，現在簽到將標記為「遲到」</p>`;
        if(session.requireCode)playerCard+=`<label style="display:flex;flex-direction:column;gap:4px">現場簽到碼（或掃 QR Code 自動帶入）<input id="ci_code" placeholder="輸入 5 碼簽到碼" value="${esc(preCode)}" style="text-transform:uppercase;letter-spacing:2px;font-weight:700"></label>`;
        playerCard+=`<button class="btn pri big" data-a="ci">${isLateNow?'補簽到（遲到）':'現場簽到'}</button>`;
      }
      playerCard+=`<hr style="border:0;border-top:1px solid var(--line);width:100%"><h3 style="margin:0">無法到場？點此請假</h3><div class="bar"><input id="lv_reason" placeholder="請假理由（如：上課、身體不適）" style="flex:1;min-width:180px"><button class="btn sm" data-a="ci_leave">送出請假</button></div>`;
    }
    playerCard+='</section>';

    let coachToday='',coachSetup='',coachSummary='';
    if(isCo){
      const qrUrl=session?.code?`${location.origin}${location.pathname}?ci_date=${encodeURIComponent(d)}&ci_code=${encodeURIComponent(session.code)}`:'';
      const qrImg=qrUrl?`https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(qrUrl)}`:'';
      coachSetup=`<section class="card" style="flex:1 1 360px" aria-label="教練設定練球日與簽到碼"><h2>設定練球日與現場驗證</h2><div class="bar"><label class="s">日期<input id="ps_date" type="date" value="${d}"></label><label class="s">集合時間<input id="ps_start" type="time" value="${esc(session?.startTime||'06:00')}"></label><label class="s">結束時間<input id="ps_end" type="time" value="${esc(session?.endTime||'08:30')}"></label></div><label class="s" style="cursor:pointer"><input type="checkbox" id="ps_req"${session?.requireCode!==false?' checked':''}> 需輸入現場簽到碼／掃 QR Code 才可簽到</label><div class="bar"><button class="btn pri sm" data-a="ps_save">儲存／開啟該日點名</button><button class="btn acc sm" data-a="ps_gen">產生新簽到碼 & QR Code</button>${session?`<button class="btn sm" data-a="ps_del" data-id="${d}">取消今日練球</button>`:''}</div>${session?.code?`<div class="bar" style="align-items:center;margin-top:8px;padding:10px;border:1px solid var(--line);border-radius:10px"><img src="${qrImg}" alt="今日簽到 QR Code" width="120" height="120" style="border-radius:8px;background:#fff;padding:4px"><div><p class="d s">現場簽到碼：</p><p style="font-size:28px;font-weight:800;letter-spacing:3px;color:var(--pri)">${esc(session.code)}</p><p class="d s">隊員掃 QR Code 會自動帶入此亂碼</p></div></div>`:''}</section>`;
      const todayList=(list||[]).map(r=>{
        const badge=r.status==='leave'?`<span class="tag">請假：${esc(r.reason||'')}</span>`:r.status==='late'?`<span class="tag w">遲到 ${r.lateMin||''}分</span>`:'<span class="tag">準時</span>';
        return `<li><span class="d">${r.num?'#'+esc(r.num):''}</span><span>${esc(r.name)}</span>${badge}<span class="d num">${r.t?hm(r.t):''}</span></li>`;
      }).join('');
      coachToday=`<section class="card" style="flex:2 1 320px" aria-label="今日點名狀況"><div class="row"><h2>今日點名明細</h2><span class="d">${(list||[]).length} 筆紀錄</span></div>${(list||[]).length?`<ul class="list">${todayList}</ul>`:'<p class="empty">今日還沒有人簽到或請假。</p>'}</section>`;
      const inRangeSess=sessions.filter(s=>s.date>=ATT_FROM&&s.date<=ATT_TO);
      const sumRows=activeUsers.map(u=>{
        let onTime=0,late=0,leave=0,absent=0;const leaveDetails=[];
        inRangeSess.forEach(s=>{
          const rec=allAtt.find(a=>a.date===s.date&&a.uid===u.id);
          if(rec){if(rec.status==='leave'){leave++;leaveDetails.push(`${md(s.date)}(${rec.reason||'請假'})`)}else if(rec.status==='late')late++;else onTime++;}
          else{const ended=s.date<d||(s.date===d&&timeToMin(s.endTime)!==null&&nowM>timeToMin(s.endTime));if(ended)absent++}
        });
        return `<tr><td class="l d">${u.num?'#'+esc(u.num):''}</td><td class="l">${esc(u.name)}</td><td>${onTime}</td><td style="${late?'color:var(--warn-fg);font-weight:700':''}">${late}</td><td>${leave}${leaveDetails.length?`<div class="d s">${esc(leaveDetails.join('、'))}</div>`:''}</td><td style="${absent?'color:var(--acc);font-weight:700':''}">${absent}</td></tr>`;
      }).join('');
      coachSummary=`<section class="card" aria-label="出缺席統整表"><div class="row"><h2>出缺席統整表（區間內共 ${inRangeSess.length} 次練球）</h2><div class="bar"><label class="s">起<input id="att_from" type="date" value="${ATT_FROM}"></label><label class="s">迄<input id="att_to" type="date" value="${ATT_TO}"></label></div></div>${inRangeSess.length?`<div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">球員</th><th>準時</th><th>遲到</th><th>有請假（含理由）</th><th>無故缺席</th></tr></thead><tbody>${sumRows}</tbody></table></div>`:'<p class="empty">這個日期區間還沒有設定過練球日。</p>'}</section>`;
    }
    return `<div style="display:flex;flex-direction:column;gap:20px"><div class="cols">${playerCard}${coachSetup}</div>${coachToday}${coachSummary}</div>`;
  }
},

roster:{
  async load(){
    const [s,rp]=await Promise.all([safeGet('users'),safeGet('roster_players')]);
    const users=(s?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((x,y)=>(x.status=='pending'?0:1)-(y.status=='pending'?0:1)||zh(x.name,y.name));
    const players=(rp?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((x,y)=>zh(x.name,y.name));
    return {users,players};
  },
  html({users,players}){
    const isCo=P?.role==='coach';
    const b=(act,id,t)=>`<button class="btn sm" data-a="${act}" data-id="${id}">${t}</button>`;
    const rows=users.map(u=>{
      if(EDIT===u.id)return `<tr><td colspan="6" class="ed"><div class="bar" style="margin-bottom:8px"><strong>${esc(u.name)}</strong><label>背號 <input id="en" inputmode="numeric" maxlength="3" value="${esc(u.num)}" style="width:90px"></label><label>單場用球警戒 <input id="epcap" type="number" min="15" max="200" value="${u.pitchCap||DEFAULT_PITCH_CAP}" style="width:84px"> 球</label></div><div class="chips">${POS.map(([k,n])=>`<label><input type="checkbox" name="ep" value="${k}"${(u.pos||[]).includes(k)?' checked':''}>${n} ${k}</label>`).join('')}</div><div class="bar" style="margin-top:10px"><button class="btn pri sm" data-a="esv" data-id="${u.id}">儲存</button><button class="btn sm" data-a="ecl">取消</button></div></td></tr>`;
      const me=u.id===U.uid;
      return `<tr><td class="l d">${u.num?'#'+esc(u.num):''}</td><td class="l">${esc(u.name)}${me?' <span class="d s">（你）</span>':''}</td><td class="l">${(u.pos||[]).join('、')||'<span class="d">未設定</span>'}</td><td class="l">${u.role==='coach'?'教練':'球員'}${u.wantCoach&&u.role!=='coach'?'<span class="d">（申請教練）</span>':''}</td><td class="l">${u.status==='pending'?'<span class="tag w">待核准</span>':'<span class="tag">已加入</span>'}</td><td class="l"><div class="bar">${!isCo?'<span class="d s">僅教練可管理</span>':b('ed',u.id,'背號／位置／警戒')+(u.status==='pending'?b('ap',u.id,'核准'):'')+(u.role==='coach'?b('dm',u.id,'降為球員'):b('pr',u.id,'升為教練'))+(me?'':b('rm',u.id,'移除'))}</div></td></tr>`;
    }).join('');
    const regNames=new Set(users.filter(u=>u.status==='active'&&u.name).map(u=>u.name));
const pRows=players.map(pl=>`<tr><td class="l d">${pl.num?'#'+esc(pl.num):''}</td><td class="l">${esc(pl.name)}${regNames.has(pl.name)?' <span class="tag w">已註冊帳號，可移除</span>':''}</td><td class="l">${(pl.pos||[]).join('、')||'<span class="d">未設定</span>'}</td><td class="l s">${pl.pitchCap||DEFAULT_PITCH_CAP} 球</td><td class="l">${isCo?`<button class="btn sm" data-a="rpdel" data-id="${pl.id}">刪除球員</button>`:'<span class="d s">僅教練可編輯</span>'}</td></tr>`).join('');    const addPlayerCard=isCo?`<section class="card" aria-label="新增與減少球員"><h2>新增／減少目前球員（尚未註冊者）</h2><div class="bar"><input id="rpn" placeholder="球員姓名" style="width:150px"><input id="rpnum" inputmode="numeric" maxlength="3" placeholder="背號" style="width:90px"><label class="s">單場用球警戒 <input id="rppcap" type="number" min="15" max="200" value="${DEFAULT_PITCH_CAP}" style="width:76px"> 球</label></div><div class="chips">${POS.map(([k,n])=>`<label><input type="checkbox" name="rpp" value="${k}">${n} ${k}</label>`).join('')}</div><div class="bar"><button class="btn acc" data-a="rpadd">新增球員</button></div>${players.length?`<div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">姓名</th><th class="l">守備位置</th><th class="l">單場警戒</th><th class="l">操作</th></tr></thead><tbody>${pRows}</tbody></table></div>`:'<p class="empty">目前沒有額外登錄的球員名單。</p>'}</section>`:'';
    return `<div style="display:flex;flex-direction:column;gap:20px"><section class="card"><div class="row"><h2>帳號與身分管理</h2></div><div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">姓名</th><th class="l">守備位置</th><th class="l">身分</th><th class="l">狀態</th><th class="l"></th></tr></thead><tbody>${rows}</tbody></table></div></section>${addPlayerCard}</div>`;
  }
},

live:{
  async load(){
    const [us,rp]=await Promise.all([safeGet('users'),safeGet('roster_players')]);
    const capMap={},numMap={};
    (rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).forEach(p=>{capMap[p.name]=+p.pitchCap||DEFAULT_PITCH_CAP;numMap[p.name]=p.num||''});
    (us?.docs||[]).map(x=>x.data()).filter(u=>u.status==='active'&&u.name).forEach(u=>{if(u.pitchCap)capMap[u.name]=+u.pitchCap;if(u.num)numMap[u.name]=u.num});
    const names=[...new Set([
      ...(us?.docs||[]).map(x=>x.data()).filter(u=>u.status==='active'&&u.name).map(u=>u.name),
      ...(rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).map(p=>p.name)
    ])].sort(zh);
    if(!LIVE)LIVE=loadLiveDraft()||newLiveState(names);
    if(!Array.isArray(LIVE.starters))LIVE.starters=[];
    if(!Array.isArray(LIVE.batOrder))LIVE.batOrder=[];
    if(typeof LIVE.batIdx!=='number')LIVE.batIdx=0;
    if(!LIVE.bases||typeof LIVE.bases!=='object')LIVE.bases={1:false,2:false,3:false};
    if(typeof LIVE.outs!=='number')LIVE.outs=0;
    if(typeof LIVE.ourRuns!=='number')LIVE.ourRuns=0;
    if(typeof LIVE.oppRuns!=='number')LIVE.oppRuns=0;
    if(!LIVE.pitchCaps||typeof LIVE.pitchCaps!=='object')LIVE.pitchCaps={};
    if(!LIVE.posMap||typeof LIVE.posMap!=='object')LIVE.posMap={};
    if(!LIVE.curBat)LIVE.curBat={player:names[0]||'',pitches:[],rbi:0,oppPitName:'',oppPitNum:'',oppPitHand:'R'};
    if(!LIVE.curOpp)LIVE.curOpp={name:'',num:'',hand:'R'};
    names.forEach(n=>{if(!LIVE.pitchCaps[n])LIVE.pitchCaps[n]=capMap[n]||DEFAULT_PITCH_CAP});
    LIVE.innings.forEach(x=>{
      if(!Array.isArray(x.subs))x.subs=[];
      if(!Array.isArray(x.batLogs))x.batLogs=[];
      if(!Array.isArray(x.oppLogs))x.oppLogs=[];
      if(!Array.isArray(x.events))x.events=[];
      if(!Array.isArray(x.timeline))x.timeline=[];
      if(!Array.isArray(x.fldLogs))x.fldLogs=[];
      if(!Array.isArray(x.pitLogs))x.pitLogs=[];
      if(typeof x.oppRuns!=='number')x.oppRuns=0;
    });
    const avail=activePlayersInLive(LIVE,names);
    if(!avail.includes(LIVE.curBat.player))LIVE.curBat.player=avail[0]||'';
    if(!avail.includes(LIVE.curFld.player))LIVE.curFld.player=avail[0]||'';
    const curObj=LIVE.innings.find(x=>x.inn===LIVE.curInn)||LIVE.innings[0];
    if(curObj&&!avail.includes(curObj.pit.pitcher))curObj.pit.pitcher=avail[0]||'';
    return {names,avail,capMap,numMap};
  },
  html({names,avail,numMap}){
    const L=LIVE,cur=L.innings.find(x=>x.inn===L.curInn)||L.innings[0];
    const pSel=(id,val,pool=avail)=>buildPlayerSelect(id,pool,numMap,val);
    const innTabs=L.innings.map(x=>`<button class="btn pill${x.inn===L.curInn?' on':''}" data-a="lv_inn" data-v="${x.inn}">第 ${x.inn} 局</button>`).join('');
    const starterList=L.starters.length?`<div class="sc"><table><thead><tr><th class="l">棒次</th><th class="l">先發球員</th><th class="l">守備位置</th><th class="l"></th></tr></thead><tbody>${L.starters.map((s,i)=>`<tr><td class="l">${s.order?s.order+' 棒':'—'}</td><td class="l"><strong>${numMap[s.player]?'#'+esc(numMap[s.player])+' ':''}${esc(s.player)}</strong></td><td class="l">${esc(s.pos||'—')}</td><td class="l"><button class="btn sm" data-a="lv_sdel" data-v="${i}">移除</button></td></tr>`).join('')}</tbody></table></div>`:'<p class="empty">尚未設定先發名單。</p>';
    const curSubs=cur.subs.length?`<ul class="list">${cur.subs.map((sb,i)=>`<li><span class="d">第 ${cur.inn} 局</span><span><strong>${esc(sb.inPlayer)}</strong> 換下 <strong>${esc(sb.outPlayer)}</strong>${sb.pos?`（${esc(sb.pos)}）`:''}</span><button class="btn sm" data-a="lv_subdel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">尚無換人紀錄。</p>';
    const allSubs=L.innings.flatMap(x=>(x.subs||[]).map(sb=>`第 ${x.inn} 局：${sb.inPlayer} 換下 ${sb.outPlayer}${sb.pos?'（'+sb.pos+'）':''}`));
    const pitTotal=cur.pit.strikes+cur.pit.balls+cur.pit.fouls;
    const batPitchesTxt=L.curBat.pitches.map(p=>({S:'好球',B:'壞球',F:'界外'}[p]||p)).join(' → ')||'尚未記錄球數';
    const curPitLogsList=(cur.pitLogs||[]).length?`<div class="bar"><span class="d s">已退場投手：</span>${cur.pitLogs.map((pl,i)=>`<span class="tag">${esc(pl.pitcher)} ${outs2ip(pl.outs)}局/${pl.strikes+pl.balls+pl.fouls}球 <button class="lk" data-a="lv_pldel" data-v="${i}">✕</button></span>`).join('')}</div>`:'';
    const batList=cur.batLogs.length?`<ul class="list">${cur.batLogs.map((b,i)=>`<li><span class="d num">#${i+1}</span><span><strong>${numMap[b.player]?'#'+esc(numMap[b.player])+' ':''}${esc(b.player)}</strong>：${esc(b.label)}${b.rbi?`（${b.rbi} 打點）`:''} <span class="d s">［對${handTag(b.oppPitHand)}投${b.oppPitName?' '+esc(b.oppPitName):''}${b.oppPitNum?' #'+esc(b.oppPitNum):''}｜${b.pitches.length} 球］</span></span><button class="btn sm" data-a="lv_bdel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">這一局還沒有我方打席紀錄。</p>';
    const oppLogList=cur.oppLogs.length?`<ul class="list">${cur.oppLogs.map((o,i)=>`<li><span class="d num">#${i+1}</span><span>對手(${handTag(o.oppBatHand)}打${o.oppName?' '+esc(o.oppName):''}${o.oppNum?' #'+esc(o.oppNum):''})：<strong>${esc(o.label)}</strong></span><button class="btn sm" data-a="lv_odel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">這一局還沒有對手打席紀錄。</p>';
    const eventList=cur.events.length?`<ul class="list">${cur.events.map((ev,i)=>`<li><span class="d num">#${i+1}</span><span><strong>[${esc(ev.side==='off'?'我方進攻':'我方防守')}] ${esc(ev.label)}</strong>${ev.note?`（${esc(ev.note)}）`:''}</span><button class="btn sm" data-a="lv_evdel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">尚無出局數間特殊事件。</p>';
    const fldList=cur.fldLogs.length?`<ul class="list">${cur.fldLogs.map((f,i)=>`<li><span class="d">${esc(f.pos||'守備')}</span><span><strong>${numMap[f.player]?'#'+esc(numMap[f.player])+' ':''}${esc(f.player)}</strong>：${esc(f.label)}</span><button class="btn sm" data-a="lv_fdel" data-v="${i}">移除</button></li>`).join('')}</ul>`:'<p class="empty">這一局還沒有守備紀錄。</p>';

    const rawItems=PBP_SCOPE==='all'?L.innings.flatMap(x=>(x.timeline||[]).map(it=>({...it,inn:x.inn}))) :(cur.timeline||[]).map(it=>({...it,inn:cur.inn}));
    const filteredItems=rawItems.filter(it=>PBP_FILTER==='run'?(it.runs||0)>0:PBP_FILTER==='all'?true:it.tag===PBP_FILTER).reverse();
const pbpBar=`<section class="card" aria-label="職棒風逐局時間軸"><div class="row"><h2>逐局文字轉播（Play-by-Play）</h2><div class="bar"><button class="btn pill${PBP_SCOPE==='inn'?' on':''}" data-a="pbp_scope" data-v="inn">第 ${cur.inn} 局</button><button class="btn pill${PBP_SCOPE==='all'?' on':''}" data-a="pbp_scope" data-v="all">全局</button></div></div><div class="bar">${[['all','全部'],['run','得分'],['hit','安打'],['k','三振'],['sub','換人']].map(([k,t])=>`<button class="btn pill${PBP_FILTER===k?' on':''}" data-a="pbp_filter" data-v="${k}">${t}</button>`).join('')}</div>${filteredItems.length?`<ul class="list">${filteredItems.map(it=>`<li style="display:flex;flex-wrap:nowrap;gap:10px;align-items:center">${baseDiamondSvg(it.bases,48)}${countDots(it.balls||0,it.strikes||0,it.outs||0)}<div style="flex:1 1 auto;min-width:0"><div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span class="tag">${it.inn}局・${esc(it.badge||'紀錄')}</span> <strong>${esc(it.title||'')}</strong></div><div class="d s" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(it.desc||'')}</div></div><div class="num" style="flex:0 0 auto;font-weight:700;white-space:nowrap">我 ${it.ourRuns??0} : ${it.oppRuns??0} 敵</div>${it.id?`<button class="lk" title="刪除此筆紀錄" style="flex:0 0 auto;padding:2px 6px;font-size:13px;color:var(--dim);border:1px solid var(--line);border-radius:6px;line-height:1.2" data-a="pbp_del" data-inn="${it.inn}" data-id="${esc(it.id)}">✕</button>`:''}</li>`).join('')}</ul>`:'<p class="empty">這個篩選條件下還沒有紀錄。</p>'}</section>`;
    const baseControlCard=`<section class="card" aria-label="壘包狀態與手動微調"><div class="row"><h2>目前壘包與出局數（打席自動算・可手動微調）</h2><div class="bar"><button class="btn sm" data-a="lv_base_toggle" data-v="3">${L.bases[3]?'● 三壘有人':'○ 三壘空'}</button><button class="btn sm" data-a="lv_base_toggle" data-v="2">${L.bases[2]?'● 二壘有人':'○ 二壘空'}</button><button class="btn sm" data-a="lv_base_toggle" data-v="1">${L.bases[1]?'● 一壘有人':'○ 一壘空'}</button><button class="btn sm" data-a="lv_base_clr">清空壘包</button><button class="btn sm" data-a="lv_out_cycle">出局數 +1（現 ${L.outs}/3）</button></div></div><div class="bar" style="align-items:center">${baseDiamondSvg(L.bases,82)}<span class="s">點上方按鈕可手動亮／滅一、二、三壘；記打席時會自動推進、擠壘得分與清壘。</span><span class="tag">比數：我方 ${L.ourRuns} ： ${L.oppRuns} 對手</span></div></section>`;

    const bSum={},pSum={},fSum={};let oppHits=0,oppOutsTotal=0;
    L.innings.forEach(x=>{
      (x.oppLogs||[]).forEach(o=>{oppHits+=o.H||0;oppOutsTotal+=o.outs||0});
      x.batLogs.forEach(b=>{const o=bSum[b.player]??={AB:0,H:0,HR:0,RBI:0,BB:0,SO:0};o.AB+=b.AB||0;o.H+=b.H||0;o.HR+=b.HR||0;o.RBI+=b.RBI||0;o.BB+=b.BB||0;o.SO+=b.SO||0});
      [...(x.pitLogs||[]),x.pit].forEach(pt=>{const tot=(+pt.strikes||0)+(+pt.balls||0)+(+pt.fouls||0);if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.so>0)){const o=pSum[pt.pitcher]??={outs:0,pitches:0,strikes:0,balls:0,er:0,so:0};o.outs+=+pt.outs||0;o.pitches+=tot;o.strikes+=+pt.strikes||0;o.balls+=+pt.balls||0;o.er+=+pt.er||0;o.so+=+pt.so||0}});
      x.fldLogs.forEach(f=>{const o=fSum[f.player]??={PO:0,A:0,E:0};o.PO+=f.PO||0;o.A+=f.A||0;o.E+=f.E||0});
    });

    const curPName=cur.pit.pitcher||'',curPcap=L.pitchCaps[curPName]||DEFAULT_PITCH_CAP,curPitcherTotal=pSum[curPName]?.pitches??pitTotal;
    const pitchWarnBadge=curPitcherTotal>=curPcap?`<span class="tag w">已達警戒（${curPitcherTotal}/${curPcap}）</span>`:curPitcherTotal>=Math.round(curPcap*0.8)?`<span class="tag w">接近警戒（${curPitcherTotal}/${curPcap}）</span>`:`<span class="d s">${esc(curPName)} 本場 ${curPitcherTotal}/${curPcap} 球</span>`;

    const sumPreview=`<section class="card" aria-label="本場累計預覽"><div class="row"><h2>本場累計預覽（我方 ${L.ourRuns} ： 對手 ${L.oppRuns}）</h2><div class="bar"><span class="d s">對手 ${oppHits}H / ${oppOutsTotal}出局</span><button class="btn sm" data-a="lv_copy_report">複製賽後戰報</button></div></div>${allSubs.length?`<p class="d s"><strong>換人：</strong>${esc(allSubs.join(' ／ '))}</p>`:''}<div class="cols"><div style="flex:1 1 260px"><h3>打擊</h3>${Object.keys(bSum).length?`<div class="sc"><table><thead><tr><th class="l">球員</th><th>AB</th><th>H</th><th>HR</th><th>RBI</th><th>BB</th><th>SO</th></tr></thead><tbody>${Object.entries(bSum).map(([k,v])=>`<tr><td class="l">${esc(k)}</td><td>${v.AB}</td><td>${v.H}</td><td>${v.HR}</td><td>${v.RBI}</td><td>${v.BB}</td><td>${v.SO}</td></tr>`).join('')}</tbody></table></div>`:'<p class="d s">尚無</p>'}</div><div style="flex:1 1 260px"><h3>投手</h3>${Object.keys(pSum).length?`<div class="sc"><table><thead><tr><th class="l">投手</th><th>局數</th><th>用球</th><th>好/壞</th><th>責失</th><th>K</th></tr></thead><tbody>${Object.entries(pSum).map(([k,v])=>`<tr><td class="l">${esc(k)}</td><td>${outs2ip(v.outs)}</td><td>${v.pitches}</td><td>${v.strikes}/${v.balls}</td><td>${v.er}</td><td>${v.so}</td></tr>`).join('')}</tbody></table></div>`:'<p class="d s">尚無</p>'}</div><div style="flex:1 1 240px"><h3>守備</h3>${Object.keys(fSum).length?`<div class="sc"><table><thead><tr><th class="l">球員</th><th>PO</th><th>A</th><th>E</th></tr></thead><tbody>${Object.entries(fSum).map(([k,v])=>`<tr><td class="l">${esc(k)}</td><td>${v.PO}</td><td>${v.A}</td><td>${v.E}</td></tr>`).join('')}</tbody></table></div>`:'<p class="d s">尚無</p>'}</div></div></section>`;

    const curOrder=L.batOrder?.length?L.batOrder:null;
    const batHint=curOrder?`<span class="tag">打序第 ${(L.batIdx%curOrder.length)+1} / ${curOrder.length} 棒</span>`:'<span class="d s">可先載入排陣容自動切棒</span>';

    return `<div style="display:flex;flex-direction:column;gap:20px">
<section class="card"><div class="row"><div class="bar"><label>日期 <input type="date" id="lv_date" value="${esc(L.date)}"></label><label>對手 <input id="lv_opp" value="${esc(L.opp)}" placeholder="對手名稱"></label></div><div class="bar"><button class="btn" data-a="lv_reset">清空重新開始</button><button class="btn acc" data-a="lv_export">結束比賽並匯入數據</button></div></div><div class="bar">${innTabs}<button class="btn sm" data-a="lv_add_inn">＋ 新增下一局</button>${L.innings.length>1?`<button class="btn sm" data-a="lv_del_inn">刪除最後一局</button>`:''}</div></section>
${baseControlCard}
<section class="card"><div class="row"><h2>今日先發名單</h2><button class="btn sm" data-a="lv_load_lineup">從排陣容載入</button></div><div class="bar"><select id="lv_s_ord" class="mini"><option value="">棒次</option>${[1,2,3,4,5,6,7,8,9].map(n=>`<option value="${n}">${n} 棒</option>`).join('')}</select>${pSel('lv_s_player',names[0]||'',names)}<select id="lv_s_pos" class="mini"><option value="">位置</option>${POS.map(([k,n])=>`<option value="${k}">${k} ${n}</option>`).join('')}</select><button class="btn pri sm" data-a="lv_sadd">加入先發</button></div>${starterList}</section>
<div class="cols">
  <section class="card" style="flex:1 1 380px"><div class="row"><h2>第 ${cur.inn} 局・我方進攻</h2>${batHint}</div><div class="bar"><input id="lv_op_name" value="${esc(L.curBat.oppPitName||'')}" placeholder="敵投姓名" style="width:90px"><input id="lv_op_num" value="${esc(L.curBat.oppPitNum||'')}" placeholder="背號" style="width:58px"><select id="lv_op_hand" class="mini"><option value="R"${L.curBat.oppPitHand!=='L'?' selected':''}>右投</option><option value="L"${L.curBat.oppPitHand==='L'?' selected':''}>左投</option></select></div><div class="bar"><label>打者 ${pSel('lv_b_player',L.curBat.player,avail)}</label><label>打點 <input id="lv_b_rbi" type="number" min="0" value="${L.curBat.rbi}" style="width:60px"></label></div><div class="bar"><button class="btn sm" data-a="lv_bp" data-v="S">S</button><button class="btn sm" data-a="lv_bp" data-v="B">B</button><button class="btn sm" data-a="lv_bp" data-v="F">F</button><button class="btn sm" data-a="lv_bp_undo">退一球</button></div><p class="d s">球數：<strong>${esc(batPitchesTxt)}</strong></p><div class="bar"><button class="btn pri sm" data-a="lv_bres" data-v="1B">1B</button><button class="btn pri sm" data-a="lv_bres" data-v="2B">2B</button><button class="btn pri sm" data-a="lv_bres" data-v="3B">3B</button><button class="btn acc sm" data-a="lv_bres" data-v="HR">HR</button><button class="btn sm" data-a="lv_bres" data-v="BB">BB</button><button class="btn sm" data-a="lv_bres" data-v="SO">K</button><button class="btn sm" data-a="lv_bres" data-v="FO">飛球</button><button class="btn sm" data-a="lv_bres" data-v="GO">滾地</button><button class="btn sm" data-a="lv_bres" data-v="SF">SF</button></div>${batList}</section>
  <section class="card" style="flex:1 1 380px"><h2>第 ${cur.inn} 局・我方防守</h2><div class="bar"><label>投手 ${pSel('lv_p_player',cur.pit.pitcher,avail)}</label><select id="lv_p_res" class="mini"><option value=""${!cur.pit.res?' selected':''}>—</option><option value="W"${cur.pit.res==='W'?' selected':''}>勝</option><option value="L"${cur.pit.res==='L'?' selected':''}>敗</option></select>${pitchWarnBadge}</div>${curPitLogsList}<div class="bar"><button class="btn pri sm" data-a="lv_pp" data-v="S">S+1 (${cur.pit.strikes})</button><button class="btn sm" data-a="lv_pp" data-v="B">B+1 (${cur.pit.balls})</button><button class="btn sm" data-a="lv_pp" data-v="F">F+1 (${cur.pit.fouls})</button><button class="btn sm" data-a="lv_pp_sub">-1球</button></div><div class="bar"><input id="lv_ob_name" value="${esc(L.curOpp.name||'')}" placeholder="敵打姓名" style="width:90px"><input id="lv_ob_num" value="${esc(L.curOpp.num||'')}" placeholder="背號" style="width:58px"><select id="lv_ob_hand" class="mini"><option value="R"${L.curOpp.hand==='R'?' selected':''}>右打</option><option value="L"${L.curOpp.hand==='L'?' selected':''}>左打</option><option value="S"${L.curOpp.hand==='S'?' selected':''}>兩打</option></select></div><div class="bar"><button class="btn pri sm" data-a="lv_ores" data-v="1B">敵1B</button><button class="btn pri sm" data-a="lv_ores" data-v="2B">敵2B</button><button class="btn pri sm" data-a="lv_ores" data-v="3B">敵3B</button><button class="btn acc sm" data-a="lv_ores" data-v="HR">敵HR</button><button class="btn sm" data-a="lv_ores" data-v="BB">BB</button><button class="btn sm" data-a="lv_ores" data-v="E">E</button><button class="btn sm" data-a="lv_ores" data-v="SO">K</button><button class="btn sm" data-a="lv_ores" data-v="GO">GO</button><button class="btn sm" data-a="lv_ores" data-v="FO">FO</button><button class="btn sm" data-a="lv_ores" data-v="DP">DP</button></div>${oppLogList}<div class="bar"><label class="s">換上${pSel('lv_sub_in',names[0]||'',names)}</label><label class="s">換下${pSel('lv_sub_out',cur.pit.pitcher||avail[0]||names[0]||'',[...new Set([...avail,...names])])}</label><select id="lv_sub_pos" class="mini"><option value="">位置</option>${POS.map(([k,n])=>`<option value="${k}">${k} ${n}</option>`).join('')}</select><button class="btn sm" data-a="lv_subadd">換人</button></div>${curSubs}<div class="bar">${pSel('lv_f_player',L.curFld.player,avail)}<select id="lv_f_pos" class="mini"><option value="">位置</option>${POS.map(([k,n])=>`<option value="${k}"${L.curFld.pos===k?' selected':''}>${k} ${n}</option>`).join('')}</select><button class="btn pri sm" data-a="lv_fres" data-v="PO">PO</button><button class="btn pri sm" data-a="lv_fres" data-v="A">A</button><button class="btn acc sm" data-a="lv_fres" data-v="E">E</button></div>${fldList}</section>
</div>
<section class="card"><h2>第 ${cur.inn} 局・出局數間事件流</h2><div class="bar"><select id="lv_ev_side" class="mini"><option value="def">防守時</option><option value="off">進攻時</option></select><input id="lv_ev_note" placeholder="備註" style="flex:1;min-width:160px"><button class="btn sm" data-a="lv_ev" data-v="WP">WP</button><button class="btn sm" data-a="lv_ev" data-v="PB">PB</button><button class="btn sm" data-a="lv_ev" data-v="SB">SB</button><button class="btn pri sm" data-a="lv_ev" data-v="CS">CS</button><button class="btn pri sm" data-a="lv_ev" data-v="PKO">牽制</button><button class="btn sm" data-a="lv_ev" data-v="FC">FC</button><button class="btn acc sm" data-a="lv_ev" data-v="ERR">E</button></div>${eventList}</section>
${pbpBar}${sumPreview}</div>`;
  }
},

stats:{
  async load(){
    const [g,us,ps,rp,fs,gs]=await Promise.all([loadGames(),safeGet('users'),safeGet('pitching_stats'),safeGet('roster_players'),safeGet('fielding_stats'),safeGet('game_summaries')]);
    const capMap={},num={};
    (rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).forEach(p=>{capMap[p.name]=+p.pitchCap||DEFAULT_PITCH_CAP;num[p.name]=p.num||''});
    (us?.docs||[]).map(x=>x.data()).filter(u=>u.status==='active'&&u.name).forEach(u=>{if(u.pitchCap)capMap[u.name]=+u.pitchCap;if(u.num)num[u.name]=u.num});
    const rosterNames=[...new Set([...(us?.docs||[]).map(x=>x.data()).filter(u=>u.status==='active'&&u.name).map(u=>u.name),...(rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).map(p=>p.name)])].sort(zh);
    const pitch=(ps?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const field=(fs?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    const gameSummaries=(gs?.docs||[]).map(x=>({id:x.id,...x.data()})).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
    return {g,pitch,field,gameSummaries,num,capMap,rosterNames};
  },
  html({g,pitch,field,gameSummaries,num,capMap,rosterNames}){
    const isCo=P?.role==='coach';
    let rows=g;
    if(SF==='last5'){const ks=new Set([...new Set(g.map(gkey))].sort().reverse().slice(0,5));rows=g.filter(r=>ks.has(gkey(r)))}
    if(ONLY_THIS_GAME&&GAME_VIEW)rows=rows.filter(r=>r.gameId===GAME_VIEW);
    const a=agg(rows),nm=p=>`${esc(p.player)}${num[p.player]?' #'+esc(num[p.player]):''}`;
    const top=(k,fmt,ok)=>{const t=a.filter(ok).sort((x,y)=>y[k]-x[k]).slice(0,3);return t.length?t.map((p,i)=>`<div><span>${i+1}. ${nm(p)}</span><strong class="num">${fmt(p[k])}</strong></div>`).join(''):'<p class="d s">還沒有資料</p>'};
    const lb=`<section class="lb"><div class="card"><h2>OPS 排行</h2>${top('ops',f3,p=>p.AB>0)}</div><div class="card"><h2>打擊率排行</h2>${top('avg',f3,p=>p.AB>0)}</div><div class="card"><h2>打點排行</h2>${top('RBI',String,p=>p.RBI>0)}</div></section>`;
    a.sort((x,y)=>(SK==='player'?zh(x.player,y.player):x[SK]-y[SK])*SD);
    const cols=[['player','球員',1],['G','出賽'],['AB','打數'],['H','安打'],['HR','HR'],['RBI','打點'],['BB','四死'],['SO','K'],['avg','AVG'],['obp','OBP'],['slg','SLG'],['ops','OPS']];
    const th=cols.map(([k,t,l])=>`<th scope="col"${l?' class="l"':''}><button data-a="sort" data-v="${k}" class="${SK===k?'on':''}">${t}${SK===k?(SD>0?' ▲':' ▼'):''}</button></th>`).join('');
    const tb=a.map(p=>`<tr><td class="l d">${num[p.player]?'#'+esc(num[p.player]):''}</td><td class="l"><button class="lk" data-a="tr" data-v="${esc(p.player)}">${esc(p.player)}</button></td><td>${p.G}</td><td>${p.AB}</td><td>${p.H}</td><td>${p.HR}</td><td>${p.RBI}</td><td>${p.BB}</td><td>${p.SO}</td><td>${f3(p.avg)}</td><td>${f3(p.obp)}</td><td>${f3(p.slg)}</td><td style="font-weight:700;color:var(--pri)">${f3(p.ops)}</td></tr>`).join('');

    const batSplit={},pitSplit={};
    gameSummaries.forEach(gm=>{
      if(ONLY_THIS_GAME&&GAME_VIEW&&gm.id!==GAME_VIEW)return;
      Object.entries(gm.batSplits||{}).forEach(([pl,d])=>{const o=batSplit[pl]??={vsL_AB:0,vsL_H:0,vsR_AB:0,vsR_H:0};['vsL_AB','vsL_H','vsR_AB','vsR_H'].forEach(k=>o[k]+=+d[k]||0)});
      Object.entries(gm.pitSplits||{}).forEach(([pl,d])=>{const o=pitSplit[pl]??={vsL_H:0,vsL_SO:0,vsR_H:0,vsR_SO:0};['vsL_H','vsL_SO','vsR_H','vsR_SO'].forEach(k=>o[k]+=+d[k]||0)});
    });
    const splitSec=(Object.keys(batSplit).length||Object.keys(pitSplit).length)?`<section class="card"><h2>左右投打對戰優勢統計</h2><div class="cols"><div style="flex:1 1 280px"><h3>打者對左/右投</h3><div class="sc"><table><thead><tr><th class="l">球員</th><th>對左投</th><th>對右投</th></tr></thead><tbody>${Object.entries(batSplit).map(([pl,d])=>`<tr><td class="l">${esc(pl)}</td><td>${d.vsL_AB?`${d.vsL_H}/${d.vsL_AB}(${f3(d.vsL_H/d.vsL_AB)})`:'—'}</td><td>${d.vsR_AB?`${d.vsR_H}/${d.vsR_AB}(${f3(d.vsR_H/d.vsR_AB)})`:'—'}</td></tr>`).join('')}</tbody></table></div></div><div style="flex:1 1 280px"><h3>投手對左/右打</h3><div class="sc"><table><thead><tr><th class="l">投手</th><th>對左打</th><th>對右打</th></tr></thead><tbody>${Object.entries(pitSplit).map(([pl,d])=>`<tr><td class="l">${esc(pl)}</td><td>${d.vsL_H}H/${d.vsL_SO}K</td><td>${d.vsR_H}H/${d.vsR_SO}K</td></tr>`).join('')}</tbody></table></div></div></div></section>`:'';

    const addBatBar=isCo?`<div class="bar">${buildPlayerSelect('gn',rosterNames,num)}<input id="gd" type="date" value="${today()}"><input id="go" placeholder="對手" style="width:90px"><label class="s">AB<input id="gab" type="number" min="0" value="0" style="width:56px"></label><label class="s">H<input id="gh" type="number" min="0" value="0" style="width:56px"></label><label class="s">HR<input id="ghr" type="number" min="0" value="0" style="width:56px"></label><label class="s">RBI<input id="grbi" type="number" min="0" value="0" style="width:56px"></label><label class="s">BB<input id="gbb" type="number" min="0" value="0" style="width:56px"></label><label class="s">K<input id="gso" type="number" min="0" value="0" style="width:56px"></label><button class="btn acc" data-a="gadd">新增打擊</button></div>`:'';

    const gDetailRows=rows.slice(0,50).map(r=>{
      if(EG_ID===r._id)return `<tr><td colspan="10" class="ed"><div class="bar"><strong>${esc(r.player)}</strong><input id="eg_d" type="date" value="${esc(r.date||'')}"><input id="eg_o" value="${esc(r.opp||'')}" style="width:84px"><label class="s">AB<input id="eg_ab" type="number" value="${r.AB||0}" style="width:52px"></label><label class="s">H<input id="eg_h" type="number" value="${r.H||0}" style="width:52px"></label><label class="s">2B<input id="eg_d2" type="number" value="${r.D2||0}" style="width:48px"></label><label class="s">3B<input id="eg_d3" type="number" value="${r.D3||0}" style="width:48px"></label><label class="s">HR<input id="eg_hr" type="number" value="${r.HR||0}" style="width:48px"></label><label class="s">RBI<input id="eg_rbi" type="number" value="${r.RBI||0}" style="width:52px"></label><label class="s">BB<input id="eg_bb" type="number" value="${r.BB||0}" style="width:52px"></label><label class="s">K<input id="eg_so" type="number" value="${r.SO||0}" style="width:52px"></label><label class="s">SF<input id="eg_sf" type="number" value="${r.SF||0}" style="width:48px"></label><button class="btn pri sm" data-a="gsv" data-id="${esc(r._id)}">儲存</button><button class="btn sm" data-a="gcl">取消</button></div></td></tr>`;
      return `<tr><td>${esc(r.date||'')}</td><td class="l">${esc(r.opp||'')}</td><td class="l">${esc(r.player)}</td><td>${r.AB||0}</td><td>${r.H||0}</td><td>${r.HR||0}</td><td>${r.RBI||0}</td><td>${r.BB||0}</td><td>${r.SO||0}</td><td>${isCo?`<button class="btn sm" data-a="ged" data-id="${esc(r._id)}">修改</button> <button class="btn sm" data-a="gdel" data-id="${esc(r._id)}">刪除</button>`:''}</td></tr>`;
    }).join('');

    const refDay=PT||today(),d7Start=shiftDays(refDay,-6);
    const pFiltered=pitch.filter(r=>{
      if(ONLY_THIS_GAME&&GAME_VIEW&&r.gameId!==GAME_VIEW)return false;
      const d=String(r.date||'');
      if(PF&&d<PF)return false;if(PT&&d>PT)return false;return true;
    });
    const pMap={};
    pFiltered.forEach(r=>{
      const name=r.player||'';if(!name)return;
      const d=String(r.date||''),o=r.outs??ip2outs(r.ip),pit=+r.pitches||0,in7d=d>=d7Start&&d<=refDay;
      const cur=pMap[name]??={player:name,g:0,w:0,l:0,outs:0,er:0,bb:0,so:0,pitches:0,pitches7d:0};
      cur.g+=1;if(r.res==='W')cur.w+=1;if(r.res==='L')cur.l+=1;
      cur.outs+=o;cur.er+=+r.er||0;cur.bb+=+r.bb||0;cur.so+=+r.so||0;cur.pitches+=pit;
      if(in7d)cur.pitches7d+=pit;
    });
    const pSumList=Object.values(pMap).map(p=>({...p,eraVal:p.outs>0?(p.er*27)/p.outs:999}));
    const pTopDesc=(k,ok)=>{const t=pSumList.filter(ok).sort((x,y)=>y[k]-x[k]||zh(x.player,y.player)).slice(0,3);return t.length?t.map((p,i)=>`<div><span>${i+1}. ${nm(p)}</span><strong class="num">${p[k]}</strong></div>`).join(''):'<p class="d s">還沒有資料</p>'};
    const pTopEra=()=>{const t=pSumList.filter(p=>p.outs>0).sort((x,y)=>x.eraVal-y.eraVal||zh(x.player,y.player)).slice(0,3);return t.length?t.map((p,i)=>`<div><span>${i+1}. ${nm(p)}</span><strong class="num">${calcEra(p.er,p.outs)}</strong></div>`).join(''):'<p class="d s">還沒有資料</p>'};
    const plb=`<section id="sec_pitch" class="lb" aria-label="投手排行榜"><div class="card"><h2>勝投王</h2>${pTopDesc('w',p=>p.w>0)}</div><div class="card"><h2>三振王</h2>${pTopDesc('so',p=>p.so>0)}</div><div class="card"><h2>自責分率排行</h2>${pTopEra()}</div></section>`;

    const allPitchers=[...new Set([...Object.keys(pMap),...pitch.map(r=>r.player).filter(Boolean)])].sort(zh);
    const chartPitcher=PTARGET&&allPitchers.includes(PTARGET)?PTARGET:(allPitchers[0]||'');
    const pChron=[...pitch].filter(r=>r.player===chartPitcher).sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
    const pPts=pChron.map(r=>({d:String(r.date||''),v:+r.pitches||0}));
    const cur7dPit=pMap[chartPitcher]?.pitches7d??0,curSt=calcStamina(cur7dPit);
    const pChartSec=chartPitcher?`<section class="card" aria-label="投手用球數折線圖" style="max-width:680px"><div class="row"><h2>用球數折線圖：${num[chartPitcher]?'#'+esc(num[chartPitcher])+' ':''}${esc(chartPitcher)}</h2><select id="ptarget" aria-label="選擇投手">${allPitchers.map(n=>`<option value="${esc(n)}"${n===chartPitcher?' selected':''}>${esc(n)}${num[n]?' #'+esc(num[n]):''}</option>`).join('')}</select></div><p class="d s">近 7 天累計：${cur7dPit} 球，體力估算 ${curSt.pct}%・${esc(curSt.status)}</p>${trendSvg(pPts,chartPitcher,'用球數',v=>`${Math.round(v)}球`)}</section>`:'';
    const addPitchBar=isCo?`<div class="bar">${buildPlayerSelect('pn',rosterNames,num)}<input id="pd" type="date" value="${today()}"><select id="pres" class="mini"><option value="">無關勝敗</option><option value="W">勝</option><option value="L">敗</option></select><label class="s">局數<input id="pip" type="number" step="0.1" min="0" placeholder="5.1" style="width:72px"></label><label class="s">用球<input id="ppit" type="number" min="0" value="0" style="width:74px"></label><label class="s">責失<input id="per" type="number" min="0" value="0" style="width:60px"></label><label class="s">四壞<input id="pbb" type="number" min="0" value="0" style="width:60px"></label><label class="s">三振<input id="pso" type="number" min="0" value="0" style="width:60px"></label><button class="btn acc" data-a="padd">新增投手</button></div>`:'';
    const pSumRows=Object.values(pMap).map(p=>{
      const st=calcStamina(p.pitches7d),cap=capMap[p.player]||DEFAULT_PITCH_CAP;
      return `<tr><td class="l d">${num[p.player]?'#'+esc(num[p.player]):''}</td><td class="l"><button class="lk" data-a="ptpick" data-v="${esc(p.player)}">${esc(p.player)}</button></td><td>${p.g}</td><td>${p.w}</td><td>${p.l}</td><td>${outs2ip(p.outs)}</td><td style="font-weight:700">${p.pitches7d}/${cap}</td><td><span class="tag${st.warn?' w':''}">${st.pct}%・${esc(st.status)}</span></td><td>${p.er}</td><td>${p.bb}</td><td>${p.so}</td><td style="font-weight:700;color:var(--pri)">${calcEra(p.er,p.outs)}</td></tr>`;
    }).join('');
    const pDetailRows=pFiltered.slice(0,50).map(r=>{
      if(EP_ID===r.id)return `<tr><td colspan="9" class="ed"><div class="bar"><strong>${esc(r.player)}</strong><input id="ep_d" type="date" value="${esc(r.date||'')}"><select id="ep_res" class="mini"><option value=""${!r.res?' selected':''}>—</option><option value="W"${r.res==='W'?' selected':''}>勝</option><option value="L"${r.res==='L'?' selected':''}>敗</option></select><label class="s">局<input id="ep_ip" type="number" step="0.1" value="${r.ip??outs2ip(r.outs||0)}" style="width:64px"></label><label class="s">球<input id="ep_pit" type="number" value="${r.pitches||0}" style="width:64px"></label><label class="s">ER<input id="ep_er" type="number" value="${r.er||0}" style="width:52px"></label><label class="s">BB<input id="ep_bb" type="number" value="${r.bb||0}" style="width:52px"></label><label class="s">K<input id="ep_so" type="number" value="${r.so||0}" style="width:52px"></label><button class="btn pri sm" data-a="psv" data-id="${esc(r.id)}">儲存</button><button class="btn sm" data-a="pcl">取消</button></div></td></tr>`;
      return `<tr><td>${esc(r.date||'')}</td><td class="l">${esc(r.player)}</td><td>${esc(r.res||'—')}</td><td>${outs2ip(r.outs??ip2outs(r.ip))}</td><td>${r.pitches||0}</td><td>${r.er||0}</td><td>${r.bb||0}</td><td>${r.so||0}</td><td>${isCo?`<button class="btn sm" data-a="ped" data-id="${esc(r.id)}">修改</button> <button class="btn sm" data-a="pdel" data-id="${esc(r.id)}">刪除</button>`:''}</td></tr>`;
    }).join('');
    const psec=`${plb}${pChartSec}<section class="card" aria-label="投手數據"><div class="row"><h2>投手數據</h2><div class="bar"><label class="s">起<input id="pfrom" type="date" value="${esc(PF)}"></label><label class="s">迄<input id="pto" type="date" value="${esc(PT)}"></label><button class="btn sm" data-a="pclr">清除</button></div></div>${addPitchBar}${pSumRows?`<div class="sc"><table><thead><tr><th class="l">背號</th><th class="l">球員</th><th>出賽</th><th>勝</th><th>敗</th><th>局數</th><th>近7天/警戒</th><th class="l">體力估算</th><th>責失</th><th>BB</th><th>K</th><th>ERA</th></tr></thead><tbody>${pSumRows}</tbody></table></div>`:'<p class="empty">尚無投手資料。</p>'}${pDetailRows?`<h3 style="margin-top:14px">投手逐場明細（可修改／刪除）</h3><div class="sc"><table><thead><tr><th>日期</th><th class="l">投手</th><th>勝負</th><th>局數</th><th>用球</th><th>ER</th><th>BB</th><th>K</th><th>操作</th></tr></thead><tbody>${pDetailRows}</tbody></table></div>`:''}</section>`;

    const fFiltered=field.filter(r=>!(ONLY_THIS_GAME&&GAME_VIEW&&r.gameId!==GAME_VIEW));
    const fMap={};
    fFiltered.forEach(r=>{
      const name=r.player||'';if(!name)return;
      const o=fMap[name]??={player:name,PO:0,A:0,E:0};o.PO+=+r.PO||0;o.A+=+r.A||0;o.E+=+r.E||0;
    });
    const fRows=Object.values(fMap).map(p=>{const tc=p.PO+p.A+p.E;return`<tr><td class="l">${esc(p.player)}</td><td>${tc}</td><td>${p.PO}</td><td>${p.A}</td><td>${p.E}</td><td>${tc?f3((p.PO+p.A)/tc):'—'}</td></tr>`}).join('');
    const addFldBar=isCo?`<div class="bar">${buildPlayerSelect('fn',rosterNames,num)}<input id="fd" type="date" value="${today()}"><input id="fo" placeholder="對手" style="width:90px"><input id="fpos" placeholder="位置(如SS)" style="width:84px"><label class="s">PO<input id="fpo" type="number" min="0" value="0" style="width:56px"></label><label class="s">A<input id="fa" type="number" min="0" value="0" style="width:56px"></label><label class="s">E<input id="fe" type="number" min="0" value="0" style="width:56px"></label><button class="btn acc" data-a="fadd">新增守備</button></div>`:'';
    const fDetailRows=fFiltered.slice(0,50).map(r=>{
      if(EF_ID===r.id)return `<tr><td colspan="7" class="ed"><div class="bar"><strong>${esc(r.player)}</strong><input id="ef_d" type="date" value="${esc(r.date||'')}"><input id="ef_o" value="${esc(r.opp||'')}" style="width:84px"><input id="ef_pos" value="${esc(r.pos||'')}" style="width:74px"><label class="s">PO<input id="ef_po" type="number" value="${r.PO||0}" style="width:52px"></label><label class="s">A<input id="ef_a" type="number" value="${r.A||0}" style="width:52px"></label><label class="s">E<input id="ef_e" type="number" value="${r.E||0}" style="width:52px"></label><button class="btn pri sm" data-a="fsv" data-id="${esc(r.id)}">儲存</button><button class="btn sm" data-a="fcl">取消</button></div></td></tr>`;
      return `<tr><td>${esc(r.date||'')}</td><td class="l">${esc(r.opp||'')}</td><td class="l">${esc(r.player)}</td><td>${esc(r.pos||'—')}</td><td>${r.PO||0}</td><td>${r.A||0}</td><td>${r.E||0}</td><td>${isCo?`<button class="btn sm" data-a="fed" data-id="${esc(r.id)}">修改</button> <button class="btn sm" data-a="fdel" data-id="${esc(r.id)}">刪除</button>`:''}</td></tr>`;
    }).join('');

    const gameRows=gameSummaries.map(gm=>{
      if(EDIT_GSUM===gm.id)return `<tr><td colspan="5" class="ed"><div class="bar"><input id="egs_d" type="date" value="${esc(gm.date||'')}"><input id="egs_o" value="${esc(gm.opp||'')}" style="width:110px"><label class="s">我方<input id="egs_our" type="number" value="${gm.ourRuns??0}" style="width:60px"></label><label class="s">對手<input id="egs_opp" type="number" value="${gm.oppRuns??0}" style="width:60px"></label><button class="btn pri sm" data-a="gssv" data-id="${esc(gm.id)}">儲存</button><button class="btn sm" data-a="gscl">取消</button></div></td></tr>`;
      return `<tr><td>${esc(gm.date||'')}</td><td class="l">${esc(gm.opp||'')}</td><td>${gm.ourRuns??0} : ${gm.oppRuns??0}</td><td>${gm.batH||0}H/${gm.batAB||0}AB</td><td><button class="btn sm" data-a="greport" data-id="${esc(gm.id)}">複製戰報</button>${isCo?` <button class="btn sm" data-a="gsed" data-id="${esc(gm.id)}">修改</button> <button class="btn sm" data-a="gsumdel" data-id="${esc(gm.id)}">刪除</button>`:''}</td></tr>`;
    }).join('');

    return `<div style="display:flex;flex-direction:column;gap:20px"><section class="card"><h2>整場比賽紀錄</h2>${gameSummaries.length?`<div class="sc"><table><thead><tr><th>日期</th><th class="l">對手</th><th>比數</th><th>打擊</th><th>操作</th></tr></thead><tbody>${gameRows}</tbody></table></div>`:'<p class="empty">尚無比賽總覽。</p>'}</section>${splitSec}${lb}<section class="card"><h2>打者數據</h2>${addBatBar}${a.length?`<div class="sc"><table><thead><tr><th class="l">背號</th>${th}</tr></thead><tbody>${tb}</tbody></table></div>`:'<p class="empty">尚無打擊資料。</p>'}${gDetailRows?`<h3 style="margin-top:14px">打擊逐場明細（可修改／刪除）</h3><div class="sc"><table><thead><tr><th>日期</th><th class="l">對手</th><th class="l">球員</th><th>AB</th><th>H</th><th>HR</th><th>RBI</th><th>BB</th><th>K</th><th>操作</th></tr></thead><tbody>${gDetailRows}</tbody></table></div>`:''}</section>${psec}<section class="card"><h2>守備數據</h2>${addFldBar}${fRows?`<div class="sc"><table><thead><tr><th class="l">球員</th><th>機會</th><th>PO</th><th>A</th><th>E</th><th>FLD%</th></tr></thead><tbody>${fRows}</tbody></table></div>`:'<p class="empty">尚無守備資料。</p>'}${fDetailRows?`<h3 style="margin-top:14px">守備逐場明細（可修改／刪除）</h3><div class="sc"><table><thead><tr><th>日期</th><th class="l">對手</th><th class="l">球員</th><th>位置</th><th>PO</th><th>A</th><th>E</th><th>操作</th></tr></thead><tbody>${fDetailRows}</tbody></table></div>`:''}</section><section class="card"><h2>匯入比賽紀錄（CSV）</h2><div class="bar"><button class="btn" data-a="template">下載 CSV 範本</button><input type="file" id="f" accept=".csv"><button class="btn acc" data-a="imp">匯入</button></div></section></div>`;
  }
},

lineup:{
  async load(){
    const d=LD;
    const [us,at,gm,ls,rp]=await Promise.all([safeGet('users'),getDocs(query(collection(db,'attendance'),where('date','==',d))),loadGames(),getDoc(doc(db,'lineups',d)),safeGet('roster_players')]);
    const st=Object.fromEntries(agg(gm).map(p=>[p.player,p])),here=new Set(at.docs.map(x=>x.data().uid));
    const activeUsers=(us?.docs||[]).map(x=>({id:x.id,...x.data()})).filter(u=>u.status==='active').map(u=>({id:u.id,name:u.name,num:u.num||'',pos:u.pos||[],here:here.has(u.id),ops:st[u.name]?.AB?st[u.name].ops:null}));
    const rosterList=(rp?.docs||[]).map(x=>({id:x.id,...x.data()})).filter(p=>p.name).map(p=>({id:'rp_'+p.id,name:p.name,num:p.num||'',pos:p.pos||[],here:true,ops:st[p.name]?.AB?st[p.name].ops:null}));
    const seen=new Set(activeUsers.map(p=>p.name));
    const pl=[...activeUsers,...rosterList.filter(p=>!seen.has(p.name))];
    const L={date:d,opp:'',pos:{},order:[],sel:null,all:false,pl};
    if(ls.exists()){const s=ls.data();L.opp=s.opp||'';const add=(e,k)=>{if(!e?.pid||!PN[k]||L.pos[k]||Object.values(L.pos).includes(e.pid))return false;L.pos[k]=e.pid;return true};(s.order||[]).forEach(e=>{const k=OLD[e.pos]||e.pos;if(add(e,k))L.order.push(k)});if(s.pitcher)add(s.pitcher,'P')}
    return L;
  },
  html(L){
    const spots=POS.map(([k,n,x,y])=>{const p=L.pos[k]&&who(L.pos[k]),s=L.sel===k;return `<button class="spot${s?' sel':''}${p?' fill':''}" style="left:${(x/4.8).toFixed(2)}%;top:${(y/4.5).toFixed(2)}%" data-a="spot" data-v="${k}"><b>${k}</b><span>${p?esc(p.name):n}</span></button>`}).join('');
    const bats=L.order.map((k,i)=>{const p=who(L.pos[k]);return `<li class="bat"><b>${i+1}</b><span>${esc(p.name)}</span><b>${k}</b><button class="sq" data-a="mv" data-v="${i}" data-d="-1"${i?'':' disabled'}>↑</button><button class="sq" data-a="mv" data-v="${i}" data-d="1"${i<L.order.length-1?'':' disabled'}>↓</button></li>`}).join('');
    const cand=!L.sel?'<p class="empty">先在球場點位置</p>':L.pl.filter(p=>L.all||p.here||p.id===L.pos[L.sel]).map(p=>`<button class="cand${p.id===L.pos[L.sel]?' on':''}" data-a="pick" data-v="${p.id}"><span>${esc(p.name)}</span><span class="num">${p.ops==null?'—':f3(p.ops)}</span></button>`).join('');
    return `<div class="cols"><section class="card" style="flex:1 1 280px"><h2>先發</h2><ol class="list">${bats}</ol><div class="bar"><button class="btn acc" data-a="sv">儲存</button><button class="btn sm" data-a="cp">複製</button></div></section><section class="card" style="flex:2 1 380px"><div class="field">${FIELD}${spots}</div></section><section class="card" style="flex:1 1 260px"><label><input type="checkbox" data-a="all"${L.all?' checked':''}>顯示未簽到</label><div class="list">${cand}</div></section></div>`;
  }
},

prep:{
  async load(){
    const [ns,qs]=await Promise.all([safeGet('team_notes'),safeGet('quiz_questions')]);
    const notes=(ns?.docs||[]).map(x=>({id:x.id,...x.data()}));
    const dbQs=(qs?.docs||[]).map(x=>({id:x.id,...x.data()}));
    if(dbQs.length)QUIZ_BANK=dbQs;
    return {notes};
  },
  html({notes}){
    const isCo=P?.role==='coach',totalQ=QUIZ_BANK.length;
    const q=QUIZ_BANK[Math.min(QUIZ_IDX,Math.max(0,totalQ-1))];
    const quizCard=!totalQ?'<p class="empty">無題目</p>':QUIZ_DONE?`<section class="card"><h2>成績 ${QUIZ_RECORDS.filter(r=>r.correct).length}/${QUIZ_RECORDS.length}</h2><button class="btn pri" data-a="qz_restart">再測一次</button></section>`:`<section class="card"><h2>第 ${QUIZ_IDX+1}/${totalQ} 題：${esc(q.q)}</h2>${(q.opts||[]).map((t,i)=>{const done=QUIZ_ANS!==null,c=done&&i===q.ans?' qz-ok':done&&i===QUIZ_ANS?' qz-bad':'',m=c===' qz-ok'?'　✓ 正確答案':c===' qz-bad'?'　✗ 你的答案':'';return `<button class="btn sm${c}" style="display:block;width:100%;margin:6px 0" data-a="qz_pick" data-v="${i}">${['A','B','C'][i]}. ${esc(t)}${m}</button>`}).join('')}${QUIZ_ANS!==null?`<p class="${QUIZ_ANS===q.ans?'ok':'bad'}">${QUIZ_ANS===q.ans?'答對了！':`答錯了，正確答案是 ${['A','B','C'][q.ans]}。`}${esc(q.exp||'')}</p><button class="btn pri sm" data-a="qz_next">下一題</button>`:''}</section>`;
    const noteItems=notes.map(n=>{
      if(EN_ID===n.id)return `<li><div class="bar" style="flex:1;flex-wrap:wrap"><input id="ent_title" value="${esc(n.title||'')}" placeholder="標題" style="width:180px"><input id="ent_body" value="${esc(n.body||'')}" placeholder="內容" style="flex:1;min-width:180px"><button class="btn pri sm" data-a="nt_sv" data-id="${esc(n.id)}">儲存</button><button class="btn sm" data-a="nt_cl">取消</button></div></li>`;
      return `<li><span style="flex:1"><strong>${esc(n.title||'')}</strong>：${esc(n.body||'')}</span>${isCo?`<div class="bar"><button class="btn sm" data-a="nt_ed" data-id="${esc(n.id)}">修改</button><button class="btn sm" data-a="nt_del" data-id="${esc(n.id)}">刪除</button></div>`:''}</li>`;
    }).join('');
    const noteCard=`<section class="card"><h2>備忘</h2>${isCo?`<div class="bar"><input id="nt_title" placeholder="標題（如：本週集合時間）" style="width:180px"><input id="nt_body" placeholder="內容" style="flex:1;min-width:200px"><button class="btn acc sm" data-a="nt_add">新增備忘</button></div>`:''}${notes.length?`<ul class="list">${noteItems}</ul>`:'<p class="empty">尚無備忘錄。</p>'}</section>`;
    return `<div style="display:flex;flex-direction:column;gap:20px">${quizCard}${isCo?'<section class="card"><button class="btn acc sm" data-a="qz_ai_gen">AI 生成題目</button></section>':''}${noteCard}</div>`;
  }
}
};

function authView(){
  const r=mode==='reg';
  return `<section class="card auth"><h2>${r?'註冊新帳號':'登入'}</h2><label style="display:flex;flex-direction:column;gap:4px">Email<input id="em" type="email" autocomplete="email"></label><label style="display:flex;flex-direction:column;gap:4px">密碼<input id="pw" type="password" autocomplete="${r?'new-password':'current-password'}"></label>${r?'<label style="display:flex;flex-direction:column;gap:4px">姓名<input id="nm"></label><label style="display:flex;flex-direction:column;gap:4px">身分<select id="wc"><option value="0">球員</option><option value="1">教練</option></select></label>':''}<button class="btn pri big" data-a="${r?'reg':'login'}">${r?'註冊':'登入'}</button><div class="bar"><button class="btn sm" data-a="mode" data-v="${r?'login':'reg'}">${r?'回到登入':'註冊'}</button>${r?'':'<button class="btn sm" data-a="reset">忘記密碼</button>'}</div><div class="bar"><a class="social-icon" href="https://www.instagram.com/ccu.baseball/" target="_blank" rel="noopener noreferrer" aria-label="Instagram"><img src="/assets/instagram.png?v=2" alt=""></a><a class="social-icon" href="https://www.facebook.com/ccubaseball/?locale=zh_TW" target="_blank" rel="noopener noreferrer" aria-label="Facebook"><img src="/assets/facebook.png" alt=""></a></div></section>`;
}

function shell(){
  const ok=P?.status==='active',co=ok&&P.role==='coach';
  const playerAllowed=new Set(['checkin','stats','prep']);
  if(!co&&!playerAllowed.has(tab))tab='checkin';
  $('#nav').innerHTML=ok?TABS.filter(t=>co||playerAllowed.has(t[0])).map(t=>`<button class="tab${t[0]==tab?' on':''}" data-a="tab" data-v="${t[0]}">${t[1]}</button>`).join(''):'';
  $('#tools').innerHTML=`<button class="btn sm" data-a="th">${dark()?'日間':'夜間'}</button>`+(U?'<button class="btn sm" data-a="lo">登出</button>':'');
}

async function render(){
  shell();const m=$('#main'),t=++RT;
  if(!U){m.innerHTML=authView();return}
  if(!P){m.innerHTML='<p class="empty">找不到帳號資料。</p>';return}
  if(P.status!=='active'){m.innerHTML=`<p class="empty">${esc(P.name)}，等待教練核准。</p>`;return}
  m.innerHTML='<p class="d">讀取中⋯</p>';
  try{const c=await V[tab].load();if(t!==RT)return;C=c;paint()}catch(x){if(t===RT){m.innerHTML='';log(msg(x))}}
}
function paint(){$('#main').innerHTML=V[tab].html(C)}

const A={
  tab(d){tab=d.v;EDIT=null;EP_ID=null;EG_ID=null;EF_ID=null;EN_ID=null;QUIZ_EDIT_ID=null;EDIT_GSUM=false;render()},
  th(){const t=dark()?'light':'dark';document.documentElement.dataset.theme=t;try{localStorage.setItem('th',t)}catch{}shell();if(C&&U&&P?.status==='active')paint()},
  lo(){signOut(auth)},mode(d){mode=d.v;render()},
  async login(){await signInWithEmailAndPassword(auth,$('#em').value.trim(),$('#pw').value)},
  async reset(){const e=$('#em').value.trim();if(!e)return log('請輸入 Email');await sendPasswordResetEmail(auth,e);log('重設信已寄出')},
  async reg(){const n=$('#nm').value.trim();if(!n)return log('請填姓名');busy=1;try{const e=$('#em').value.trim(),c=await createUserWithEmailAndPassword(auth,e,$('#pw').value);const p={name:n,email:e,role:'player',status:'pending',wantCoach:$('#wc').value==='1',created:serverTimestamp()};await setDoc(doc(db,'users',c.user.uid),p);U=c.user;P=p;log('註冊完成')}catch(x){log(msg(x))}busy=0;render()},
  async ci(){
    const d=today(),sSnap=await getDoc(doc(db,'practice_sessions',d));if(!sSnap.exists())return log('今日無練球');
    const sess=sSnap.data(),nowM=timeToMin(nowHm()),startM=timeToMin(sess.startTime),endM=timeToMin(sess.endTime);
    if(endM!==null&&nowM>endM)return log('已超過結束時間');
    if(sess.requireCode!==false){const inp=($('#ci_code')?.value||'').trim().toUpperCase();if(!inp||inp!==String(sess.code||'').toUpperCase())return log('簽到碼錯誤')}
    const isLate=startM!==null&&nowM>startM,lateMin=isLate?(nowM-startM):0;
    await setDoc(doc(db,'attendance',d+'_'+U.uid),{uid:U.uid,name:P.name,date:d,status:isLate?'late':'on_time',lateMin,reason:'',ts:serverTimestamp()});
    if(URL_CI){URL_CI=null;history.replaceState({},'',location.pathname)}log(isLate?`遲到 ${lateMin} 分`:'準時簽到');render()},
  async ci_leave(){const d=today(),reason=($('#lv_reason')?.value||'').trim();if(!reason)return log('請填理由');await setDoc(doc(db,'attendance',d+'_'+U.uid),{uid:U.uid,name:P.name,date:d,status:'leave',lateMin:0,reason,ts:serverTimestamp()});log('已請假');render()},
  async ps_save(){if(P?.role!=='coach')return log('僅教練可設定練球日');const date=$('#ps_date')?.value||today(),startTime=$('#ps_start')?.value||'06:00',endTime=$('#ps_end')?.value||'08:30',requireCode=!!$('#ps_req')?.checked,prev=(await getDoc(doc(db,'practice_sessions',date))).data(),code=prev?.code||genCode();await setDoc(doc(db,'practice_sessions',date),{date,startTime,endTime,requireCode,code,ts:serverTimestamp()});log('已儲存練球日');render()},
  async ps_gen(){if(P?.role!=='coach')return log('僅教練可產生簽到碼');const date=$('#ps_date')?.value||today(),startTime=$('#ps_start')?.value||'06:00',endTime=$('#ps_end')?.value||'08:30',requireCode=!!$('#ps_req')?.checked,code=genCode();await setDoc(doc(db,'practice_sessions',date),{date,startTime,endTime,requireCode,code,ts:serverTimestamp()});log('新簽到碼：'+code);render()},
  async ps_del(d){if(P?.role!=='coach')return log('僅教練可取消練球日');await deleteDoc(doc(db,'practice_sessions',d.id));log('已取消');render()},
  ap(d){return upd(d.id,{status:'active'},'已核准')},pr(d){return upd(d.id,{role:'coach',status:'active'},'已升教練')},dm(d){return upd(d.id,{role:'player'},'已降球員')},
  async rm(d){await deleteDoc(doc(db,'users',d.id));render()},ed(d){EDIT=d.id;paint()},ecl(){EDIT=null;paint()},
  async esv(d){await updateDoc(doc(db,'users',d.id),{num:$('#en').value.trim(),pitchCap:+$('#epcap')?.value||DEFAULT_PITCH_CAP,pos:$$('[name=ep]:checked').map(x=>x.value)});EDIT=null;render()},
  async rpadd(){
    if(P?.role!=='coach')return log('僅教練可新增球員');
    const name=$('#rpn')?.value?.trim();
    if(!name)return log('請輸入球員姓名');
    await setDoc(doc(db,'roster_players','rp_'+Date.now()),{name,num:$('#rpnum')?.value?.trim()||'',pitchCap:+$('#rppcap')?.value||DEFAULT_PITCH_CAP,pos:$$('[name=rpp]:checked').map(x=>x.value),ts:serverTimestamp()});
    log('已新增球員');render()},
  async rpdel(d){
    if(P?.role!=='coach')return log('僅教練可減少球員');
    await deleteDoc(doc(db,'roster_players',d.id));
    log('已移除球員');render()},
  async pdel(d){if(P?.role!=='coach')return log('僅教練可刪除');await deleteDoc(doc(db,'pitching_stats',d.id));log('已刪除投手');render()},
  pbp_scope(d){PBP_SCOPE=d.v;paint()},pbp_filter(d){PBP_FILTER=d.v;paint()},
  pbp_del(d){const innObj=LIVE.innings.find(x=>x.inn===+d.inn);if(!innObj)return;removePbpById(innObj,d.id);saveLiveDraft();paint()},
  lv_base_toggle(d){const b=+d.v;LIVE.bases[b]=!LIVE.bases[b];saveLiveDraft();paint()},
  lv_base_clr(){LIVE.bases={1:false,2:false,3:false};saveLiveDraft();paint()},
  lv_out_cycle(){LIVE.outs=(LIVE.outs+1)%3;if(LIVE.outs===0)LIVE.bases={1:false,2:false,3:false};saveLiveDraft();paint()},
  lv_inn(d){LIVE.curInn=+d.v;saveLiveDraft();paint()},
  lv_add_inn(){const next=LIVE.innings.length+1,prev=LIVE.innings[LIVE.innings.length-1];LIVE.innings.push({inn:next,subs:[],batLogs:[],oppLogs:[],events:[],timeline:[],oppRuns:0,pitLogs:[],pit:{pitcher:prev?.pit?.pitcher||'',strikes:0,balls:0,fouls:0,outs:0,er:0,uer:0,bb:0,so:0,res:''},fldLogs:[]});LIVE.bases={1:false,2:false,3:false};LIVE.outs=0;LIVE.curInn=next;saveLiveDraft();paint()},
  lv_del_inn(){if(LIVE.innings.length>1){LIVE.innings.pop();LIVE.curInn=Math.min(LIVE.curInn,LIVE.innings.length);saveLiveDraft();paint()}},
  lv_sadd(){const player=$('#lv_s_player')?.value;if(!player)return;LIVE.starters.push({order:$('#lv_s_ord')?.value||'',player,pos:$('#lv_s_pos')?.value||''});syncBatOrderFromStarters(LIVE);saveLiveDraft();paint()},
  lv_sdel(d){LIVE.starters.splice(+d.v,1);syncBatOrderFromStarters(LIVE);saveLiveDraft();paint()},
  async lv_load_lineup(){const s=await getDoc(doc(db,'lineups',LIVE.date||today()));if(!s.exists())return log('無陣容');const data=s.data();LIVE.starters=(data.order||[]).map((e,i)=>({order:String(i+1),player:e.name||'',pos:e.pos||''}));if(data.opp)LIVE.opp=data.opp;LIVE.batOrder=LIVE.starters.map(x=>x.player);LIVE.batIdx=0;if(LIVE.batOrder[0])LIVE.curBat.player=LIVE.batOrder[0];saveLiveDraft();log(`已載入 ${LIVE.starters.length} 位先發`);paint()},
  lv_subadd(){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn),inPlayer=$('#lv_sub_in')?.value,outPlayer=$('#lv_sub_out')?.value,pos=$('#lv_sub_pos')?.value||'';const pbpId=genPbpId();cur.subs.push({inPlayer,outPlayer,pos,pbpId});if(pos==='P'||outPlayer===cur.pit.pitcher){const pt=cur.pit,tot=pt.strikes+pt.balls+pt.fouls;if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.so>0))cur.pitLogs.push({...pt});cur.pit={pitcher:inPlayer,strikes:0,balls:0,fouls:0,outs:0,er:0,uer:0,bb:0,so:0,res:''}}cur.timeline.push({id:pbpId,badge:'換人',tag:'sub',title:`${inPlayer} 換 ${outPlayer}`,desc:pos,bases:{...LIVE.bases},balls:0,strikes:0,outs:LIVE.outs,ourRuns:LIVE.ourRuns,oppRuns:LIVE.oppRuns,runs:0});saveLiveDraft();paint()},
  lv_subdel(d){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);const [rm]=cur.subs.splice(+d.v,1);removePbpById(cur,rm?.pbpId);saveLiveDraft();paint()},
  lv_pldel(d){LIVE.innings.find(x=>x.inn===LIVE.curInn).pitLogs.splice(+d.v,1);saveLiveDraft();paint()},
  lv_bp(d){LIVE.curBat.pitches.push(d.v);saveLiveDraft();paint()},
  lv_bp_undo(){LIVE.curBat.pitches.pop();saveLiveDraft();paint()},
  lv_bres(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn),player=$('#lv_b_player')?.value||LIVE.curBat.player,rbiInput=+$('#lv_b_rbi')?.value||0;
    const oppPitName=($('#lv_op_name')?.value||'').trim(),oppPitNum=($('#lv_op_num')?.value||'').trim(),oppPitHand=$('#lv_op_hand')?.value||'R';
    const map={'1B':{label:'一安',AB:1,H:1,D2:0,D3:0,HR:0,BB:0,SO:0,SF:0,tag:'hit'},'2B':{label:'二安',AB:1,H:1,D2:1,D3:0,HR:0,BB:0,SO:0,SF:0,tag:'hit'},'3B':{label:'三安',AB:1,H:1,D2:0,D3:1,HR:0,BB:0,SO:0,SF:0,tag:'hit'},'HR':{label:'全壘打',AB:1,H:1,D2:0,D3:0,HR:1,BB:0,SO:0,SF:0,tag:'hit'},'BB':{label:'保送',AB:0,H:0,D2:0,D3:0,HR:0,BB:1,SO:0,SF:0,tag:'bb'},'SO':{label:'三振',AB:1,H:0,D2:0,D3:0,HR:0,BB:0,SO:1,SF:0,tag:'k'},'FO':{label:'飛球',AB:1,H:0,D2:0,D3:0,HR:0,BB:0,SO:0,SF:0,tag:'out'},'GO':{label:'滾地',AB:1,H:0,D2:0,D3:0,HR:0,BB:0,SO:0,SF:0,tag:'out'},'SF':{label:'高飛犧牲',AB:0,H:0,D2:0,D3:0,HR:0,BB:0,SO:0,SF:1,tag:'out'}};
    const info=map[d.v];if(!info||!player)return;
    const balls=LIVE.curBat.pitches.filter(x=>x==='B').length,strikes=LIVE.curBat.pitches.filter(x=>x==='S').length;
    const adv=advanceBasesOnPlay(LIVE.bases,d.v,LIVE.outs,rbiInput);
    LIVE.bases=adv.nextBases;LIVE.outs=adv.nextOuts;LIVE.ourRuns+=adv.runs;
    const pbpId=genPbpId();
    cur.batLogs.push({player,pitches:[...LIVE.curBat.pitches],rbi:adv.runs,oppPitName,oppPitNum,oppPitHand,pbpId,...info});
    cur.timeline.push({id:pbpId,badge:'進攻',tag:info.tag,title:`${player}：${info.label}${adv.runs?` (+${adv.runs})`:''}`,desc:`對${handTag(oppPitHand)}投${oppPitName?' '+oppPitName:''}`,bases:{...LIVE.bases},balls,strikes,outs:LIVE.outs,ourRuns:LIVE.ourRuns,oppRuns:LIVE.oppRuns,runs:adv.runs});
    const order=(LIVE.batOrder&&LIVE.batOrder.length)?LIVE.batOrder:(LIVE.starters||[]).filter(s=>s.order).sort((a,b)=>+a.order-+b.order).map(s=>s.player);
    let nextPlayer=player;
    if(order.length){const curIx=order.indexOf(player);LIVE.batIdx=curIx>=0?(curIx+1)%order.length:((LIVE.batIdx||0)+1)%order.length;nextPlayer=order[LIVE.batIdx]}
    LIVE.curBat={player:nextPlayer,pitches:[],rbi:0,oppPitName,oppPitNum,oppPitHand};saveLiveDraft();paint()},
  lv_bdel(d){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);const [rm]=cur.batLogs.splice(+d.v,1);removePbpById(cur,rm?.pbpId);saveLiveDraft();paint()},
  lv_ores(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn),oppName=($('#lv_ob_name')?.value||'').trim(),oppNum=($('#lv_ob_num')?.value||'').trim(),oppBatHand=$('#lv_ob_hand')?.value||'R';
    const map={'1B':{label:'敵1B',H:1,SO:0,outs:0,tag:'hit'},'2B':{label:'敵2B',H:1,SO:0,outs:0,tag:'hit'},'3B':{label:'敵3B',H:1,SO:0,outs:0,tag:'hit'},'HR':{label:'敵HR',H:1,SO:0,outs:0,tag:'hit'},'BB':{label:'BB',H:0,SO:0,outs:0,tag:'bb'},'E':{label:'E',H:0,SO:0,outs:0,tag:'err'},'SO':{label:'K',H:0,SO:1,outs:1,tag:'k'},'GO':{label:'GO',H:0,SO:0,outs:1,tag:'out'},'FO':{label:'FO',H:0,SO:0,outs:1,tag:'out'},'DP':{label:'DP',H:0,SO:0,outs:2,tag:'out'}};
    const info=map[d.v];if(!info)return;
    const adv=advanceBasesOnPlay(LIVE.bases,d.v,LIVE.outs,0);
    LIVE.bases=adv.nextBases;LIVE.outs=adv.nextOuts;LIVE.oppRuns+=adv.runs;cur.oppRuns+=adv.runs;
    const pbpId=genPbpId();
    cur.oppLogs.push({oppName,oppNum,oppBatHand,pitcher:cur.pit.pitcher||'',pbpId,...info});
    if(d.v==='BB')cur.pit.bb++;if(d.v==='SO')cur.pit.so++;if(info.outs)cur.pit.outs=Math.min(3,cur.pit.outs+info.outs);
    cur.timeline.push({id:pbpId,badge:'防守',tag:info.tag,title:`對手(${handTag(oppBatHand)}打)：${info.label}${adv.runs?` (失${adv.runs})`:''}`,desc:cur.pit.pitcher||'',bases:{...LIVE.bases},balls:cur.pit.balls,strikes:cur.pit.strikes,outs:LIVE.outs,ourRuns:LIVE.ourRuns,oppRuns:LIVE.oppRuns,runs:adv.runs});
    LIVE.curOpp={name:oppName,num:oppNum,hand:oppBatHand};saveLiveDraft();paint()},
  lv_odel(d){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);const [rm]=cur.oppLogs.splice(+d.v,1);removePbpById(cur,rm?.pbpId);saveLiveDraft();paint()},
  lv_ev(d){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn),side=$('#lv_ev_side')?.value||'def',note=($('#lv_ev_note')?.value||'').trim();
    const map={WP:{label:'WP',outsAdd:0,tag:'ev'},PB:{label:'PB',outsAdd:0,tag:'ev'},SB:{label:'SB',outsAdd:0,tag:'ev'},CS:{label:'CS',outsAdd:1,tag:'out'},PKO:{label:'牽制出局',outsAdd:1,tag:'out'},FC:{label:'FC',outsAdd:0,tag:'ev'},ERR:{label:'E',outsAdd:0,tag:'err'}};
    const info=map[d.v];if(!info)return;
    const pbpId=genPbpId();
    cur.events.push({side,note,pbpId,...info});
    if(info.outsAdd){const next=LIVE.outs+info.outsAdd;LIVE.outs=next%3;if(next>=3)LIVE.bases={1:false,2:false,3:false};if(side==='def')cur.pit.outs=Math.min(3,cur.pit.outs+info.outsAdd)}
    cur.timeline.push({id:pbpId,badge:'事件',tag:info.tag,title:info.label,desc:note,bases:{...LIVE.bases},balls:cur.pit.balls,strikes:cur.pit.strikes,outs:LIVE.outs,ourRuns:LIVE.ourRuns,oppRuns:LIVE.oppRuns,runs:0});
    if($('#lv_ev_note'))$('#lv_ev_note').value='';saveLiveDraft();paint()},
  lv_evdel(d){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);const [rm]=cur.events.splice(+d.v,1);removePbpById(cur,rm?.pbpId);saveLiveDraft();paint()},
  lv_pp(d){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);if(d.v==='S')cur.pit.strikes++;if(d.v==='B')cur.pit.balls++;if(d.v==='F')cur.pit.fouls++;saveLiveDraft();paint()},
  lv_pp_sub(){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);if(cur.pit.fouls>0)cur.pit.fouls--;else if(cur.pit.balls>0)cur.pit.balls--;else if(cur.pit.strikes>0)cur.pit.strikes--;saveLiveDraft();paint()},
  lv_fres(d){const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn),player=$('#lv_f_player')?.value||LIVE.curFld.player,pos=$('#lv_f_pos')?.value||'';const map={PO:{label:'PO',PO:1,A:0,E:0},A:{label:'A',PO:0,A:1,E:0},E:{label:'E',PO:0,A:0,E:1}};cur.fldLogs.push({player,pos,...map[d.v]});saveLiveDraft();paint()},
  lv_fdel(d){LIVE.innings.find(x=>x.inn===LIVE.curInn).fldLogs.splice(+d.v,1);saveLiveDraft();paint()},
  lv_reset(){localStorage.removeItem('bb_live_draft');LIVE=null;render()},
  async lv_copy_report(){
    const bSum={},pSum={},allSubs=[],allEv=[];let fldE=0;
    LIVE.innings.forEach(x=>{(x.subs||[]).forEach(sb=>allSubs.push(`第${x.inn}局 ${sb.inPlayer}換${sb.outPlayer}`));(x.events||[]).forEach(ev=>allEv.push(`第${x.inn}局 ${ev.label}`));x.batLogs.forEach(b=>{const o=bSum[b.player]??={player:b.player,AB:0,H:0,HR:0,RBI:0};o.AB+=b.AB||0;o.H+=b.H||0;o.HR+=b.HR||0;o.RBI+=b.RBI||0});[...(x.pitLogs||[]),x.pit].forEach(pt=>{const tot=(+pt.strikes||0)+(+pt.balls||0)+(+pt.fouls||0);if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.so>0)){const o=pSum[pt.pitcher]??={player:pt.pitcher,outs:0,pitches:0,er:0,so:0};o.outs+=+pt.outs||0;o.pitches+=tot;o.er+=+pt.er||0;o.so+=+pt.so||0}});x.fldLogs.forEach(f=>{fldE+=f.E||0})});
    const bList=Object.values(bSum),pList=Object.values(pSum);
    await navigator.clipboard.writeText(formatGameReport({date:LIVE.date,opp:LIVE.opp,inningsCount:LIVE.innings.length,ourRuns:LIVE.ourRuns,oppRuns:LIVE.oppRuns,batAB:bList.reduce((s,x)=>s+x.AB,0),batH:bList.reduce((s,x)=>s+x.H,0),fldE,pitPitches:pList.reduce((s,x)=>s+x.pitches,0),batRows:bList,pitRows:pList,subs:allSubs,events:allEv}));
    log('已複製戰報')},
  async lv_export(){
    if(P?.role!=='coach')return log('僅教練可匯入');
    const date=(LIVE.date||today()).replace(/\//g,'-'),opp=(LIVE.opp||'').trim(),gameId=[date,opp,Date.now()].join('_');
    const bSum={},pSum={},fSum={},batSplits={},pitSplits={},allSubs=[],allEv=[];let oppHits=0,oppOuts=0;
    LIVE.innings.forEach(x=>{
      (x.events||[]).forEach(ev=>allEv.push(`第${x.inn}局 ${ev.label}`));
      (x.subs||[]).forEach(sb=>allSubs.push(`第${x.inn}局 ${sb.inPlayer}換${sb.outPlayer}`));
      x.batLogs.forEach(b=>{const o=bSum[b.player]??={player:b.player,date,opp,gameId,AB:0,H:0,D2:0,D3:0,HR:0,RBI:0,BB:0,SO:0,SF:0};['AB','H','D2','D3','HR','RBI','BB','SO','SF'].forEach(k=>o[k]+=b[k]||0);if(b.oppPitHand==='L'||b.oppPitHand==='R'){const sp=batSplits[b.player]??={vsL_AB:0,vsL_H:0,vsR_AB:0,vsR_H:0};if(b.oppPitHand==='L'){sp.vsL_AB+=b.AB||0;sp.vsL_H+=b.H||0}else{sp.vsR_AB+=b.AB||0;sp.vsR_H+=b.H||0}}});
      x.oppLogs.forEach(o=>{oppHits+=o.H||0;oppOuts+=o.outs||0;if(o.pitcher&&(o.oppBatHand==='L'||o.oppBatHand==='R')){const sp=pitSplits[o.pitcher]??={vsL_H:0,vsL_SO:0,vsR_H:0,vsR_SO:0};if(o.oppBatHand==='L'){sp.vsL_H+=o.H||0;sp.vsL_SO+=o.SO||0}else{sp.vsR_H+=o.H||0;sp.vsR_SO+=o.SO||0}}});
      [...(x.pitLogs||[]),x.pit].forEach(pt=>{const tot=(+pt.strikes||0)+(+pt.balls||0)+(+pt.fouls||0);if(pt.pitcher&&(tot>0||pt.outs>0||pt.er>0||pt.so>0)){const o=pSum[pt.pitcher]??={player:pt.pitcher,date,opp,gameId,outs:0,pitches:0,strikes:0,balls:0,er:0,uer:0,bb:0,so:0,res:pt.res||''};o.outs+=+pt.outs||0;o.pitches+=tot;o.strikes+=+pt.strikes||0;o.balls+=+pt.balls||0;o.er+=+pt.er||0;o.so+=+pt.so||0}});
      x.fldLogs.forEach(f=>{const o=fSum[f.player]??={player:f.player,date,opp,gameId,pos:f.pos||'',PO:0,A:0,E:0};o.PO+=f.PO||0;o.A+=f.A||0;o.E+=f.E||0});
    });
    const batch=writeBatch(db);
    Object.values(bSum).forEach((o,i)=>batch.set(doc(db,'games',[gameId,o.player,i].join('_')),o));
    Object.values(pSum).forEach((o,i)=>batch.set(doc(db,'pitching_stats',[gameId,o.player,i].join('_')),{...o,ip:parseFloat(outs2ip(o.outs))||0,era:calcEra(o.er,o.outs),ts:serverTimestamp()}));
    Object.values(fSum).forEach((o,i)=>batch.set(doc(db,'fielding_stats',[gameId,o.player,i].join('_')),{...o,ts:serverTimestamp()}));
    batch.set(doc(db,'game_summaries',gameId),{date,opp,inningsCount:LIVE.innings.length,subs:allSubs,events:allEv,ourRuns:LIVE.ourRuns,oppRuns:LIVE.oppRuns,oppHits,oppOuts,batSplits,pitSplits,batAB:Object.values(bSum).reduce((s,x)=>s+x.AB,0),batH:Object.values(bSum).reduce((s,x)=>s+x.H,0),ts:serverTimestamp()});
    await batch.commit();localStorage.removeItem('bb_live_draft');LIVE=null;tab='stats';log('已匯入');render()},
  async greport(d){const gm=C?.gameSummaries?.find(x=>x.id===d.id);if(gm){await navigator.clipboard.writeText(formatGameReport(gm));log('已複製戰報')}},
  gsed(d){EDIT_GSUM=d.id;paint()},gscl(){EDIT_GSUM=false;paint()},
  async gssv(d){if(P?.role!=='coach')return log('僅教練可修改');await updateDoc(doc(db,'game_summaries',d.id),{date:$('#egs_d').value,opp:$('#egs_o').value.trim(),ourRuns:+$('#egs_our').value||0,oppRuns:+$('#egs_opp').value||0});EDIT_GSUM=false;log('已更新總覽');render()},
  async gsumdel(d){if(P?.role!=='coach')return log('僅教練可刪除');await deleteDoc(doc(db,'game_summaries',d.id));render()},
  qz_pick(d){if(QUIZ_ANS!==null)return;const q=QUIZ_BANK[QUIZ_IDX];QUIZ_ANS=+d.v;QUIZ_RECORDS.push({correct:QUIZ_ANS===q.ans});paint()},
  qz_next(){QUIZ_ANS=null;if(QUIZ_IDX+1>=QUIZ_BANK.length)QUIZ_DONE=true;else QUIZ_IDX++;paint()},
  qz_restart(){QUIZ_IDX=0;QUIZ_ANS=null;QUIZ_DONE=false;QUIZ_RECORDS=[];paint()},
  async qz_ai_gen(){if(P?.role!=='coach')return log('僅教練可生成題目');const tpl=GEN_TEMPLATES[GEN_PTR++%GEN_TEMPLATES.length];const id='qq_ai_'+Date.now();await setDoc(doc(db,'quiz_questions',id),{...tpl,id,ts:serverTimestamp()});QUIZ_BANK.push({...tpl,id});render()},
  async nt_add(){if(P?.role!=='coach')return log('僅教練可新增備忘');const title=($('#nt_title')?.value||'').trim(),body=($('#nt_body')?.value||'').trim();if(!title&&!body)return log('請輸入標題或內容');await setDoc(doc(db,'team_notes','nt_'+Date.now()),{title,body,ts:serverTimestamp()});log('已新增備忘');render()},
  nt_ed(d){EN_ID=d.id;paint()},
  nt_cl(){EN_ID=null;paint()},
  async nt_sv(d){if(P?.role!=='coach')return log('僅教練可修改備忘');const title=($('#ent_title')?.value||'').trim(),body=($('#ent_body')?.value||'').trim();await updateDoc(doc(db,'team_notes',d.id),{title,body,updatedAt:serverTimestamp()});EN_ID=null;log('已更新備忘');render()},
  async nt_del(d){if(P?.role!=='coach')return log('僅教練可刪除備忘');await deleteDoc(doc(db,'team_notes',d.id));if(EN_ID===d.id)EN_ID=null;log('已刪除備忘');render()},
  pclr(){PF='';PT='';paint()},
  ptpick(d){PTARGET=d.v||'';paint();$('[aria-label="投手用球數折線圖"]')?.scrollIntoView({behavior:'smooth',block:'nearest'})},
  async padd(){
    if(P?.role!=='coach')return log('僅教練可新增投手紀錄');
    const player=$('#pn')?.value?.trim(),date=$('#pd')?.value,res=$('#pres')?.value||'';
    if(!player||!date)return log('請選球員與日期');
    const ipRaw=parseFloat($('#pip')?.value)||0,outs=ip2outs(ipRaw),pitches=+$('#ppit')?.value||0,er=+$('#per')?.value||0,bb=+$('#pbb')?.value||0,so=+$('#pso')?.value||0;
    await setDoc(doc(db,'pitching_stats',[date,player,Date.now()].join('_')),{player,date,res,ip:ipRaw,outs,pitches,er,uer:0,bb,so,era:calcEra(er,outs),ts:serverTimestamp()});
    log('已新增投手紀錄');render()},
  ped(d){EP_ID=d.id;paint()},pcl(){EP_ID=null;paint()},
  async psv(d){if(P?.role!=='coach')return log('僅教練可修改');const ipRaw=parseFloat($('#ep_ip').value)||0,outs=ip2outs(ipRaw),er=+$('#ep_er').value||0;await updateDoc(doc(db,'pitching_stats',d.id),{date:$('#ep_d').value,res:$('#ep_res').value||'',ip:ipRaw,outs,pitches:+$('#ep_pit').value||0,er,bb:+$('#ep_bb').value||0,so:+$('#ep_so').value||0,era:calcEra(er,outs)});EP_ID=null;log('已更新投手');render()},
  async gadd(){
    if(P?.role!=='coach')return log('僅教練可新增打擊紀錄');
    const player=$('#gn')?.value?.trim(),date=$('#gd')?.value,opp=$('#go')?.value?.trim()||'';
    if(!player||!date)return log('請選球員與日期');
    await setDoc(doc(db,'games',[date,opp,player,Date.now()].join('_')),{player,date,opp,AB:+$('#gab').value||0,H:+$('#gh').value||0,D2:0,D3:0,HR:+$('#ghr').value||0,RBI:+$('#grbi').value||0,BB:+$('#gbb').value||0,SO:+$('#gso').value||0,SF:0});
    log('已新增打擊紀錄');render()},
  ged(d){EG_ID=d.id;paint()},gcl(){EG_ID=null;paint()},
  async gsv(d){if(P?.role!=='coach')return log('僅教練可修改');const r=C.g.find(x=>x._id===d.id);if(!r)return;await updateDoc(doc(db,'games',r._id),{date:$('#eg_d').value,opp:$('#eg_o').value.trim(),AB:+$('#eg_ab').value||0,H:+$('#eg_h').value||0,D2:+$('#eg_d2').value||0,D3:+$('#eg_d3').value||0,HR:+$('#eg_hr').value||0,RBI:+$('#eg_rbi').value||0,BB:+$('#eg_bb').value||0,SO:+$('#eg_so').value||0,SF:+$('#eg_sf').value||0});EG_ID=null;log('已更新打擊');render()},
  async gdel(d){if(P?.role!=='coach')return log('僅教練可刪除');await deleteDoc(doc(db,'games',d.id));log('已刪除打擊');render()},
  async fadd(){
    if(P?.role!=='coach')return log('僅教練可新增守備');
    const player=$('#fn')?.value?.trim(),date=$('#fd')?.value;
    if(!player||!date)return log('請選球員與日期');
    await setDoc(doc(db,'fielding_stats',[date,player,Date.now()].join('_')),{player,date,opp:$('#fo')?.value?.trim()||'',pos:$('#fpos')?.value?.trim()||'',PO:+$('#fpo')?.value||0,A:+$('#fa')?.value||0,E:+$('#fe')?.value||0,ts:serverTimestamp()});
    log('已新增守備');render()},
  fed(d){EF_ID=d.id;paint()},fcl(){EF_ID=null;paint()},
  async fsv(d){if(P?.role!=='coach')return log('僅教練可修改');await updateDoc(doc(db,'fielding_stats',d.id),{date:$('#ef_d').value,opp:$('#ef_o').value.trim(),pos:$('#ef_pos').value.trim(),PO:+$('#ef_po').value||0,A:+$('#ef_a').value||0,E:+$('#ef_e').value||0});EF_ID=null;log('已更新守備');render()},
  async fdel(d){if(P?.role!=='coach')return log('僅教練可刪除');await deleteDoc(doc(db,'fielding_stats',d.id));log('已刪除守備');render()},
  async template(){
    const [us,rp]=await Promise.all([safeGet('users'),safeGet('roster_players')]);
    const names=new Set([...(us?.docs||[]).map(x=>x.data()).filter(u=>u.status==='active'&&u.name).map(u=>u.name),...(rp?.docs||[]).map(x=>x.data()).filter(p=>p.name).map(p=>p.name)]);
    const headers='日期,對手,球員,打數,安打,二壘安打,三壘安打,全壘打,打點,四死球,三振,高飛犧牲打';
    const cell=v=>{let t=String(v??'');if(/^[\t\r\n]/.test(t)||/^[\s\u0000-\u001f]*[=+\-@]/.test(t))t="'"+t;return /[",\r\n]/.test(t)?`"${t.replace(/"/g,'""')}"`:t};
    download(new Blob(['﻿'+[headers,...[...names].sort(zh).map(n=>['','',n,'','','','','','','','',''].map(cell).join(','))].join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}),'比賽紀錄範本.csv')},
  async imp(){
    const f=$('#f')?.files?.[0];if(!f)return log('請先選擇 CSV 檔');
    const r=csv(await f.text()),H=r.shift()||[];
    const K={日期:'date',對手:'opp',球員:'player',打數:'AB',安打:'H',二壘安打:'D2',三壘安打:'D3',全壘打:'HR',打點:'RBI',四死球:'BB',三振:'SO',高飛犧牲打:'SF'},ix=H.map(h=>K[h]);
    if(!ix.includes('date')||!ix.includes('player'))return log('找不到「日期」「球員」欄位');
    const rows=r.map(c=>{const o={};ix.forEach((k,i)=>k&&(o[k]=c[i]??''));o.date=o.date.replace(/\//g,'-');['AB','H','D2','D3','HR','RBI','BB','SO','SF'].forEach(k=>o[k]=+o[k]||0);o.opp=o.opp||'';return o}).filter(o=>o.date&&o.player);
    for(let i=0;i<rows.length;i+=400){const b=writeBatch(db);rows.slice(i,i+400).forEach(o=>b.set(doc(db,'games',[o.date,o.opp,o.player].join('_').replace(/\//g,'-')),o));await b.commit()}
    log(`已匯入 ${rows.length} 筆`);render()},
  sort(d){if(SK===d.v)SD=-SD;else{SK=d.v;SD=d.v==='player'?1:-1}paint()},
  tr(d){TR=d.v||null;paint()},spot(d){C.sel=d.v;paint()},all(d,el){C.all=el.checked;paint()},
  pick(d){setPos(C.sel,d.v);paint()},mv(d){const i=+d.v,j=i+ +d.d,o=C.order;if(j>=0&&j<o.length)[o[i],o[j]]=[o[j],o[i]];paint()},
  async sv(){await setDoc(doc(db,'lineups',LD),{date:LD,opp:C.opp.trim(),order:C.order.map(k=>{const p=who(C.pos[k]);return{pid:p.id,name:p.name,num:p.num||'',pos:k}}),saved:serverTimestamp()});log('已儲存')},
  async cp(){await navigator.clipboard.writeText(lineupLines().join('\n'));log('已複製')}
};
function download(blob,name){const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),0)}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)Promise.resolve(A[b.dataset.a](b.dataset,b)).catch(x=>log(msg(x)))});
document.addEventListener('change',e=>{
  if(e.target.id==='ld'){LD=e.target.value;render()}
  if(e.target.id==='att_from'){ATT_FROM=e.target.value;paint()}
  if(e.target.id==='att_to'){ATT_TO=e.target.value;paint()}
  if(e.target.id==='pfrom'){PF=e.target.value;paint()}
  if(e.target.id==='pto'){PT=e.target.value;paint()}
  if(e.target.id==='ptarget'){PTARGET=e.target.value;paint()}
  if(LIVE){
    const cur=LIVE.innings.find(x=>x.inn===LIVE.curInn);
    if(e.target.id==='lv_date'){LIVE.date=e.target.value;saveLiveDraft()}
    if(e.target.id==='lv_b_player'){LIVE.curBat.player=e.target.value;const ix=(LIVE.batOrder||[]).indexOf(e.target.value);if(ix>=0)LIVE.batIdx=ix;saveLiveDraft()}
    if(e.target.id==='lv_p_player'&&cur){cur.pit.pitcher=e.target.value;saveLiveDraft();paint()}
  }
});
document.addEventListener('input',e=>{if(e.target.id==='op'&&C)C.opp=e.target.value;if(e.target.id==='lv_opp'&&LIVE){LIVE.opp=e.target.value;saveLiveDraft()}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.target.id==='pw'||e.target.id==='em'))$(mode==='reg'?'[data-a=reg]':'[data-a=login]')?.click()});

onAuthStateChanged(auth,async u=>{
  if(busy)return;U=u;P=null;C=null;
  if(u){try{const s=await getDoc(doc(db,'users',u.uid));if(s.exists())P=s.data()}catch(x){log(msg(x))}}
  render();
});
render();