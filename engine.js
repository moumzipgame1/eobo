/* 《어보》 게임 규칙. 화면 코드와 검증용 node 스크립트가 함께 쓴다. */
(function(root){
"use strict";
const D = root.EOBO;
const M = ["R","J","B","H"];
const CAP = 80;                       // 80장 = 재위 20년
const KINGS = [["홍종","청류군"],["융종","해담군"],["화종","연하군"],["평종","목운군"],["장종","서담군"],["제종","율원군"],
               ["유종","하람군"],["협종","운평군"],["연종","단계군"],["소종","목련군"],["치종","청하군"],["함종","서하군"]];
const DEPOSED = new Set(["E01","E03","E04","E05","E08","E12","E15","E16"]);
const POISON  = new Set(["E02","E06"]);
const EXT = {R0:"E01",R100:"E02",J0:"E03",J100:"E04",B0:"E05",B100:"E06",H0:"E07",H100:"E08"};
const WARN = {R:["WA-1","WA-2"],J:["WA-3","WA-4"],B:["WA-5","WA-6"],H:["WA-7","WA-8"]};
const STEMS="갑을병정무기경신임계", BRANCH="자축인묘진사오미신유술해";
const SEASONS=["입춘","입하","입추","입동"];
const CLUES = {B1:"획 하나",B2:"새 비단",B3:"잘린 손가락",B4:"한 시진",B5:"사고 열쇠",B6:"진짜 인영",
               R1:"대사면",R2:"편지 한 장",R3:"기우제",R4:"빈 날",R5:"왕의 죽음",R6:"징"};
const POISON_TRUE = {E02:"외척의 집에서 올린 수라를 들고 왕이 승하하였다.", E06:"대신들이 올린 술을 마시고 왕이 승하하였다."};

function rnd(rng){ return rng ? rng() : Math.random(); }
function ganji(i){ return STEMS[i%10]+BRANCH[i%12]; }

/* ── 조건과 효과 ── */
const fnCache = {};
function compile(src, isFx){
  const key=(isFx?"x:":"c:")+src;
  if(!fnCache[key]) fnCache[key] = new Function("ctx", "with(ctx){ "+(isFx? src : "return ("+src+");")+" }");
  return fnCache[key];
}
function ctxOf(meta, run, extra){
  const c = run.c, f = run.f;
  const clues = new Set(meta.clues), redFound = new Set(meta.redFound);
  return Object.assign({ year: Math.floor((c-1)/4)+1, season: (c-1)%4, reign: meta.reign, f, clues, redFound,
    bclues: ()=>meta.clues.filter(x=>x[0]==="B").length, chains:Object.keys(run.chain||{}), R:run.v.R, J:run.v.J, B:run.v.B, H:run.v.H }, extra||{});
}
function ok(meta, run, cond){ if(!cond) return true; try{ return !!compile(cond)(ctxOf(meta,run)); }catch(e){ return false; } }

function newMeta(){
  return { ver:1, reign:0, years:0, clues:[], redFound:[], books:[], seen:{}, last:null, tut:false,
           trueDone:null, burned:false, opened:false, f2:false };
}
function king(meta, n){ const k=KINGS[((n||meta.reign)-1)%KINGS.length]; return {myo:k[0], gun:k[1]}; }
function totalClues(meta){ return meta.clues.length + meta.redFound.length; }
const TRUE_ENDS=["E18","E19","E20"];
// 진엔딩 셋을 모두 볼 때까지는 즉위할 때마다 사고로 가는 길이 다시 열린다
function trueReady(meta){ return totalClues(meta) >= 8 && !TRUE_ENDS.every(e=>meta.seen[e]); }

/* ── 치세 시작 ── */
function newRun(meta, opts){
  meta.reign++;
  const run = { v:{R:50,J:50,B:50,H:50}, c:0, f:{}, recent:[], forced:[], chain:{}, chainsDone:[], warned:[],
    lines:[], end:null, endVia:null, queue:[], cur:null, f3:0, r6:false, hu:0, skDone:false };
  if(!meta.tut) run.queue.push("T1","T2","T3");
  if(trueReady(meta)) run.queue.push("SK-1");
  else startQueue(meta, run);
  return run;
}
function startQueue(meta, run){
  if(meta.reign>=2 && meta.last==="dep") run.queue.push("F3");
  if(meta.reign>=2 && meta.last==="die") run.queue.push("F4");
  run.queue.push("F1");
  if(meta.reign>=2) run.queue.push("RM-1?");
}
function seasonOf(meta, run){
  const c=Math.max(1,run.c), y=Math.floor((c-1)/4)+1, s=(c-1)%4;
  const k=king(meta);
  return { year:y, season:s, label:`${ganji(meta.years+y-1)}년 ${SEASONS[s]}`, reignLabel:`${k.myo} ${y===1?"즉위년":y+"년"}` };
}

/* ── 다음 카드 ── */
function draw(meta, run, rng){
  while(run.queue.length){
    let id = run.queue.shift();
    if(id==="RM-1?"){ if(ok(meta,run,D.cards["RM-1"].cond)) { id="RM-1"; } else continue; }
    if(!/^T\d$/.test(id)) run.c++;
    run.cur=id; return id;
  }
  run.c++;
  if(run.c > CAP+1){ run.cur=null; return null; }
  // 1) 단서 카드 강제
  if(run.forced.length){ const id=run.forced.shift(); run.cur=id; return id; }
  // 2) 상황 반응
  for(const k of M){
    const x=run.v[k];
    for(const [side,cond,i] of [["low",x<=15,0],["high",x>=85,1]]){
      const key=k+side;
      if(cond && !run.warned.includes(key)){ run.warned.push(key); run.cur=WARN[k][i]; return run.cur; }
      // 위급 카드는 한 치세에 한 번씩만 (다시 회복해도 다시 나오지 않는다)
    }
  }
  // 3) 예정된 연쇄
  for(const n in run.chain){ const [step,at]=run.chain[n]; if(at<=run.c){ run.cur=`${n}-${step+1}`; return run.cur; } }
  // 4) 일반 뽑기 (연쇄 시작 포함)
  const pool = D.general.filter(id=>!run.recent.includes(id) && ok(meta,run,D.cards[id].cond));
  if(Object.keys(run.chain).length<2){
    for(const n in D.chains) if(!(n in run.chain) && !run.chainsDone.includes(n) && ok(meta,run,D.chains[n].cond)) pool.push("CH:"+n);
  }
  let pick = pool[Math.floor(rnd(rng)*pool.length)];
  if(!pick){ pick = D.general[Math.floor(rnd(rng)*D.general.length)]; }
  if(pick.startsWith("CH:")){ const n=pick.slice(3); run.chain[n]=[0,run.c]; pick=`${n}-1`; }
  run.cur=pick; return pick;
}

/* ── 선택 ── */
function applyD(run, d){ for(const k in d) run.v[k]+=d[k]; }
function addLine(run, t, red, rid){ if(t) run.lines.push(red? {t, red, rid} : {t}); }
function checkEnd(run){
  if(run.end) return;
  for(const k of M){ if(run.v[k]<=0){ run.end=EXT[k+"0"]; return; } if(run.v[k]>=100){ run.end=EXT[k+"100"]; return; } }
}
function decide(meta, run, id, side, rng){
  const card = D.cards[id] || TUT[id], o = card[side], ev = { r:o.r||"", rec:o.rec||"", clue:null, red:null, next:null };
  run.cur=null;
  if(/^T\d$/.test(id)){ if(id==="T3") meta.tut=true; return ev; }
  // 진엔딩 연쇄
  if(card.kind==="sk"){
    const n=+id.split("-")[1];
    if(id==="SK-1" && side==="no"){ startQueue(meta, run); run.skDone=true; return ev; }
    if(id==="SK-7" && side==="yes"){ run.end="E18"; return ev; }
    if(id==="SK-8"){ run.end= side==="yes"?"E19":"E20"; return ev; }
    run.queue.unshift(`SK-${n+1}`); run.c--; // 사고에서는 절기가 흐르지 않는다
    return ev;
  }
  applyD(run, o.d);
  if(id==="F3"){ run.f3++; if(side==="no" && run.f3<2){ run.queue.unshift("F3"); ev.r=o.r; } addLine(run, side==="yes"||run.f3>=2? "반정으로 대통을 이었다.":""); }
  else if(id==="F1"){ addLine(run, "즉위 교서를 반포하였다."); }
  else if(id==="F4"){ addLine(run, side==="yes"? "대행대왕의 국상을 삼년상으로 치르고 즉위하였다." : "대행대왕의 국상을 기년상으로 줄이고 즉위하였다."); }
  else if(card.kind==="chain") playChain(meta, run, card, side, ev, rng);
  else {
    if(!card.forced && card.kind!=="warn") { run.recent.push(id); if(run.recent.length>20) run.recent.shift(); }
    if(o.fx){
      const env = { f:run.f,
        red:(r)=>{ ev.red=r; },
        clue:(c)=>{ if(!meta.clues.includes(c)){ meta.clues.push(c); ev.clue=c; } },
        force:(c)=>{ run.forced.push(c); } };
      compile(o.fx, true)(env);
    }
    // 실록 한 줄 (붉은 먹 카드는 덧쓴 문장을 함께)
    if(id==="RM-4"){ run.r6=true; addLine(run, o.rec); }
    else if(ev.red && o.red) addLine(run, o.rec, o.red, ev.red);
    else addLine(run, o.rec);
    if(id.startsWith("KJ-") && side==="yes") run.lines[run.lines.length-1].kj=true;
  }
  checkEnd(run);
  if(!run.end && run.c>=CAP+1){ run.end="E14"; run.endVia="long"; }
  return ev;
}
function playChain(meta, run, card, side, ev, rng){
  const n=card.chain, step=card.step-1, last=step===3, y=side==="yes";
  const nextAt=()=>run.c+1+Math.floor(rnd(rng)*3);
  if(n==="BM"){
    if(!last){ if(y) run.hu++; run.chain[n]=[step+1,nextAt()]; addLine(run, card[side].rec); return; }
    delete run.chain[n]; run.chainsDone.push(n);
    if(y){ run.end="E12"; return; }
    if(run.hu>=2){ applyD(run,{J:8}); run.forced.push("B6"); ev.r=card.no.r; addLine(run, card.no.rec); }
    else { applyD(run,{J:-20,B:-15}); ev.r=card.no.r2; addLine(run, "북국 황제의 부름을 거절하니 그해 겨울 국경의 고을 셋이 불탔다."); }
    return;
  }
  if(y){
    if(n==="SA" && step===1){ addLine(run, card.yes.rec, "이날의 기록은 없다.", "R4"); ev.red="R4"; }
    else addLine(run, card.yes.rec);
    if(last){ run.end=D.chains[n].end; if(n==="SU") run.endVia="abdicate"; delete run.chain[n]; run.chainsDone.push(n); return; }
    run.chain[n]=[step+1,nextAt()];
  } else {
    addLine(run, card.no.rec);
    if(last && n==="SA") run.end="E09";
    delete run.chain[n]; run.chainsDone.push(n);
  }
}

/* ── 치세의 끝: 책 한 권 ── */
function finish(meta, run){
  const e=run.end, k=king(meta), y=seasonOf(meta,run).year;
  const E=D.ends[e];
  const special = ["E18","E19","E20"].includes(e);
  meta.seen[e]=(meta.seen[e]||0)+1;
  if(special){ meta.trueDone=e; if(e==="E20") meta.burned=true; meta.years+=y; return null; }
  const dep=DEPOSED.has(e);
  const name = e==="E09"? "" : dep? `${k.gun} 일기` : `${k.myo} 실록`;
  let lines = run.lines.slice();
  if(run.r6){ const kj=lines.filter(l=>l.kj); lines=lines.filter(l=>!l.kj);
    lines.push({t: kj.length? kj.map(l=>l.t).join(" ") : "격쟁을 들은 기록이 여럿 있었다.", red:"이해에는 아무도 징을 치지 않았다.", rid:"R6"}); }
  let sil = fill(E.sil, k);
  if(dep) lines.push({t:sil, red:"왕이 무도하여 신민이 등을 돌렸다.", rid:"R5"});
  else if(POISON.has(e)) lines.push({t:POISON_TRUE[e], red:sil, rid:"R5"});
  else lines.push({t:sil});
  if(e==="E09"){ const r4=lines.find(l=>l.rid==="R4"); lines=[{t: r4? r4.t : "입시 사관을 편전에서 물리쳤다.", red:"이 권은 비어 있다.", rid: r4? "R4": null, blank:true}]; }
  const book = { no:meta.reign, end:e, name, myo:k.myo, gun:k.gun, years:y, dep, lines };
  meta.books.push(book);
  meta.last = dep || e==="E09" ? "dep" : "die";
  meta.years += y;
  return book;
}
const JOSA={"가":"이","를":"을","는":"은","와":"과","로":"으로"};
function fill(t, k, next){ return (t||"").replace(/〔(군호|묘호)〕(가|를|는|와|로)(?![가-힣])|〔(군호|묘호)〕(가|를|는|와)/g,(m,a,b,c,d)=>{ const t2=a||c, j=b||d; return (t2==="군호"?k.gun:k.myo)+JOSA[j]; }).replace(/〔군호〕/g,k.gun).replace(/〔묘호〕/g,k.myo).replace(/〔다음 임금〕/g, next||"새 임금"); }
function findRed(meta, rid){ if(!rid || meta.redFound.includes(rid)) return false; meta.redFound.push(rid); return true; }

/* ── 화면에 보일 카드 (치세에 맞게 채움) ── */
function view(meta, run, id){
  const base = D.cards[id] || TUT[id]; const c = JSON.parse(JSON.stringify(base)); const k=king(meta);
  const sub = t=>fill(t, k);
  c.body = c.body.map(([cls,t])=>[cls, sub(t)]);
  if(id==="F1"){
    const prev = meta.reign>=2 ? king(meta, meta.reign-1) : null;
    const first = meta.reign<2 ? "하늘이 이 나라를 어여삐 여기지 않아 선왕께서 일찍 떠나시니" :
                  meta.last==="dep" ? "앞선 임금이 덕을 잃어 종묘와 사직이 위태로우니" : "대행대왕께서 승하하시니";
    const tails=["후일 이 글을 읽는 자는 —","후일 이 글을 읽는 자는 부디 —","후일 이 글을 읽는 자는 부디 이 기록을 —","후일 이 글을 읽는 자는 부디 이 기록을 고치지 —"];
    const tail = tails[Math.min(3, meta.reign-1)];
    c.who="입시 {사관} 탁 씨"; c.fig="sagwan";
    c.body=[["narr","구석의 사관이 붓을 내려놓고 두루마리 하나를 바친다. “{즉위 교서}이옵니다. 어보를 찍으시면 팔도에 {반포}하옵니다.”"],
            ["edict",`${first}, 과인이 부족한 몸으로 대통을 잇는다. 백성은 나의 근본이요, 기록은 나의 거울이다. ${tail}`],
            ["narr","마지막 줄은 먹이 번져 읽을 수 없다."]];
    c.yes.r="교서가 팔도로 내려간다."; c.no.r="사관이 두루마리를 물렸다가 곧 다시 바친다. “고칠 데가 없사옵니다.” 한 글자도 다르지 않은 교서가 반포된다.";
    if(prev) c.prev=prev;
  }
  if(id==="F3"){ const p=king(meta, meta.reign-1); c.body=c.body.map(([cls,t])=>[cls,t.replace(k.gun,p.gun)]); if(run.f3>=1){ c.body.unshift(["narr","공신들이 물러나지 않고 다시 엎드린다."]); c.no.r="공신들이 끝내 물러나지 않는다. 어보가 손에 쥐여진다."; } }
  return c;
}

/* ── 튜토리얼 ── */
const TUT = {
 T1:{id:"T1",kind:"tut",who:"{상선} 홍득수 · 가르침 하나",fig:"sangseon",
   body:[["narr","늙은 상선이 어린 왕 곁에 엎드려 아뢴다."],["","“전하, 올라오는 일을 받아들이실 때는 어보를 찍으시고, 물리치실 때는 붓으로 먹칠하시옵소서.”"],
         ["","“어보나 붓을 한 번 누르시면 어찌 될지 미리 보이옵고, 한 번 더 누르시면 그대로 정해지옵니다.”"],["narr","어보든 붓이든 두 번 눌러 보시오."]],
   yes:{a:"어보를 찍는다",d:{},r:"“바로 그것이옵니다. 찍으신 것은 무르지 못하옵니다.”"},
   no:{a:"붓을 긋는다",d:{},r:"“바로 그것이옵니다. 그으신 먹은 지우지 못하옵니다.”"}},
 T2:{id:"T2",kind:"tut",who:"{상선} 홍득수 · 가르침 둘",fig:"sangseon",
   body:[["","“저 위의 주판은 왕실과 조정, 백성과 하늘의 마음을 셈하옵니다.”"],["","“어보나 붓을 한 번 누르시면 움직일 줄의 쪽지가 들썩이고 알이 떨리옵니다.”"],
         ["","“어느 줄이든 알이 한쪽 끝에 모두 몰리면, 전하의 치세는 거기서 끝나옵니다. 빈 쪽으로 모두 몰려도 마찬가지이옵니다.”"],["narr","한 번 눌러 흔들리는 줄을 보고, 다시 눌러 정하시오. 연습이라 주판은 그대로다."]],
   yes:{a:"왕실을 돌본다",d:{R:8},r:"“쪽지 귀퉁이에 붉은 먹이 번지거든 그 줄을 살피시옵소서. 끝이 가깝다는 뜻이옵니다.”"},
   no:{a:"백성을 돌본다",d:{B:8},r:"“쪽지 귀퉁이에 붉은 먹이 번지거든 그 줄을 살피시옵소서. 끝이 가깝다는 뜻이옵니다.”"}},
 T3:{id:"T3",kind:"tut",who:"{상선} 홍득수 · 가르침 셋",fig:"sangseon",
   body:[["","“전하께서 정하시면 종이 아래 감춰진 뒷일이 찢겨 드러나옵니다.”"],["","“모든 일은 사관이 {실록}에 적사옵니다. 치세가 끝나면 그 실록은 서고에 꽂히옵니다.”"],
         ["narr","점선이 그어진 낱말을 누르면 풀이가 뜬다. 오른쪽 위 쪽지로 소리와 진동을 켜고 끌 수 있다."],["","“이제 즉위하실 시각이옵니다.”"]],
   yes:{a:"즉위하겠다",d:{},r:"멀리서 북소리가 울린다."},no:{a:"즉위하겠다",d:{},r:"멀리서 북소리가 울린다."}}
};

root.EoboEngine = { newMeta, newRun, draw, decide, finish, view, findRed, seasonOf, king, totalClues, trueReady, fill,
  CLUES, DEPOSED, POISON, KINGS, CAP, TUT, ganji };
})(typeof window!=="undefined"? window : globalThis);
