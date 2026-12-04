/*THEME-START*/
/* Light is the default whatever the phone's setting; Dark or Auto only when picked on Progress. Own key, lasa_v1 untouched. */
const PKEY = "lasa_prefs_v1";
function getTheme(){ try{ const p = JSON.parse(localStorage.getItem(PKEY)||"{}"); if(p && (p.theme==="dark"||p.theme==="auto"||p.theme==="light")) return p.theme; }catch(e){} return "light"; }
const _mq = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
function applyTheme(){ const t = getTheme(), eff = t==="auto" ? (_mq && _mq.matches ? "dark" : "light") : t;
  document.documentElement.setAttribute("data-theme", eff);
  const m = document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute("content", eff==="dark" ? "#16181b" : "#f4f4f1"); }
function setTheme(t){ let p = {}; try{ p = JSON.parse(localStorage.getItem(PKEY)||"{}") || {}; }catch(e){} p.theme = t; try{ localStorage.setItem(PKEY, JSON.stringify(p)); }catch(e){} applyTheme(); }
if(_mq){ const f = () => { if(getTheme()==="auto") applyTheme(); }; _mq.addEventListener ? _mq.addEventListener("change", f) : _mq.addListener && _mq.addListener(f); }
applyTheme();
/*THEME-END*/
/*NOZOOM-START*/
(function(){
  var stop=function(e){ e.preventDefault(); };
  ["gesturestart","gesturechange","gestureend"].forEach(function(ev){ document.addEventListener(ev, stop, {passive:false}); });
  var last=0, sx=0, sy=0, st=0, multi=false;
  document.addEventListener("touchstart", function(e){
    if(e.touches.length>1){ multi=true; return; }
    multi=false; sx=e.touches[0].clientX; sy=e.touches[0].clientY; st=Date.now();
  }, {passive:true});
  document.addEventListener("touchmove", function(e){ if(e.touches.length>1 && e.cancelable) e.preventDefault(); }, {passive:false});
  document.addEventListener("touchend", function(e){
    if(multi || e.touches.length) return;
    var t=e.changedTouches[0], now=Date.now();
    var tap = t && Math.abs(t.clientX-sx)<10 && Math.abs(t.clientY-sy)<10 && now-st<300;
    if(!tap){ last=0; return; }
    var tg=e.target;
    if(tg && tg.closest && tg.closest("input,textarea,select")){ last=0; return; }
    if(last && now-last<300 && e.cancelable){
      e.preventDefault();               // stops double-tap-to-zoom
      if(tg && tg.dispatchEvent) tg.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,view:window}));  // the second tap still counts as a tap
      last=0;
    } else last=now;
  }, {passive:false});
})();
/*NOZOOM-END*/
/*PINBAR-START*/
/* Keep the bottom bar on the visible bottom edge. iOS can leave the layout viewport shorter than the screen
   (after the keyboard closes, or when the page ended up zoomed out), which made the fixed bar float mid-screen. */
(function(){
  var vv = window.visualViewport, root = document.documentElement, meta = document.querySelector('meta[name=viewport]');
  var typing = function(){ var a = document.activeElement; return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
  var pin = function(){
    var kb = typing(); document.body && document.body.classList.toggle("kb-open", kb);
    if(!vv){ return; }
    var d = window.innerHeight - (vv.offsetTop + vv.height);
    if(kb || Math.abs(d) < 1) d = 0;
    root.style.setProperty("--vvb", Math.round(d) + "px");
  };
  var rescale = function(){ if(!vv || !meta || vv.scale > 0.99) return; var c = meta.content; meta.content = c + ", minimum-scale=1"; setTimeout(function(){ meta.content = c; pin(); }, 60); };
  if(vv){ vv.addEventListener("resize", pin); vv.addEventListener("scroll", pin); }
  window.addEventListener("resize", pin); window.addEventListener("orientationchange", function(){ setTimeout(function(){ rescale(); pin(); }, 300); });
  window.addEventListener("pageshow", function(){ rescale(); pin(); });
  document.addEventListener("focusin", pin);
  document.addEventListener("focusout", function(){ setTimeout(function(){ if(!typing()){ window.scrollTo(window.scrollX, window.scrollY); rescale(); } pin(); }, 80); });
  document.addEventListener("visibilitychange", function(){ if(!document.hidden){ rescale(); pin(); } });
  pin();
})();
/*PINBAR-END*/
(function(){
"use strict";
const D = window.APP_DATA, AB = window.AUDIO_BASE || "audio/";
const $ = (s, el=document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const KEY = "lasa_v1";
const DEF = {rate:1, voice:"native", newPerDay:25, pool:"all", fs:22, sayOnTap:true};
let stored = {}; try { stored = JSON.parse(localStorage.getItem(KEY)||"{}"); } catch(e) {}
const S = Object.assign({saved:[], srs:{}, progress:{}, rp:{}, bm:null, sessions:[], lookups:{}, adapt:null, mode:"auto", todayPick:null}, stored);
S.settings = Object.assign({}, DEF, S.settings);
if(!S.settings.npd25){ S.settings.newPerDay = 25; S.settings.npd25 = 1; } // one-time move to the new default of 25
if(!Array.isArray(S.removed)) S.removed = [];
if(!S.view || typeof S.view!=="object") S.view = {};
if(!S.adapt) S.adapt = {level:1, start:null, last:null, hist:[]};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e) {} };
document.documentElement.style.setProperty("--fs", S.settings.fs + "px");
const masterW = new Map(), masterAll = [];
D.master.words.forEach(w => { masterW.set(w.sv.toLowerCase(), w); masterAll.push(Object.assign({kind:"word", src:"list"}, w)); });
D.master.phrases.forEach(w => masterAll.push(Object.assign({kind:"phrase", src:"list"}, w)));
const cleanNote = n => String(n||"").replace(/\s*\|?\s*set:.*$/i,"").trim();
const isRemoved = sv => S.removed.includes(String(sv).toLowerCase());
let _deck = null;
const SUF = new Set(["n","en","et","t","na","erna","arna","orna","ar","er","or","s","a","e","ens","ets","ns","as","de","ade","at","ande"]);
function deckSet(){ if(_deck) return _deck; _deck = new Set(); S.saved.forEach(x => { if(x.kind!=="sentence") _deck.add(x.sv.toLowerCase()); }); masterAll.forEach(x => { const k=x.sv.toLowerCase(); if(!isRemoved(k)) _deck.add(k); }); return _deck; }
function inDeck(w){ const D_ = deckSet(); if(D_.has(w)) return true;
  for(let i=Math.max(3,w.length-5); i<w.length; i++){ const b=w.slice(0,i), suf=w.slice(i); if(SUF.has(suf) && b.length>=4 && D_.has(b)) return true; if(b.length>=3 && ["ar","ade","at","ande","as"].includes(suf) && D_.has(b+"a") ) return true; }
  return false; }
function deckChanged(){ _deck = null; }
const isSaved = sv => S.saved.some(x => x.sv.toLowerCase() === sv.toLowerCase());
function toast(t){ const el=$(".toast"); el.textContent=t; el.classList.add("show"); clearTimeout(toast.t); toast.t=setTimeout(()=>el.classList.remove("show"),1800); }

/* ---------- dates & spaced repetition ---------- */
const iso = t => t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0");
const today = () => iso(new Date());
const addDays = (d,n) => { const [y,m,dd]=d.split("-").map(Number); return iso(new Date(y,m-1,dd+n)); };
const daysBetween = (a,b) => Math.round((new Date(b+"T12:00")-new Date(a+"T12:00"))/864e5);
const fmtDate = d => { const diff = daysBetween(today(), d); if(diff<=0) return "today"; if(diff===1) return "tomorrow"; if(diff<7) return "in "+diff+" days"; if(diff===7) return "in 1 week"; return new Date(d+"T12:00").toLocaleDateString(undefined,{month:"short",day:"numeric"}); };
// Missed -> back in 3 days. Known -> 1 week, 2 weeks, 1 month, 2 months, 4 months. Never the next day, never twice in a day.
const STEPS = [7, 14, 30, 60, 120];
const keyOf = x => x.sv.toLowerCase();
function grade(item, ok){
  const k = keyOf(item), t = today();
  const r = S.srs[k] || {box:0, seen:t, hist:[]};
  if(ok){ r.due = addDays(t, STEPS[Math.min(r.box, STEPS.length-1)]); r.box++; if(!S.removed.includes(k)) S.removed.push(k); S.saved = S.saved.filter(y => keyOf(y)!==k); deckChanged(); }
  else { r.box = 0; r.due = addDays(t, 3); }
  r.last = t; r.hist = (r.hist||[]).concat([[t, ok?1:0]]).slice(-20);
  S.srs[k] = r; save(); return r.due;
}
function pool(){
  const saved = S.saved.filter(x=>!isRemoved(x.sv)).map(x => Object.assign({src:"saved"}, x));
  if(S.settings.pool === "saved") return saved;
  const ws = masterAll.filter(x=>x.kind==="word"&&!isRemoved(x.sv)), ps = masterAll.filter(x=>x.kind==="phrase"&&!isRemoved(x.sv)), mix=[];
  for(let i=0;i<Math.max(ws.length,ps.length);i++){ if(ws[i]) mix.push(ws[i]); if(ps[i]) mix.push(ps[i]); }
  if(S.settings.pool === "list") return mix;
  const seen = new Set(), out = [];
  saved.concat(mix).forEach(x => { const k=keyOf(x); if(!seen.has(k)){ seen.add(k); out.push(x);} });
  return out;
}
function sessionItems(){
  const t = today(), P = pool();
  const due = P.filter(x => { const r=S.srs[keyOf(x)]; return r && r.due && r.due <= t && r.last !== t; })
               .sort((a,b)=>S.srs[keyOf(a)].due.localeCompare(S.srs[keyOf(b)].due));
  const newToday = Object.values(S.srs).filter(r => r.seen === t).length;
  const slots = Math.max(0, S.settings.newPerDay - newToday);
  const fresh = P.filter(x => !S.srs[keyOf(x)]).slice(0, slots);
  return {due, fresh, newToday};
}
function upcoming(){
  const P = new Set(pool().map(keyOf)), t=today(), days=[];
  for(let i=1;i<=7;i++){ const d=addDays(t,i); days.push({d, n:Object.entries(S.srs).filter(([k,r])=>P.has(k)&&r.due===d).length}); }
  return days;
}

/* ---------- books, levels, readings ---------- */
const WCLASS = D.wclass || "A-Za-zÀ-ÖØ-öø-ÿ";
const SPLIT = new RegExp("["+WCLASS+"]+|[^"+WCLASS+"]+", "g"), ISW = new RegExp("^["+WCLASS+"]+$");
const READINGS = [], RMAP = {};
D.books.forEach(b => b.readings.forEach(r => { r.book = b; RMAP[r.id] = r; if(b.tab==='novels') READINGS.push(r); }));
READINGS.sort((a,b)=>a.day-b.day);
const GOLF = D.books.filter(b=>b.golf).flatMap(b=>b.readings);
const LEVELS = [null,
  {code:"A2", name:"Level 1", desc:"simpler version"},
  {code:"A2+", name:"Level 2", desc:"simpler version, every third sentence harder"},
  {code:"B1−", name:"Level 3", desc:"harder version, every third sentence simpler"},
  {code:"B1", name:"Level 4", desc:"harder version"}];
const lvl = () => Math.min(4, Math.max(1, S.adapt.level||1));
// which version a sentence uses at a level (sentences are aligned 1:1 between versions)
const levelMix = (L, i) => L<=1 ? "s" : L>=4 ? "h" : L===2 ? (i%3===2?"h":"s") : (i%3===0?"s":"h");
const modeLevel = mode => mode==="s" ? 1 : mode==="h" ? 4 : lvl();
const countW = s => (s.match(new RegExp("["+WCLASS+"]+","g"))||[]).length;
function readingWords(r, L){ return r.sents.reduce((n,s,i)=>n+countW(s[levelMix(L,i)].sv), 0); }
function pace(){ // words per minute from the last 14 days of reading, else a beginner default
  const from = addDays(today(), -14); let w=0, sec=0;
  S.sessions.forEach(x=>{ if(x.d>=from && x.sec>=30){ w+=x.words; sec+=x.sec; } });
  return (w>=300 && sec>=180) ? Math.max(25, Math.min(160, w/(sec/60))) : 60;
}
const estMin = words => Math.max(1, Math.round(words / pace()));
function expand(sv, ph, cg){
  const toks = [];
  (sv.match(SPLIT)||[]).forEach(t => {
    if(ISW.test(t)){ const w=t.toLowerCase(), e=D.lex[w]||["",""]; const o={t, w, g:e[0]||"(no gloss yet)", a:e[1]}; if(e[2]) o.m=1; toks.push(o); }
    else toks.push({t});
  });
  const wi = []; toks.forEach((x,k)=>{ if(x.w) wi.push(k); });
  /* contextual glosses: cg is a flat [wordIndex, glossId, ...] list picked for this very sentence */
  if(cg && D.cgl) for(let c=0;c<cg.length;c+=2){ const k = wi[cg[c]]; if(k!=null && toks[k] && D.cgl[cg[c+1]]) toks[k].g = D.cgl[cg[c+1]]; }
  const phrases = (ph||[]).map(p => ({sv:p.sv, en:p.en, m:p.m, idx:p.wi.map(j=>wi[j])}));
  phrases.forEach(p=>{ if(p.m) p.idx.forEach(k=>{ if(toks[k]){ toks[k].mp=1; toks[k].pk=String(p.sv).toLowerCase(); } }); });
  return {toks, ph:phrases};
}
function makeView(r, mode){
  const L = modeLevel(mode);
  const sentences = r.sents.map((s,i)=>{ const v=levelMix(L,i), x=s[v], e=expand(x.sv, x.ph, x.cg); return {sv:x.sv, en:x.en||s.en, a:x.a, toks:e.toks, ph:e.ph, v}; });
  const words = sentences.reduce((n,s)=>n+s.toks.filter(t=>t.w).length,0);
  return {kind:"reading", id:r.id, r, title:r.title, en:r.en, emoji:r.book.emoji, level:LEVELS[L].code, L, mode, sentences, words};
}
const rp = id => (S.rp[id] = S.rp[id] || {max:-1, done:0, chk:{}});

/* ---------- audio ---------- */
const audio = new Audio(); audio.preload = "auto";
let svVoice = null;
function pickVoice(){ const vs = (window.speechSynthesis && speechSynthesis.getVoices()) || []; const sv = vs.filter(v => /^sv/i.test(v.lang));
  svVoice = sv.find(v=>/premium|enhanced|alva|klara|oskar/i.test(v.name)) || sv[0] || null; }
if(window.speechSynthesis){ pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
let token = 0;
function stopAll(){ token++; try{ audio.pause(); }catch(e){} if(window.speechSynthesis) speechSynthesis.cancel(); }
function speakTTS(text, onend, my){
  if(!window.speechSynthesis){ onend && onend(); return; }
  const u = new SpeechSynthesisUtterance(text.replace(/[”“]/g,""));
  u.lang = "sv-SE"; if(svVoice) u.voice = svVoice; u.rate = Math.max(.5, S.settings.rate * .95);
  u.onend = () => { if(my===token) onend && onend(); };
  u.onerror = () => { if(my===token) onend && onend(); };
  speechSynthesis.speak(u);
}
function play(file, text, onend){
  stopAll(); const my = token;
  if(S.settings.voice === "device" || !file){ speakTTS(text, onend, my); return; }
  audio.onended = () => { if(my===token) onend && onend(); };
  audio.onerror = () => { if(my===token){ audio.onerror=null; speakTTS(text, onend, my);} };
  audio.src = AB + file;
  audio.defaultPlaybackRate = S.settings.rate; audio.playbackRate = S.settings.rate;
  audio.preservesPitch = true; audio.webkitPreservesPitch = true;
  const p = audio.play(); if(p && p.catch) p.catch(err => { if(my===token && err && err.name!=="AbortError") speakTTS(text, onend, my); });
}
const IC = {"prev": '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>', "next": '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>', "play": '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>', "pause": '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>', "mic":'<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z"/></svg>'};
const LI = {"brain":'<path d="M9.5 3A3.5 3.5 0 0 0 6 6.5 3.5 3.5 0 0 0 3.5 12 3.5 3.5 0 0 0 6 17.5 3.5 3.5 0 0 0 9.5 21c1.4 0 2.5-1.1 2.5-2.5v-13A2.5 2.5 0 0 0 9.5 3z"/><path d="M14.5 3A3.5 3.5 0 0 1 18 6.5a3.5 3.5 0 0 1 2.5 5.5 3.5 3.5 0 0 1-2.5 5.5 3.5 3.5 0 0 1-3.5 3.5c-1.4 0-2.5-1.1-2.5-2.5"/>',"grid":'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',"hash":'<path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18"/>',"eye":'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',"shapes":'<circle cx="7" cy="7" r="4"/><rect x="13" y="13" width="8" height="8" rx="1"/><path d="M17 3l4 7h-8z"/><path d="M3 21l4-7 4 7z"/>',"type":'<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',"repeat":'<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',"cal":'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/>',"book":'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',"cards":'<rect x="3" y="7" width="14" height="14" rx="2"/><path d="M7 3h12a2 2 0 0 1 2 2v12"/>',"chart":'<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',"flag":'<path d="M5 22V3"/><path d="M5 4h11l-2 4 2 4H5"/>',"cap":'<path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>',"vol":'<path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',"x":'<path d="M18 6 6 18M6 6l12 12"/>',"lock":'<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',"check":'<path d="M20 6 9 17l-5-5"/>',"bmk":'<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',"print":'<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',"down":'<path d="M12 3v12m-5-5 5 5 5-5M5 21h14"/>',"tax":'<path d="M5 2h14v20l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/>',"law":'<path d="M12 3v18M7 21h10M5 7h14"/><path d="m5 7-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',"biz":'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18"/>',"calc":'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h8"/>',"tree":'<path d="M12 2 5 12h4l-3 5h12l-3-5h4z"/><path d="M12 17v5"/>',"eng":'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',"compass":'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',"doc":'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',"wave":'<path d="M2 12h2M6 8v8M10 5v14M14 8v8M18 10v4M22 12h-2"/>',"play":'<path d="M7 4v16l13-8z"/>',"mic":'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/>'};
const li = (n, sz=18) => `<svg class="li" width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LI[n]||LI.doc}</svg>`;
const bookIcon = b => li(b.tab==="novels"?"book":b.tab==="golf"?"flag":b.kind!=="orig"?"doc":({Tax:"tax",Law:"law",Business:"biz",Investing:"chart",Finance:"calc",Forestry:"tree",Engineering:"eng",Career:"compass"})[b.cat]||"doc", 22);
const RATES = [1, .85, .7, .55];

/* ---------- reading sessions (pace + lookups) ---------- */
let sess = null, lastAct = Date.now(), tick = null;
["click","scroll","keydown","touchstart","wheel"].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, {passive:true}));
function startSession(view){
  endSession();
  if(!S.adapt.start) { S.adapt.start = today(); save(); }
  sess = {id:view.id, kind:view.kind, d:today(), L:view.L||0, mode:view.mode||"", sec:0, max:-1, saves:0, looks:0, view};
  tick = setInterval(() => {
    if(!sess) return;
    const active = document.visibilityState === "visible" && (Date.now()-lastAct < 120000 || !audio.paused || player.playing);
    if(active) sess.sec++;
    if(sess.sec && sess.sec % 15 === 0) flushSession(false);
  }, 1000);
}
function sessWords(x){ if(x.max<0) return 0; return x.view.sentences.slice(0, x.max+1).reduce((n,s)=>n+s.toks.filter(t=>t.w).length,0); }
function flushSession(final){
  if(!sess) return;
  const rolled = sess.d !== today(); // crossed midnight: save the old day's record, then continue in a fresh one
  const rec = {id:sess.id, kind:sess.kind, d:sess.d, L:sess.L, mode:sess.mode, sec:sess.sec, max:sess.max, words:sessWords(sess), saves:sess.saves, looks:sess.looks};
  const i = S.sessions.findIndex(x=>x._k===sess._k);
  if(rec.sec >= 20 || rec.saves || rec.looks){
    if(!sess._k) sess._k = Date.now()+"-"+Math.random().toString(36).slice(2,6);
    rec._k = sess._k;
    if(i>=0) S.sessions[i] = rec; else S.sessions.push(rec);
    if(S.sessions.length > 400) S.sessions = S.sessions.slice(-400);
    save();
  }
  if(final){ clearInterval(tick); tick=null; sess=null; }
  else if(rolled){ Object.assign(sess, {d:today(), sec:0, saves:0, looks:0, _k:null}); }
}
function endSession(){ if(sess) flushSession(true); }
document.addEventListener("visibilitychange", () => { if(document.visibilityState==="hidden") flushSession(false); });
addEventListener("pagehide", () => flushSession(false));
function noteSeen(i){
  if(!sess) return;
  if(i > sess.max) sess.max = i;
  const v = player.story; if(!v) return;
  if(v.kind==="reading"){ const p = rp(v.id); if(i > p.max){ p.max = i; } if(p.max >= v.sentences.length-1 && !p.done){ p.done = 1; p.doneOn = today(); toast("Finished! Try the quick check below."); } }
  else S.progress[v.id] = Math.max(S.progress[v.id]||0, i+1);
  S.bm = {id:v.id, kind:v.kind, i, t:Date.now()}; save();
}

/* ---------- weekly level adjustment ---------- */
// Once a week: step up, stay, or step down by at most one level, using pace and saved/looked-up words per 100 words.
const RULE = {minWords:300, minSessions:2, upWpm:70, upSaves:2.5, upLooks:8, downWpm:35, downSaves:6, downLooks:15};
function weekStats(from, to){
  const xs = S.sessions.filter(x => x.d >= from && x.d < to);
  const words = xs.reduce((n,x)=>n+x.words,0), sec = xs.reduce((n,x)=>n+x.sec,0);
  const saves = xs.reduce((n,x)=>n+x.saves,0), looks = xs.reduce((n,x)=>n+x.looks,0);
  const min = sec/60, wpm = min ? words/min : 0;
  return {n:xs.length, words, min, wpm, saves, looks, sp:words? saves*100/words:0, lp:words? looks*100/words:0, xs, readings:new Set(xs.map(x=>x.id)).size};
}
function wordsReadIn(xs){
  const set = new Set();
  xs.forEach(x => {
    let sents = null;
    if(x.kind==="reading" && RMAP[x.id]) sents = RMAP[x.id].sents.map((s,i)=>s[levelMix(x.L||1, i)].sv);
    else { const st = D.stories.find(s=>s.id===x.id); if(st) sents = st.sentences.map(s=>s.sv); }
    if(!sents) return;
    sents.slice(0, x.max+1).forEach(sv => (sv.match(new RegExp("["+WCLASS+"]+","g"))||[]).forEach(w=>set.add(w.toLowerCase())));
  });
  return set;
}
function decide(st, L){
  if(st.words < RULE.minWords || st.n < RULE.minSessions)
    return {to:L, why:`You read ${st.words} words in ${st.n} session${st.n===1?"":"s"} this week. That's not enough to judge, so you stay at ${LEVELS[L].name}.`};
  const facts = `You read ${st.words.toLocaleString()} words in ${Math.round(st.min)} minutes (${Math.round(st.wpm)} words a minute) and saved ${st.sp.toFixed(1)} words per 100 (looked up ${st.lp.toFixed(1)} per 100).`;
  const fast = st.wpm >= RULE.upWpm && st.sp <= RULE.upSaves && st.lp <= RULE.upLooks;
  const slow = st.wpm < RULE.downWpm || st.sp >= RULE.downSaves || st.lp >= RULE.downLooks;
  if(fast && L < 4) return {to:L+1, why:`${facts} You're reading quickly and saving few new words, so the text gets a little harder: ${LEVELS[L+1].name} (${LEVELS[L+1].desc}).`};
  if(slow && L > 1){ const r = st.wpm < RULE.downWpm ? "Reading was slow" : "You saved or looked up many words"; return {to:L-1, why:`${facts} ${r}, so the text gets a little easier: ${LEVELS[L-1].name} (${LEVELS[L-1].desc}).`}; }
  if(fast) return {to:L, why:`${facts} You're already at the hardest level, so you stay at ${LEVELS[L].name}.`};
  if(slow) return {to:L, why:`${facts} You're at the easiest level, so you stay at ${LEVELS[L].name}. Keep going, it gets easier.`};
  return {to:L, why:`${facts} That's a steady pace, so you stay at ${LEVELS[L].name}.`};
}
function weeklyCheck(){
  const A = S.adapt, t = today();
  if(!A.start) return null;
  const from = A.last || A.start;
  if(daysBetween(from, t) < 7) return null;
  flushSession(false);
  const st = weekStats(from, t), L = lvl(), dcs = decide(st, L);
  const before = new Set(), during = new Set();
  Object.entries(S.lookups).forEach(([w,ds]) => { if(ds.some(d=>d<from)) before.add(w); if(ds.some(d=>d>=from && d<t)) during.add(w); });
  const read = wordsReadIn(st.xs);
  const stopped = [...before].filter(w => !during.has(w) && read.has(w)).slice(0, 24);
  const newSaved = S.saved.filter(x => x.added >= from && x.added < t).length;
  const note = {d:t, from, to:t, L0:L, L1:dcs.to, why:dcs.why, words:st.words, min:Math.round(st.min), wpm:Math.round(st.wpm), saves:st.saves, sp:+st.sp.toFixed(1), looks:st.looks, lp:+st.lp.toFixed(1), sessions:st.n, readings:st.readings, newSaved, stopped, seen:0};
  A.level = dcs.to; A.last = t; A.hist.push(note); save();
  return note;
}

/* ---------- routing ---------- */
const app = $("#app");
let pendingNote = null;
function route(){
  brainStop(); document.body.classList.remove("brain-en"); stopAll(); player.playing = false; closeSheet(); endSession(); if(io){ io.disconnect(); io=null; }
  const h = location.hash.slice(1) || "/";
  const m = h.match(/^\/story\/(\w+)/), mr = h.match(/^\/read\/([\w-]+)/);
  const tab = h.startsWith("/vocab") ? "#/vocab" : h.startsWith("/progress") ? "#/progress" : "#/";
  document.querySelectorAll("nav.tabs button").forEach(b=>b.classList.toggle("on", b.dataset.go===tab));
  $("nav.tabs").style.display = (m || mr || h.startsWith("/review") || h.startsWith("/brain/")) ? "none" : "";
  persistView();
  const note = weeklyCheck(); if(note) pendingNote = note;
  { const pb=$('nav.tabs [data-go="#/progress"]'); if(pb) pb.classList.toggle("dot", !!(pendingNote && !pendingNote.seen)); }
  if(mr && RMAP[mr[1]]) return renderReader(makeView(RMAP[mr[1]], (S.view[mr[1]]&&S.view[mr[1]].mode)||S.mode));
  if(m) return renderReader(D.stories.find(s=>s.id===m[1]) || D.stories[0]);
  if(h.startsWith("/ws")){ const mw=h.match(/^\/ws\/(\d{4}-\d\d-\d\d)/); return renderWorksheets(mw?mw[1]:null); }
  if(h.startsWith("/brain/")) return renderBrain(h.split("/")[2]);
  if(h.startsWith("/vocab")) return renderVocab();
  if(h.startsWith("/review")) return renderReview();
  if(h.startsWith("/progress")) return renderProgress();
  renderLibrary();
}
window.addEventListener("hashchange", route);
document.addEventListener("click", e => { const tb = e.target.closest("[data-tab]"); if(tb){ S.tab = tb.dataset.tab; save(); renderLibrary(); window.scrollTo(0,0); return; } const g = e.target.closest("[data-go]"); if(g){ e.preventDefault(); if(location.hash===g.dataset.go) route(); else location.hash = g.dataset.go; } });

/* ---------- library ---------- */
function levelChip(){ const L=lvl(); return `<span class="chip lvl">${LEVELS[L].name} · ${LEVELS[L].code}</span>`; }
function nextCheck(){ const A=S.adapt; if(!A.start) return "Your first level check comes a week after you start reading."; const d=addDays(A.last||A.start,7); return "Next level check "+fmtDate(d)+"."; }
/* true share of a part read: the best of (English translations tapped/shown in any mode, sentences reached), 100 if flagged done. Read-only on lasa_v1. */
function partPct(r){ const n = r.sents.length, p = S.rp[r.id] || {max:-1, done:0}; if(p.done) return 100; if(!n) return 0;
  const v = S.view[r.id], sh = v && v.shown ? Math.max(0, ...Object.values(v.shown).map(a => Array.isArray(a) ? Math.min(100, Math.round(100*a.length/n)) : 0)) : 0;
  return Math.max(sh, Math.min(100, Math.round(100*((p.max||0)+1)/n)) * (p.max>=0 ? 1 : 0)); }
function isRead(r){ return partPct(r) >= 100; }
const isStarted = r => !isRead(r) && (partPct(r) > 0 || (S.rp[r.id] && S.rp[r.id].max >= 0));
/* when a part was last touched, from everything lasa_v1 already holds (view time, bookmark, sessions, done date) */
function touched(r){ let t = 0; const v = S.view[r.id]; if(v && v.t) t = Math.max(t, +v.t||0);
  if(S.bm && S.bm.id===r.id && S.bm.t) t = Math.max(t, +S.bm.t||0);
  S.sessions.forEach(x => { if(x.id===r.id){ const k = parseInt(String(x._k||"").split("-")[0],10); t = Math.max(t, k>1e12 ? k : (x.d ? Date.parse(x.d+"T12:00:00") : 0)); } });
  const q = S.rp[r.id]; if(q && q.doneOn) t = Math.max(t, Date.parse(q.doneOn+"T12:00:00")||0);
  return t; }
const hasHistory = r => partPct(r) > 0 || touched(r) > 0 || (S.rp[r.id] && S.rp[r.id].max >= 0);
function rowHTML(r){
  const L=lvl(), w=readingWords(r, L), pct = partPct(r), read = pct >= 100;
  return `<button class="rrow${read?" done":""}" data-go="#/read/${r.id}"><span class="day">Part ${r.n}<small>of ${r.book.readings.length}</small></span><span class="rt"><b>${esc(r.en||r.title)}</b><small><span lang="sv">${esc(r.title)}</span> · ${estMin(w)} min</small><span class="bar"><i style="width:${pct}%"></i></span></span><span class="tick">${read?`${li("check",16)}<em>Read</em>`:`${pct}%`}</span></button>`;
}
/* per-tab "continue" banner; last opened reading per tab lives in its own key (lasa_ui_v1), lasa_v1 is only read */
const UKEY = "lasa_ui_v1";
let U = {}; try { U = JSON.parse(localStorage.getItem(UKEY)||"{}") || {}; } catch(e) { U = {}; }
U = Object.assign({v:1, last:{}}, U); if(!U.last || typeof U.last!=="object") U.last = {};
const usave = () => { try { localStorage.setItem(UKEY, JSON.stringify(U)); } catch(e) {} };
const tabOfBook = b => b.tab==="topics" ? "topics" : b.tab==="novels" ? "novels" : "golf";
function noteLast(kind, id){ const t = kind==="story" ? "golf" : (RMAP[id] ? tabOfBook(RMAP[id].book) : null); if(!t) return; U.last[t] = {kind, id, t:Date.now()}; usave(); }
function tabReadings(t){ return t==="novels" ? READINGS : t==="golf" ? GOLF.concat(D.books.filter(b=>b.tab==="golf" && !b.golf).flatMap(b=>b.readings)) : D.books.filter(b=>b.tab==="topics").flatMap(b=>b.readings); }
function tabBanner(t){
  if(t==="brain") return brainBanner();
  const rs = tabReadings(t); let r = null, story = null, cont = false;
  /* newest signal wins: lasa_ui_v1 (this tab's last open), else the whole reading history already in lasa_v1 */
  const cand = [];
  const ul = U.last[t]; if(ul) cand.push({k:ul.kind, id:ul.id, t:+ul.t||1});
  rs.forEach(x => { if(hasHistory(x)) cand.push({k:"reading", id:x.id, t:touched(x)}); });
  if(S.bm && S.bm.t){ if(S.bm.kind==="reading" && RMAP[S.bm.id] && tabOfBook(RMAP[S.bm.id].book)===t) cand.push({k:"reading", id:S.bm.id, t:+S.bm.t}); else if(S.bm.kind!=="reading" && t==="golf") cand.push({k:"story", id:S.bm.id, t:+S.bm.t}); }
  cand.sort((a,b) => b.t - a.t);
  const top = cand.find(c => c.k==="story" ? D.stories.some(x=>x.id===c.id) : RMAP[c.id] && tabOfBook(RMAP[c.id].book)===t);
  if(top && top.k==="story"){ story = D.stories.find(x=>x.id===top.id); const n = story.sentences.length; if((S.progress[story.id]||0) < n) cont = true; else story = null; }
  if(!story && top && top.k==="reading"){ const tr = RMAP[top.id];
    if(!isRead(tr)){ r = tr; cont = true; }
    else { r = tr.book.readings.find(x => !isRead(x)) || null; if(r) cont = isStarted(r); } }
  if(!story && !r){ const st = rs.filter(isStarted).sort((a,b) => touched(b)-touched(a))[0]; if(st){ r = st; cont = true; } }
  if(!story && !r) r = rs.find(x => !isRead(x)) || null;
  if(story) return `<button class="tbanner" data-go="#/story/${story.id}">${li("bmk",16)}<span class="tb"><b>Continue: ${esc(story.en)}</b><small>Short story</small></span><span class="cbtn">›</span></button>`;
  if(!r) return `<div class="tbanner done">${li("check",16)}<span class="tb"><b>Everything on this tab is read</b></span></div>`;
  const pc = partPct(r);
  return `<button class="tbanner" data-go="#/read/${r.id}">${li(cont?"bmk":"book",16)}<span class="tb"><b>${cont?"Continue":"Next"}: ${esc(r.en||r.title)}</b><small>Part ${r.n} of ${r.book.readings.length} · ${esc(r.book.golf?"Golf coaching":r.book.en||r.book.title)}${cont&&pc?` · ${pc}% read`:""}</small></span><span class="cbtn">›</span></button>`;
}
function renderLibrary(){
  const L = lvl();
  const VIS = 4;
  const dripped = b => b.tab==="topics" || (b.tab==="golf" && !b.golf);
  const courseHTML = (b, srcTxt, drip) => { const n=b.readings.length, doneN=b.readings.filter(isRead).length, lastS = Math.max(-1, ...b.readings.map((r,i)=>hasHistory(r)?i:-1)), vis = drip ? Math.min(n, Math.max(VIS+doneN, lastS+1)) : n, shown=b.readings.slice(0,vis);
    const mins = Math.round(b.readings.reduce((t,r)=>t+estMin(readingWords(r,L)),0)/Math.max(1,n));
    const readN = doneN, inProg = b.readings.filter(isStarted).length, nxt = shown.filter(isStarted).sort((a,c)=>touched(c)-touched(a))[0] || shown.find(r=>!isRead(r)), started = !!nxt && isStarted(nxt), pctC = Math.round(b.readings.reduce((t,r)=>t+partPct(r),0)/Math.max(1,n)), all = readN===n;
    const lab = r => "Part "+r.n+" of "+n;
    const badge = b.tab==="topics" ? (b.kind==="orig" ? `<span class="badge cur">Current rules</span>` : `<span class="badge bg">Background</span>`) : (b.tab==="golf" ? `<span class="badge">Golf book</span>` : "");
    const by = b.author&&b.author!=="–" ? esc(b.author)+(b.year&&b.year!=="–"?" · "+esc(b.year):"") : "";
    const syl = drip && n>2 ? `<details class="syl"><summary>All ${n} part titles</summary><ol>${b.readings.map((r,i)=>`<li class="${i<vis?"open":"locked"}">${i<vis?`<a data-go="#/read/${r.id}">${esc(r.en||r.title)}</a>`:`${li("lock",14)} ${esc(r.en||r.title)}`}<small lang="sv"> · ${esc(r.title)}</small></li>`).join("")}</ol></details>` : "";
    return `<section class="book course${all?" complete":""}"><div class="chead"><span class="cicon" aria-hidden="true">${all?li("check",22):bookIcon(b)}</span><div class="ctitle"><h3>${esc(b.en||b.title)}</h3><p class="cdesc"><span lang="sv">${esc(b.title)}</span>${by?" · "+by:""}</p></div>${all?`<span class="badge readb">${li("check",13)} Read</span>`:""}</div>
    <div class="cmeta"><span><b>${readN} of ${n}</b> parts read${inProg?` · ${inProg} in progress`:""}</span><span class="cpct">${pctC}%</span></div>
    <div class="cbar" role="progressbar" aria-valuenow="${pctC}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pctC}%"></i></div>
    ${nxt ? `<button class="cnext" data-go="#/read/${nxt.id}"><span class="nl"><small>${started?"Continue":"Next"} · ${lab(nxt)}</small><b>${esc(nxt.en||nxt.title)}</b></span><span class="cbtn">${started?"Continue":"Start"} ›</span></button>` : all ? "" : `<p class="cdone">Finish a part to open the next one.</p>`}
    <details class="parts"><summary>All parts<span>${n>vis?`${shown.length} open · ${n-vis} locked`:`${n} parts`}</span></summary>${b.about?`<p class="about">${esc(b.about)}</p>`:""}${b.asof?`<p class="about asof">${/^as of/i.test(b.asof)?esc(b.asof):`Up to date as of ${esc(b.asof)}.`}</p>`:""}${shown.map(rowHTML).join("")}${n>vis?`<p class="more">${li("lock",14)} Finish a part to open the next one.</p>`:""}${syl}<p class="src">${srcTxt}</p></details></section>`; };
  const bookHTML = (b, srcTxt) => courseHTML(b, srcTxt, dripped(b));
  const novelBooks = D.books.filter(b=>b.tab==="novels").map(b => courseHTML(b, `Adapted and simplified from the public-domain original. <a href="${esc(b.url)}" target="_blank" rel="noopener">Original text</a>`, false)).join("");
  const pdSrc = b => `Adapted into Swedish from the public-domain English original. <a href="${esc(b.url)}" target="_blank" rel="noopener">Source</a>`;
  const golfBooks = D.books.filter(b=>b.tab==="golf" && !b.golf).map(b => bookHTML(b, pdSrc(b))).join("");
  const TCATS = [["Tax","Tax"],["Law","Law"],["Business","Business"],["Investing","Investing"],["Finance","Finance & accounting"],["Forestry","Forestry"],["Engineering","Engineering"],["Career","Career"]];
  const topicHTML = TCATS.map(([c,label],ci) => { const bs = D.books.filter(b=>b.tab==="topics" && b.cat===c); const parts=bs.reduce((t,b)=>t+b.readings.length,0), readC=bs.reduce((t,b)=>t+b.readings.filter(isRead).length,0), prog=bs.reduce((t,b)=>t+b.readings.filter(isStarted).length,0), act=readC>0||prog>0;
    return `<details class="cat${parts&&readC===parts?" complete":""}"${act?" open":""}><summary><span class="cl">${label}</span><span class="cc">${parts&&readC===parts?`${li("check",14)} Read · `:""}${readC} of ${parts} parts read${prog?` · ${prog} in progress`:""}</span></summary>` + (bs.length ? `<div class="books">${bs.map(b => bookHTML(b, b.kind==="orig" ? `Original plain-language explainer written for Läsa. ${esc(b.note||"")} <a href="${esc(b.url)}" target="_blank" rel="noopener">Authority site</a>` : pdSrc(b))).join("")}</div>` : `<p class="soon">More readings coming soon.</p>`) + `</details>`; }).join("");
  const tab = ["novels","golf","topics","brain"].includes(S.tab) ? S.tab : "novels";
  const tabs = [["novels","book","Novels","Novels"],["golf","flag","Golf & my stories","Golf"],["topics","cap","Learn topics","Topics"],["brain","brain","Brain training","Brain"]];
  const tabBar = `<nav class="libtabs" role="tablist">${tabs.map(([k,i,l,sh])=>`<button role="tab" aria-selected="${tab===k}" aria-label="${l}" class="${tab===k?"on":""}" data-tab="${k}"><span>${li(i,17)}</span><em class="tl">${l}</em><em class="ts">${sh}</em></button>`).join("")}</nav>`;
  const storiesHTML = `<h3 class="sec">Short stories</h3>
  <div class="grid">${D.stories.map(s=>{ const n=s.sentences.length, p=Math.min(n, (S.progress[s.id]||0)); const mk=new Set(); s.sentences.forEach(x=>x.toks.forEach(t=>t.m&&mk.add(t.w)));
    return `<button class="card story-card" data-go="#/story/${s.id}"><div class="emoji">${li("doc",22)}</div><h2>${esc(s.en)}</h2><p class="en" lang="sv">${esc(s.title)}</p>
    <div class="meta"><span class="chip">${s.words} words</span><span class="chip">${shownPct(s.id, n, 'auto')}% read</span></div>
    <div class="bar"><i style="width:${shownPct(s.id, n, 'auto')}%"></i></div></button>`}).join("")}</div>`;
  const cnt = rs => { const p = rs.filter(isStarted).length; return `${rs.filter(isRead).length} of ${rs.length} parts read${p?` · ${p} in progress`:""}`; };
  const golfAll = GOLF.concat(D.books.filter(b=>b.tab==="golf" && !b.golf).flatMap(b=>b.readings));
  const tabBody = tab==="brain" ? brainHome() : tab==="novels" ? `<h3 class="sec">Novels · ${cnt(READINGS)}</h3><div class="books">${novelBooks}</div>`
    : tab==="golf" ? `<h3 class="sec">Golf · ${cnt(golfAll)}</h3><section class="book golfbox${GOLF.every(isRead)?" complete":""}"><details class="parts" open><summary>Coaching readings<span>${GOLF.filter(isRead).length} of ${GOLF.length} read</span></summary>${GOLF.map(rowHTML).join("")}</details></section><h3 class="sec">Golf books</h3><div class="books">${golfBooks}</div>${storiesHTML}`
    : `<h3 class="sec">Topics · ${cnt(D.books.filter(b=>b.tab==="topics").flatMap(b=>b.readings))}</h3>${topicHTML}`;
  app.innerHTML = `<header class="top"><div class="wrap"><h1>Läsa · Swedish reader</h1><button class="iconbtn" data-go="#/progress" aria-label="Your level">${levelChip()}</button></div></header>
  <div class="wrap lib">${tabBar}${tabBanner(tab)}<div id="tabbody">${tabBody}</div></div>`;
}

/* ---------- reader ---------- */
const player = {story:null, i:0, playing:false};
let io = null;
function viewCutoff(){
  const stick = document.querySelector(".vstick");
  const header = document.querySelector("header.top");
  const el = stick || header;
  return el ? el.getBoundingClientRect().bottom : 0;
}
function readingAnchor(){
  const cutoff = viewCutoff();
  if (window.scrollY < 12) return {top:true, y:window.scrollY};
  let best = null;
  document.querySelectorAll(".sent").forEach(el => {
    if (best) return;
    const r = el.getBoundingClientRect();
    if (r.bottom > cutoff + 2) best = {i:+el.dataset.i, offset:r.top - cutoff};
  });
  return best || {top:true, y:window.scrollY};
}
function restoreAnchor(a){
  if (!a || a.top) { window.scrollTo(0, 0); return; }
  const el = document.querySelector(`.sent[data-i="${a.i}"]`);
  if (!el) return;
  const cutoff = viewCutoff();
  const y = el.getBoundingClientRect().top + window.scrollY - cutoff - a.offset;
  window.scrollTo(0, Math.max(0, y));
}
const vget = id => (S.view[id] = S.view[id] || {});
function shownPct(id, n, mode){ const v=S.view[id]; if(!v||!v.shown||!n) return 0; const m = mode || v.mode || S.mode || "auto"; const k = v.shown[m]; return k ? Math.min(100, Math.round(100*k.length/n)) : 0; }
function markShown(id, mode, idxs){ const v=vget(id); v.shown = v.shown || {}; const set = new Set(v.shown[mode]||[]); idxs.forEach(i=>set.add(i)); v.shown[mode] = [...set].sort((x,y)=>x-y); }
function persistView(){ if(!document.getElementById("text") || !player.story) return; const v = vget(player.story.id); v.a = readingAnchor(); v.t = Date.now(); save(); }
let _scT = null;
window.addEventListener("scroll", () => { if(!document.getElementById("text")) return; clearTimeout(_scT); _scT = setTimeout(persistView, 300); }, {passive:true});
window.addEventListener("pagehide", persistView);
document.addEventListener("visibilitychange", () => { if(document.visibilityState==="hidden") persistView(); });
function updEnPct(st){ const el=document.getElementById("enpct"); if(!el) return; const m=st.mode||"auto", v=S.view[st.id], n=(v&&v.shown&&v.shown[m]||[]).length; el.textContent = "English shown: "+n+" of "+st.sentences.length+" · "+shownPct(st.id, st.sentences.length, m)+"%"; }
function applySavedView(st){ const v = S.view[st.id]; if(!v) return; const en = new Set(v.en||[]);
  if(v.all){ const b=$("#allen"); if(b){ b.classList.add("on"); document.querySelectorAll("[data-tl]").forEach(l=>l.hidden=false); document.querySelectorAll("[data-tr]").forEach(x=>x.classList.add("on")); } }
  else en.forEach(i => { const l=$(`[data-tl="${i}"]`), b=$(`[data-tr="${i}"]`); if(l){ l.hidden=false; } if(b) b.classList.add("on"); }); }
function renderReader(st, opts){
  player.story = st; const isR = st.kind==="reading";
  const bmHere = S.bm && S.bm.id===st.id ? Math.min(S.bm.i, st.sentences.length-1) : -1;
  const pr = isR ? rp(st.id).max+1 : (S.progress[st.id]||0);
  player.i = bmHere>=0 ? bmHere : (pr>0 && pr<st.sentences.length ? pr-1 : 0);
  const r = st.r, b = isR ? r.book : null;
  noteLast(isR ? "reading" : "story", st.id);
  const head = isR ? `<div class="story-head"><div class="lbl">${esc(b.golf?"Golf coaching":b.en||b.title)} · Part ${r.n} of ${b.readings.length}</div><h2>${esc(st.en)}</h2><p><span lang="sv">${esc(st.title)}</span> · ${estMin(st.words)} min</p>
    ${b.golf?`<p class="credit">Original Swedish text written for Läsa.</p>`:b.kind==="orig"?`<p class="credit">Original plain-language explainer written for Läsa. ${esc(b.note||"")} <a href="${esc(b.url)}" target="_blank" rel="noopener">Authority site</a>.</p>`:b.kind==="pden"?`<p class="credit">Adapted into Swedish from <i>${esc(b.en)}</i> by ${esc(b.author)}${b.life&&b.life!=="–"?" ("+esc(b.life)+")":""}, ${esc(b.year)}. Public domain. <a href="${esc(b.url)}" target="_blank" rel="noopener">Original text</a>.</p>`:`<p class="credit">Adapted and simplified from <i>${esc(b.title)}</i> by ${esc(b.author)} (${esc(b.life)}), ${esc(b.year)}. Public domain. <a href="${esc(b.url)}" target="_blank" rel="noopener">Original on Projekt Runeberg</a>.</p>`}
    ${b.asof?`<p class="credit asof">${/^as of/i.test(b.asof)?esc(b.asof).replace(/\.\.$/,'.'):`Rules as of ${esc(b.asof)}. Amounts and rules change, so always check the authority's website.`}</p>`:""}
    ${(()=>{ const pv=b.readings[b.readings.indexOf(r)-1]; return pv&&pv.terms&&pv.terms.length&&b.tab==="topics" ? `<details class="terms recap"><summary>Recap · key terms from Part ${pv.n}</summary><dl>${pv.terms.slice(0,8).map(t=>`<div><dt>${esc(t[0])}</dt><dd>${esc(t[1])}</dd></div>`).join("")}</dl></details>` : ""; })()}
    ${r.terms&&r.terms.length?`<details class="terms" open><summary>Key terms · ${r.terms.length}</summary><dl>${r.terms.map(t=>`<div><dt>${esc(t[0])}</dt><dd>${esc(t[1])}</dd></div>`).join("")}</dl></details>`:""}</div>`
    : `<div class="story-head"><div class="lbl">Short story</div><h2>${esc(st.en)}</h2><p><span lang="sv">${esc(st.title)}</span> · ${estMin(st.words)} min</p>`;
  const verBar = isR ? `<div class="wrap vstick"><span class="seg" id="ver">${[["s","Simpler"],["auto","My level · "+LEVELS[lvl()].code],["h","Harder"]].map(([k,l])=>`<button class="${st.mode===k?"on":""}" data-v="${k}">${l}</button>`).join("")}</span></div>` : "";
  app.innerHTML = `<header class="top"><div class="wrap"><button class="iconbtn" data-go="#/" aria-label="Back">‹ Back</button><h1>${esc(st.en||st.title)}</h1>
   <button class="iconbtn" id="fsm" aria-label="Smaller text">A−</button><button class="iconbtn" id="fsp" aria-label="Larger text">A+</button><button class="iconbtn" id="allen" aria-label="Show all English">EN</button></div>${verBar}</header>
  <div class="wrap">${head}
  <div class="legend"><span>Tap any word</span><span class="mk">on your list</span><span><b class="trb" style="margin:0">EN</b> = sentence in English</span><span id="enpct"></span></div></div>
  <div class="text" id="text">${st.sentences.map((s,i)=>`${sentHTML(s,i)}<span class="tline" data-tl="${i}" hidden>${esc(s.en)}</span> `).join("")}</div>
  ${isR ? checkHTML(st) : ""}</div>
  <div class="player"><div class="wrap">
   <button class="pchip" id="spd" aria-label="Speed">${S.settings.rate}×</button>
   <button class="pbtn" id="prev" aria-label="Previous sentence">${IC.prev}</button>
   <button class="pbtn main" id="pp" aria-label="Play">${IC.play}</button>
   <button class="pbtn" id="next" aria-label="Next sentence">${IC.next}</button>
   <button class="pchip" id="prac" aria-label="Read-aloud practice">${IC.mic}</button>
   <button class="pchip" id="shadow" aria-label="Shadowing">${li("wave",20)}</button>
   <button class="pchip" id="voice" aria-label="Voice">${S.settings.voice==="native"?"Native":"Device"}</button>
  </div><div class="wrap" style="justify-content:center"><span class="pinfo" id="pinfo"></span></div></div>`;
  updatePlayer();
  $("#text").addEventListener("click", e => {
    const tb = e.target.closest("[data-tr]"); if(tb){ const i=+tb.dataset.tr, l=$(`[data-tl="${i}"]`); l.hidden=!l.hidden; tb.classList.toggle("on", !l.hidden); const v=vget(st.id); v.all=false; const set=new Set(v.en||[]); if(l.hidden) set.delete(i); else set.add(i); v.en=[...set].sort((x,y)=>x-y); if(!l.hidden) markShown(st.id, st.mode||"auto", [i]); save(); updEnPct(st); return; }
    const w = e.target.closest(".w"); if(w) openWord(+w.dataset.i, +w.dataset.k, w);
  });
  $("#allen").onclick = () => { const on = !$("#allen").classList.contains("on"); { const v=vget(st.id); v.all=on; v.en = []; if(on) markShown(st.id, st.mode||"auto", st.sentences.map((_,k)=>k)); save(); updEnPct(st); } $("#allen").classList.toggle("on",on); document.querySelectorAll("[data-tl]").forEach(l=>l.hidden=!on); document.querySelectorAll("[data-tr]").forEach(b=>b.classList.toggle("on",on)); };
  const fs = d => { S.settings.fs = Math.max(17, Math.min(32, S.settings.fs + d)); document.documentElement.style.setProperty("--fs", S.settings.fs+"px"); save(); };
  $("#fsm").onclick = () => fs(-2); $("#fsp").onclick = () => fs(2);
  $("#pp").onclick = () => player.playing ? pauseStory() : playStory();
  $("#prev").onclick = () => { player.i = Math.max(0, player.i-1); player.playing ? playStory() : playOne(player.i); };
  $("#next").onclick = () => { player.i = Math.min(st.sentences.length-1, player.i+1); player.playing ? playStory() : playOne(player.i); };
  $("#spd").onclick = () => { S.settings.rate = RATES[(RATES.indexOf(S.settings.rate)+1)%RATES.length]; save(); $("#spd").textContent = S.settings.rate+"×"; audio.playbackRate = S.settings.rate; toast(S.settings.rate===1?"Normal speed":"Slower: "+S.settings.rate+"×"); };
  $("#voice").onclick = () => { S.settings.voice = S.settings.voice==="native"?"device":"native"; save(); $("#voice").textContent = S.settings.voice==="native"?"Native":"Device";
    toast(S.settings.voice==="native" ? "Recorded Swedish voice" : (svVoice ? "Device voice: "+svVoice.name : "No Swedish voice on this device")); if(player.playing) playStory(); };
  $("#prac").onclick = () => openPractice(player.i);
  $("#shadow").onclick = () => openShadow(player.i);
  if(isR){
    $("#ver").onclick = e => { const b=e.target.closest("[data-v]"); if(!b) return; if(b.classList.contains("on")) return; const anchor=readingAnchor(); const keepPlayer=player.i; const enOn=!!$("#allen") && $("#allen").classList.contains("on"); S.mode=b.dataset.v; vget(st.id).mode=b.dataset.v; save(); renderReader(makeView(st.r, S.mode), {anchor, keepPlayer, enOn}); toast(b.dataset.v==="s"?"Simpler version":b.dataset.v==="h"?"Harder version":"Your level: "+LEVELS[lvl()].desc); };
    bindCheck(st);
  }
  startSession(st);
  // bookmark: track the sentences scrolled past
  io = new IntersectionObserver(ents => ents.forEach(en => { if(en.isIntersecting && en.boundingClientRect.top < innerHeight*0.75) noteSeen(+en.target.dataset.i); }), {rootMargin:"0px 0px -25% 0px"});
  document.querySelectorAll(".sent").forEach(el=>io.observe(el));
  const sv_ = S.view[st.id]; applySavedView(st); updEnPct(st);
  if(opts && opts.anchor){
    if(opts.keepPlayer != null){ player.i = Math.min(opts.keepPlayer, st.sentences.length-1); updatePlayer(); }
    if(opts.enOn){ $("#allen").classList.add("on"); document.querySelectorAll("[data-tl]").forEach(l=>l.hidden=false); document.querySelectorAll("[data-tr]").forEach(b=>b.classList.add("on")); }
    restoreAnchor(opts.anchor);
    requestAnimationFrame(() => restoreAnchor(opts.anchor));
  } else if(sv_ && sv_.a){ restoreAnchor(sv_.a); requestAnimationFrame(() => restoreAnchor(sv_.a)); setTimeout(() => restoreAnchor(sv_.a), 250); } else if(bmHere > 0){ scrollToSent(bmHere, false); toast("Back where you stopped · sentence "+(bmHere+1)); } else window.scrollTo(0,0);
}
function scrollToSent(i, smooth){ const el=$(`.sent[data-i="${i}"]`); if(el){ const y=el.getBoundingClientRect().top+scrollY-120; window.scrollTo({top:Math.max(0,y), behavior:smooth?"smooth":"auto"}); } }
function sentHTML(s,i){ const tk=t=>t.w ? `<span class="w${inDeck(t.w)||(t.mp&&t.pk&&!isRemoved(t.pk))?" m":""}${isSaved(t.w)?" s":""}" data-i="${i}" data-k="${k(t)}">${esc(t.t)}</span>` : esc(t.t); const k=t=>s.toks.indexOf(t);
  let last=0; s.toks.forEach((t,j)=>{ if(t.w) last=j; });
  return `<span class="sent${s.v==="h"?" hv":""}" data-i="${i}">${s.toks.slice(0,last).map(tk).join("")}<span class="nw">${s.toks.slice(last).map(tk).join("")}</span></span><span class="nw"><button class="trb" data-tr="${i}" aria-label="Translate sentence">EN</button></span>`; }
function highlight(i){ document.querySelectorAll(".sent.reading").forEach(x=>x.classList.remove("reading")); if(i==null) return; const el=$(`.sent[data-i="${i}"]`); if(el){ el.classList.add("reading"); const r=el.getBoundingClientRect(); if(r.top<70||r.bottom>innerHeight-130) el.scrollIntoView({behavior:"smooth",block:"center"}); } }
function updatePlayer(){ const st=player.story; if(!$("#pp")) return; $("#pp").innerHTML = player.playing?IC.pause:IC.play; $("#pp").setAttribute("aria-label", player.playing?"Pause":"Play"); $("#pinfo").textContent = `Sentence ${player.i+1} of ${st.sentences.length}`; }
function playStory(){
  const st = player.story; player.playing = true; updatePlayer();
  const go = () => { if(!player.playing) return; const s = st.sentences[player.i]; highlight(player.i); noteSeen(player.i); updatePlayer();
    play(s.a, s.sv, () => { if(!player.playing) return; if(player.i < st.sentences.length-1){ player.i++; setTimeout(go, 350); } else { player.playing=false; highlight(null); updatePlayer(); toast("Slut! The end."); } }); };
  go();
}
function pauseStory(){ player.playing = false; stopAll(); updatePlayer(); }
function playOne(i){ const s = player.story.sentences[i]; pauseStory(); player.i=i; highlight(i); noteSeen(i); updatePlayer(); play(s.a, s.sv, () => highlight(null)); }

/* ---------- end-of-reading check ---------- */
function shuffleFor(seed, arr){ let h=0; for(const c of seed) h=(h*31+c.charCodeAt(0))>>>0; const a=arr.slice(); for(let i=a.length-1;i>0;i--){ h=(h*1103515245+12345)>>>0; const j=h%(i+1); [a[i],a[j]]=[a[j],a[i]]; } return a; }
function checkHTML(st){
  const r = st.r; if(!r.q || !r.q.length) return "";
  const p = rp(r.id);
  return `<section class="check" id="check"><h3>Snabbkoll · quick check</h3><p class="note">${r.q.length} short questions about what you read. No score to worry about.</p>
  ${r.q.map((q,qi)=>{ const opts = shuffleFor(r.id+qi, [q.a].concat(q.wrong)); const picked = p.chk[qi];
    return `<div class="q" data-q="${qi}"><div class="qq"><b>${esc(q.q)}</b> <button class="trb" data-qen="${qi}">EN</button></div><div class="qen" hidden>${esc(q.en)}</div>
    <div class="opts">${opts.map(o=>`<button class="opt${picked!=null?(o===q.a?" right":o===picked?" wrong":""):""}" data-o="${esc(o)}" ${picked!=null?"disabled":""}>${esc(o)}</button>`).join("")}</div>
    <div class="ans"${picked==null?" hidden":""}>${picked===q.a?"Rätt!":"Rätt svar: <b>"+esc(q.a)+"</b>"}</div></div>`; }).join("")}
  <div class="check-sum" id="csum"></div>
  ${(()=>{ const i=READINGS.indexOf(r); const nx = i>=0 ? READINGS[i+1] : null; if(i<0){ const bk=r.book, j=bk.readings.indexOf(r), np=bk.readings[j+1]; if(np && (bk.tab==='topics'||bk.tab==='golf')) return `<button class="btn primary" data-go="#/read/${np.id}">Next: Part ${np.n} · ${esc(np.en||np.title)} ›</button>`; } return nx ? `<button class="btn primary" data-go="#/read/${nx.id}">Next: Part ${nx.n} of ${nx.book.readings.length} · ${esc(nx.en||nx.title)} ›</button>` : `<button class="btn" data-go="#/">Back to the library</button>`; })()}</section>`;
}
function bindCheck(st){
  const box = $("#check"); if(!box) return; const r = st.r, p = rp(r.id);
  const sum = () => { const n = Object.keys(p.chk).length; const ok = Object.entries(p.chk).filter(([qi,a])=>r.q[qi].a===a).length; $("#csum").textContent = n===r.q.length ? `${ok} of ${r.q.length} right. ${ok===r.q.length?"Mycket bra!":ok>=r.q.length/2?"Bra jobbat!":"Good effort. A few questions were tricky, and that is normal."}` : ""; };
  sum();
  box.onclick = e => {
    const en = e.target.closest("[data-qen]"); if(en){ const d=box.querySelector(`[data-q="${en.dataset.qen}"] .qen`); d.hidden=!d.hidden; en.classList.toggle("on",!d.hidden); return; }
    const b = e.target.closest(".opt"); if(!b || b.disabled) return;
    const qd = b.closest(".q"), qi = +qd.dataset.q, q = r.q[qi], val = b.dataset.o;
    p.chk[qi] = val; if(!p.done){ p.done=1; p.doneOn=today(); } save();
    qd.querySelectorAll(".opt").forEach(o => { o.disabled = true; if(o.dataset.o===q.a) o.classList.add("right"); else if(o===b) o.classList.add("wrong"); });
    const a = qd.querySelector(".ans"); a.hidden=false; a.innerHTML = val===q.a ? "Rätt!" : "Rätt svar: <b>"+esc(q.a)+"</b>";
    sum();
  };
}

/* ---------- translation sheet ---------- */
function closeSheet(){ $(".sheet").classList.remove("open"); $(".backdrop").classList.remove("open"); document.querySelectorAll(".w.sel,.w.inph").forEach(x=>x.classList.remove("sel","inph")); stopRec(); }
$(".backdrop").onclick = closeSheet;
addEventListener("keydown", e => { if(e.key==="Escape") closeSheet(); });
function saveItem(it, btn, label){
  if(isSaved(it.sv)){ S.saved = S.saved.filter(x=>keyOf(x)!==keyOf(it)); toast("Removed from your words"); }
  else { S.removed = S.removed.filter(r=>r!==keyOf(it)); S.saved.unshift(Object.assign({added:today()}, it)); if(sess){ sess.saves++; } toast("Saved. It will appear in your cards"); }
  deckChanged(); save(); if(btn){ const on=isSaved(it.sv); btn.classList.toggle("saved",on); btn.textContent = on ? "Saved" : (label||"Save"); }
  if(it.kind==="word") document.querySelectorAll(".w").forEach(el=>{ if(el.textContent.toLowerCase()===keyOf(it)) el.classList.toggle("s", isSaved(it.sv)); });
}
function openWord(i, k, el){
  const s = player.story.sentences[i], t = s.toks[k];
  document.querySelectorAll(".w.sel,.w.inph").forEach(x=>x.classList.remove("sel","inph")); el.classList.add("sel");
  if(sess){ sess.looks++; noteSeen(i); } const lk = S.lookups[t.w] = S.lookups[t.w] || []; if(lk[lk.length-1]!==today()) lk.push(today()); if(lk.length>12) lk.shift(); save();
  const phs = s.ph.filter(p=>p.idx.includes(k));
  phs.forEach(p=>p.idx.forEach(j=>{ const e=$(`.w[data-i="${i}"][data-k="${j}"]`); if(e&&j!==k) e.classList.add("inph"); }));
  const mw = masterW.get(t.w);
  const ssv = s.toks.map((x,j)=> j===k ? `<mark>${esc(x.t)}</mark>` : esc(x.t)).join("");
  const items = {}; let n=0; const reg = it => { items[++n]=it; return n; };
  const sbtn = (id, label) => `<button class="btn ${isSaved(items[id].sv)?"saved":""}" data-save="${id}" data-label="${label}">${isSaved(items[id].sv)?"Saved":label}</button>`;
  const wid = reg({sv:t.w, en:t.g, kind:"word", notes:"", a:t.a, ctx:s.sv.replace(/[”“]/g,"")});
  const sid = reg({sv:s.sv.replace(/[”“]/g,""), en:s.en, kind:"sentence", notes:"", a:s.a});
  $(".sheet").innerHTML = `<div class="grab"></div><div class="wrap">
   <div class="wordrow"><span class="big">${esc(t.t)}</span><button class="iconbtn" data-say="${wid}" aria-label="Hear word">${li("vol",20)}</button><button class="iconbtn" id="xs" aria-label="Close">${li("x",20)}</button></div>
   <div class="gloss">${esc(t.g)}</div>
   ${mw ? `<div class="tag">On your list: ${esc(mw.en)}${cleanNote(mw.notes)?" · "+esc(cleanNote(mw.notes)):""}</div>`:""}
   <div class="row">${sbtn(wid,"Save word")}</div>
   ${phs.length?`<div class="sblock"><div class="lbl">Phrase in this sentence</div>${phs.map(p=>{ const id=reg({sv:p.sv.replace(/ … /g," "), en:p.en, kind:"phrase", notes:"", ctx:s.sv.replace(/[”“]/g,"")}); return `<div class="ph"><div><b>${esc(p.sv)}</b><small>${esc(p.en)}${p.m?" · on your list":""}</small></div><button class="iconbtn" data-say="${id}" aria-label="Hear phrase">${li("vol",20)}</button>${sbtn(id,"Save")}</div>`}).join("")}</div>`:""}
   <div class="sblock"><div class="lbl">Whole sentence</div><div class="ssv">${ssv}</div><div class="sen">${esc(s.en)}</div>
   <div class="row"><button class="btn primary" id="psent">${li("play",16)} Play sentence</button><button class="btn" id="pprac">${li("mic",16)} Practise</button>${sbtn(sid,"Save sentence")}</div></div></div>`;
  $(".sheet").onclick = e => { const sv=e.target.closest("[data-save]"), sy=e.target.closest("[data-say]");
    if(sv) saveItem(items[sv.dataset.save], sv, sv.dataset.label); if(sy){ const it=items[sy.dataset.say]; pauseStory(); play(it.a, it.sv); } };
  $("#psent").onclick = () => playOne(i); $("#xs").onclick = closeSheet; $("#pprac").onclick = () => openPractice(i);
  $(".sheet").classList.add("open"); $(".backdrop").classList.add("open"); $(".sheet").scrollTop=0;
  if(S.settings.sayOnTap && !player.playing) play(t.a, t.w);
}

/* ---------- read-aloud practice ---------- */
const recs = {}; let rec = null, recStream = null;
const me = new Audio();
function stopRec(){ try{ if(rec && rec.state==="recording") rec.stop(); }catch(e){} }
function openPractice(i){
  const st = player.story, s = st.sentences[i]; pauseStory(); player.i = i; highlight(i); updatePlayer();
  const key = st.id+":"+(s.v||"")+":"+i;
  const canRec = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  $(".sheet").innerHTML = `<div class="grab"></div><div class="wrap prac">
   <div class="wordrow"><span class="lbl" style="flex:1;margin:0">Read-aloud practice · sentence ${i+1}</span><button class="iconbtn" id="xs" aria-label="Close">${li("x",20)}</button></div>
   <div class="psv">${esc(s.sv)}</div><div class="sen">${esc(s.en)}</div>
   <div class="row"><button class="btn" id="pv">${li("play",16)} Swedish voice</button><button class="btn primary" id="rc" ${canRec?"":"disabled"}>Record me</button></div>
   <div class="row" style="margin-top:8px"><button class="btn" id="pm" ${recs[key]?"":"disabled"}>${li("play",16)} My recording</button><button class="btn" id="pb" ${recs[key]?"":"disabled"}>${li("play",16)} Voice, then me</button></div>
   <p class="note" id="pmsg">${canRec?"Listen first, then record yourself saying the sentence. Your recording stays on this device and is not saved.":"Recording isn't supported in this browser. You can still listen and repeat the sentence out loud."}</p>
   <div class="row"><button class="btn" id="pprev">‹ Previous</button><button class="btn" id="pnext">Next sentence ›</button></div></div>`;
  const msg = t => { $("#pmsg").textContent = t; };
  const enable = () => { $("#pm").disabled = !recs[key]; $("#pb").disabled = !recs[key]; };
  $("#xs").onclick = closeSheet;
  $("#pv").onclick = () => { me.pause(); play(s.a, s.sv); };
  $("#pm").onclick = () => { stopAll(); me.src = recs[key]; me.play().catch(()=>msg("Couldn't play the recording.")); };
  $("#pb").onclick = () => { me.pause(); play(s.a, s.sv, () => setTimeout(()=>{ me.src = recs[key]; me.play().catch(()=>{}); }, 400)); };
  $("#pprev").onclick = () => openPractice(Math.max(0,i-1));
  $("#pnext").onclick = () => openPractice(Math.min(st.sentences.length-1,i+1));
  $("#rc").onclick = async () => {
    if(rec && rec.state==="recording"){ stopRec(); return; }
    try{
      recStream = recStream && recStream.active ? recStream : await navigator.mediaDevices.getUserMedia({audio:true});
      const chunks = []; rec = new MediaRecorder(recStream);
      rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = () => { if(chunks.length){ if(recs[key]) URL.revokeObjectURL(recs[key]); recs[key] = URL.createObjectURL(new Blob(chunks, {type: rec.mimeType || "audio/webm"})); } const b=$("#rc"); if(b){ b.textContent="Record again"; b.classList.remove("recording"); enable(); msg("Done. Play your recording next to the Swedish voice."); } };
      rec.start(); $("#rc").textContent = "Stop"; $("#rc").classList.add("recording"); msg("Recording… say the sentence, then tap Stop.");
      setTimeout(()=>{ if(rec && rec.state==="recording") stopRec(); }, 20000);
    }catch(err){ $("#rc").disabled = true; msg("The microphone isn't available (permission was refused or there is no microphone). You can still listen and repeat the sentence out loud."); }
  };
  $(".sheet").onclick = null;
  $(".sheet").classList.add("open"); $(".backdrop").classList.add("open"); $(".sheet").scrollTop=0;
}

/* ---------- vocabulary ---------- */
let vtab = "saved", vq = "";
function statusOf(x){ const r=S.srs[keyOf(x)]; if(!r) return "new"; if(r.due<=today()&&r.last!==today()) return "due today"; return "next "+fmtDate(r.due); }
function renderVocab(){
  const list = vtab==="saved" ? S.saved : masterAll.filter(x=>x.kind===(vtab==="words"?"word":"phrase") && !isRemoved(x.sv));
  const fl = list.filter(x => !vq || (x.sv+" "+x.en).toLowerCase().includes(vq.toLowerCase()));
  app.innerHTML = `<header class="top"><div class="wrap"><h1>Vocabulary</h1></div></header><div class="wrap" style="padding-bottom:110px">
  <div class="section"><span class="seg" id="vt">${[["saved","Saved ("+S.saved.length+")"],["words","My list ("+D.master.words.filter(w=>!isRemoved(w.sv)).length+")"],["phrases","Phrases ("+D.master.phrases.filter(w=>!isRemoved(w.sv)).length+")"]].map(([k,l])=>`<button class="${vtab===k?"on":""}" data-t="${k}">${l}</button>`).join("")}</span>
   <input class="search" id="vq" placeholder="Search Swedish or English" value="${esc(vq)}">
   <div class="list">${fl.length? fl.map((x,j)=>`<div class="item"><div class="t"><b>${esc(x.sv)}</b><small>${esc(x.en)}${cleanNote(x.notes)?" · "+esc(cleanNote(x.notes)):""}</small></div><span class="due">${statusOf(x)}</span><button class="iconbtn" data-vs="${j}" aria-label="Hear">${li("vol",20)}</button>${vtab==="saved"?`<button class="iconbtn" data-del="${j}" aria-label="Remove">${li("x",20)}</button>`:""}</div>`).join("") : `<div class="empty">${vtab==="saved"?"No saved words yet.<br>Tap a word in a story, then tap Save word.":"Nothing matches."}</div>`}</div></div></div>`;
  $("#vt").onclick = e => { const b=e.target.closest("[data-t]"); if(b){ vtab=b.dataset.t; renderVocab(); } };
  $("#vq").oninput = e => { vq = e.target.value; const pos=e.target.selectionStart; renderVocab(); const q=$("#vq"); q.focus(); q.setSelectionRange(pos,pos); };
  app.querySelector(".list").onclick = e => { const s=e.target.closest("[data-vs]"), d=e.target.closest("[data-del]");
    if(s){ const x=fl[+s.dataset.vs]; play(x.a, x.sv); } if(d){ const x=fl[+d.dataset.del]; S.saved=S.saved.filter(y=>y!==x); deckChanged(); save(); renderVocab(); } };
}

/* ---------- flashcard session ---------- */
function renderReview(){
  const {due, fresh} = sessionItems(); const q = due.map(x=>({x,isNew:false})).concat(fresh.map(x=>({x,isNew:true})));
  let pos = 0, right = 0, wrong = 0; const total = q.length;
  const draw = () => {
    if(pos >= total){ const up=upcoming().find(d=>d.n); app.innerHTML = `<header class="top"><div class="wrap"><button class="iconbtn" data-go="#/progress">‹ Done</button><h1>Today's cards</h1></div></header><div class="wrap"><div class="card empty" style="margin-top:24px"><b style="font-size:20px;color:var(--ink)">Bra jobbat!</b><br>${total?`${right} known · ${wrong} coming back in 3 days`:"Nothing due right now."}<br>${up?`Next cards: ${up.n} ${fmtDate(up.d)}.`:""}<div style="margin-top:16px"><button class="btn primary" data-go="#/">Read a story</button></div></div></div>`; return; }
    const {x, isNew} = q[pos]; const r = S.srs[keyOf(x)]||{box:0};
    app.innerHTML = `<header class="top"><div class="wrap"><button class="iconbtn" data-go="#/progress">‹ Back</button><h1>Today's cards</h1></div></header>
    <div class="wrap fc-wrap"><div class="fc-top"><span>${pos+1} of ${total}</span><span>${isNew?"New":"Review"} · ${x.src==="saved"?"saved by you":"your list"}</span></div>
    <div class="bar" style="margin:0 0 14px"><i style="width:${Math.round(100*pos/total)}%"></i></div>
    <div class="card flash" id="fl"><span class="kind">${x.kind||"word"}</span><button class="iconbtn say" id="say" aria-label="Hear">${li("vol",20)}</button><div class="sv">${esc(x.sv)}</div><div class="hint" id="hint">Tap to see the English</div><div id="ans" hidden><div class="ans">${esc(x.en)}</div>${cleanNote(x.notes)?`<div class="notes">${esc(cleanNote(x.notes))}</div>`:""}${x.ctx&&x.ctx!==x.sv?`<div class="notes">“${esc(x.ctx)}”</div>`:""}</div></div>
    <div class="rate" id="rate" style="visibility:hidden"><button class="no" data-ok="0">Not yet<small>back in 3 days</small></button><button class="yes" data-ok="1">Knew it<small>removes this card</small></button></div></div>`;
    $("#fl").onclick = e => { if(e.target.closest("#say")) return; $("#ans").hidden=false; $("#hint").hidden=true; $("#rate").style.visibility="visible"; };
    $("#say").onclick = () => play(x.a, x.sv);
    $("#rate").onclick = e => { const b=e.target.closest("[data-ok]"); if(!b) return; const ok=b.dataset.ok==="1"; grade(x, ok); ok?right++:wrong++; pos++; draw(); };
  };
  draw();
}


/* ---------- progress & weekly notes ---------- */
function noteHTML(n){
  const arrow = n.L1>n.L0 ? "Up to "+LEVELS[n.L1].name : n.L1<n.L0 ? "Down to "+LEVELS[n.L1].name : "= Stayed at "+LEVELS[n.L1].name;
  return `<div class="card wnote"><div class="lbl">Week of ${new Date(n.from+"T12:00").toLocaleDateString(undefined,{month:"short",day:"numeric"})} – ${new Date(addDays(n.to,-1)+"T12:00").toLocaleDateString(undefined,{month:"short",day:"numeric"})}</div>
  <h3>${arrow} <span class="chip">${LEVELS[n.L1].code}</span></h3>
  <div class="today"><div class="stat"><b>${n.wpm}</b><span>words / min</span></div><div class="stat"><b>${n.words.toLocaleString()}</b><span>words read</span></div><div class="stat"><b>${n.min}</b><span>minutes</span></div><div class="stat"><b>${n.newSaved}</b><span>new words saved</span></div></div>
  <p>${esc(n.why)}</p>
  <p class="note">${n.sessions} reading sessions · ${n.readings} readings · ${n.sp} saved and ${n.lp} looked up per 100 words.</p>
  ${n.stopped && n.stopped.length ? `<div class="lbl" style="margin-top:10px">Words you've stopped looking up</div><div class="chips">${n.stopped.map(w=>`<span class="chip">${esc(w)}</span>`).join("")}</div>` : `<p class="note">Words you've stopped looking up will show here once you meet earlier look-ups again without tapping them.</p>`}</div>`;
}

/* ===== Weekly printable worksheets (offline, black & white, Letter) ===== */
if(!S.ws || typeof S.ws!=="object") S.ws = {weeks:{}};
const mondayOf = d => { const [y,m,dd]=d.split("-").map(Number); const t=new Date(y,m-1,dd); const k=(t.getDay()+6)%7; return addDays(d,-k); };
function mkRng(seed){ let h=2166136261; for(const c of String(seed)){ h^=c.charCodeAt(0); h=Math.imul(h,16777619); } return () => { h+=0x6D2B79F5; let t=Math.imul(h^(h>>>15),1|h); t^=t+Math.imul(t^(t>>>7),61|t); return ((t^(t>>>14))>>>0)/4294967296; }; }
function wsSources(wk){
  const rec = S.ws.weeks[wk];
  if(rec) return rec;
  const end = addDays(wk,6), all = Object.values(RMAP);
  let ids = all.filter(r => { const p=S.rp[r.id]; return p && p.doneOn && p.doneOn>=wk && p.doneOn<=end; }).map(r=>r.id);
  let how = "completed this week";
  if(ids.length<3){ const more = all.filter(r => { const p=S.rp[r.id]; return p && (p.max>=0 || p.done) && !ids.includes(r.id); }).sort((a,b)=>((S.rp[b.id].doneOn||"")+String(S.rp[b.id].max+1000)).localeCompare((S.rp[a.id].doneOn||"")+String(S.rp[a.id].max+1000))).map(r=>r.id); ids = ids.concat(more).slice(0,5); how = "your most recent readings"; }
  if(ids.length<3){ ids = ids.concat(READINGS.slice(0,3).map(r=>r.id).filter(i=>!ids.includes(i))).slice(0,4); how = "the first readings (read more to personalise)"; }
  const words = S.saved.filter(x=>x.kind!=="sentence").slice(0,60).map(x=>[x.sv,x.en||""]);
  const rec2 = {ids, how, words, made:today()}; S.ws.weeks[wk] = rec2; save(); return rec2;
}
function wsBuild(wk){
  const src = wsSources(wk), rnd = mkRng(wk);
  const rs = src.ids.map(i=>RMAP[i]).filter(Boolean);
  const shuf = a => { a=a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
  const sentsOf = list => shuf(list.flatMap(r => r.sents.map((s,i)=>({sv:s.s.sv, en:s.s.en||s.en, h:s.h.sv, r})))).filter(x=>x.sv.split(" ").length>=4 && x.sv.split(" ").length<=12);
  const topicRs = rs.filter(r=>r.book.tab==="topics"), golfRs = rs.filter(r=>r.book.tab==="golf"||r.book.id==="golf");
  const fallbackTopic = Object.values(RMAP).filter(r=>r.book.tab==="topics" && r.terms).slice(0,6), fallbackGolf = Object.values(RMAP).filter(r=>r.book.tab==="golf").slice(0,6);
  const mainS = sentsOf(rs.length?rs:READINGS.slice(0,3));
  const topS = sentsOf(topicRs.length?topicRs:fallbackTopic), golfS = sentsOf(golfRs.length?golfRs:fallbackGolf);
  let terms = []; (topicRs.length?topicRs:fallbackTopic).forEach(r=>(r.terms||[]).forEach(t=>terms.push(t))); terms = shuf(terms);
  let words = src.words.slice(); rs.forEach(r=>(r.terms||[]).forEach(t=>{ if(!/ /.test(t[0])) words.push(t); })); 
  const seen = new Set(); words = shuf(words.filter(w=>w[1] && !seen.has(w[0].toLowerCase()) && seen.add(w[0].toLowerCase())));
  const take = (arr,n,off=0) => arr.slice(off, off+n);
  const key = [];
  const L = (n=1) => `<div class="wl">${'<i></i>'.repeat(n)}</div>`;
  const task = (num, instr, body, ans) => { key.push([num, ans]); return `<div class="tk"><div class="ti"><b>${num}.</b> ${instr}</div>${body}</div>`; };
  const clo = s => { const ws = s.sv.replace(/[.!?]$/,"").split(" "); const cand = ws.map((w,i)=>[w,i]).filter(([w])=>w.replace(/[^\p{L}]/gu,"").length>=4); const pick = cand.length?cand[Math.floor(rnd()*cand.length)]:[ws[ws.length-1],ws.length-1]; const out = ws.map((w,i)=>i===pick[1]?"__________":w).join(" ")+"."; return {out, ans:pick[0].replace(/[^\p{L}\-]/gu,"")}; };
  let n;
  const mk = {
    mean: (w,num) => task(num,`What does this mean in English? <b class="sv">${esc(w[0])}</b>`, L(1), esc(w[1])),
    toSv: (w,num) => task(num,`Write in Swedish: <b>${esc(w[1])}</b> &nbsp;(starts with “${esc(w[0][0])}”)`, L(1), esc(w[0])),
    use:  (w,num) => task(num,`Write a Swedish sentence with <b class="sv">${esc(w[0])}</b> (${esc(w[1])}).`, L(2), `Answers vary. Check that “${esc(w[0])}” is used correctly and the verb is in the right place.`),
    cloze:(s,num) => { const c=clo(s); return task(num,`Fill in the missing word.`, `<div class="sv big">${esc(c.out)}</div><div class="hint">${esc(s.en)}</div>`+L(1), esc(c.ans)+" — "+esc(s.sv)); },
    trans:(s,num) => task(num,`Write in Swedish:`, `<div class="big">${esc(s.en)}</div>`+L(2), esc(s.sv)+` <span class="alt">(similar wording is fine)</span>`),
    order:(s,num) => { const ws=s.sv.replace(/[.!?]$/,"").split(" "); let sh=shuf(ws); if(sh.join(" ")===ws.join(" ")) sh=ws.slice().reverse(); return task(num,`Put the words in order and write the sentence. Start with a capital letter and end with a full stop.`, `<div class="jum">${sh.map(esc).join(" &nbsp;/&nbsp; ")}</div>`+L(2), esc(s.sv)); },
    copy: (s,num) => task(num,`Read it twice, cover it, then write it from memory.`, `<div class="sv box">${esc(s.sv)}</div>`+L(2), esc(s.sv)),
  };
  const sheets = [];
  const B = (title, theme, items) => sheets.push({title, theme, html: items.join("")});
  // 1 vocab recall
  { n=0; const W = words.length>=14?words:words.concat(shuf((rs[0]?rs[0].terms||[]:[]))); const it=[]; 
    take(W,6,0).forEach(w=>it.push(mk.mean(w,++n))); take(W,4,6).forEach(w=>it.push(mk.toSv(w,++n))); take(W,4,10).forEach(w=>it.push(mk.use(w,++n))); take(mainS,2,0).forEach(s=>it.push(mk.copy(s,++n)));
    B("Word recall","Words you have saved and met this week",it); }
  // 2 word order & grammar
  { n=0; const it=[]; take(mainS,6,2).forEach(s=>it.push(mk.order(s,++n))); take(mainS,4,8).forEach(s=>it.push(mk.cloze(s,++n))); take(mainS,3,12).forEach(s=>it.push(mk.trans(s,++n))); take(mainS,2,15).forEach(s=>it.push(mk.copy(s,++n)));
    B("Word order & sentences","Build correct Swedish sentences (verb in second place in a main clause)",it); }
  // 3 topic terms
  { n=0; const it=[]; const T = terms.length>=8?terms:terms.concat(words); const m = take(T,8,0); const en = shuf(m.map(x=>x[1])); const letters="ABCDEFGH";
    key.push([++n, m.map(x=>`${esc(x[0])} = ${esc(x[1])}`).join("; ")]);
    it.push(`<div class="tk"><div class="ti"><b>${n}.</b> Match each Swedish term with its English meaning. Write the letter on the line.</div><div class="mt"><div>${m.map((x,i)=>`<p>${i+1}. <b class="sv">${esc(x[0])}</b> ____</p>`).join("")}</div><div>${en.map((x,i)=>`<p>${letters[i]}. ${esc(x)}</p>`).join("")}</div></div></div>`);
    take(T,3,8).forEach(w=>it.push(mk.use(w,++n))); take(T,2,11).forEach(w=>it.push(task(++n,`Explain in your own words, in Swedish or English: <b class="sv">${esc(w[0])}</b>`, L(2), `Meaning: ${esc(w[1])}`)));
    take(topS,4,0).forEach(s=>it.push(mk.cloze(s,++n))); take(topS,3,4).forEach(s=>it.push(mk.trans(s,++n))); take(topS,2,7).forEach(s=>it.push(mk.copy(s,++n)));
    B("Topic terms","Technical words from your Learn-topics readings",it); }
  // 4 golf & coaching
  { n=0; const it=[]; take(golfS,5,0).forEach(s=>it.push(mk.trans(s,++n))); take(golfS,4,5).forEach(s=>it.push(mk.cloze(s,++n))); take(golfS,2,9).forEach(s=>it.push(mk.order(s,++n))); take(words,3,14).forEach(w=>it.push(mk.use(w,++n))); take(golfS,2,11).forEach(s=>it.push(mk.copy(s,++n)));
    B("Golf & coaching","Phrases you could use on the course or when coaching",it); }
  // 5 free writing
  { n=0; const it=[]; const W = take(words,6,0).map(w=>w[0]);
    it.push(task(++n,`Write 4–5 Swedish sentences about your day today. Try to use at least three of these words: <b class="sv">${W.slice(0,6).map(esc).join(", ")}</b>`, L(5), "Answers vary. Check word order, verb forms and that you used 3 target words."));
    it.push(task(++n,`Write 4 Swedish sentences about the last reading you did. What happened or what did you learn?`, L(5), "Answers vary. Compare facts with the reading."));
    it.push(task(++n,`Write 3 questions in Swedish you could ask a golf pro, a colleague or a new neighbour.`, L(4), "Answers vary. Questions should start with a question word or have the verb first (Har du…? Kan du…?)."));
    take(words,4,6).forEach(w=>it.push(mk.use(w,++n))); take(mainS,3,17).forEach(s=>it.push(mk.trans(s,++n))); take(mainS,2,20).forEach(s=>it.push(mk.copy(s,++n)));
    B("Free writing","Write in your own words",it); }
  return {sheets, key, src};
}
function wsKeyHTML(num, ans){ return `<li><b>${num}.</b> ${ans}</li>`; }
function renderWorksheets(wk){
  wk = wk || mondayOf(today());
  const ws = wsBuild(wk);
  // key per sheet: wsBuild's key list is flat; split by restart of numbering
  const groups = []; ws.key.forEach(([n,a])=>{ if(n===1) groups.push([]); groups[groups.length-1].push([n,a]); });
  const weeks = Object.keys(S.ws.weeks).sort().reverse();
  const nice = d => new Date(d+"T12:00").toLocaleDateString(undefined,{month:"long",day:"numeric",year:"numeric"});
  const toc = `<ol class="wstoc">${ws.sheets.map((s,i)=>`<li><button class="wsgo" data-ws="${i}"><b>${i+1}. ${esc(s.title)}</b><small>${esc(s.theme)} · about 15 min</small></button></li>`).join("")}<li><button class="wsgo" data-ws="key"><b>Answer key</b><small>Print last and check your work</small></button></li></ol>`;
  const sheets = ws.sheets.map((s,i)=>`<section class="wsp" id="wsp-${i}"><header class="wsh"><div><b>Läsa · Writing practice ${i+1} of 5</b><br><span>${esc(s.title)} — ${esc(s.theme)}</span></div><div class="wsm">Week of ${nice(wk)}<br>Name ______________ Date ________</div></header><p class="wsn">About 15 minutes. Use a pencil. Say each answer aloud before you write.</p>${s.html}</section>`).join("");
  const keys = `<section class="wsp wskey" id="wsp-key"><header class="wsh"><div><b>Answer key</b><br><span>Week of ${nice(wk)} · check your own work</span></div></header>${groups.map((g,i)=>`<h3>Worksheet ${i+1}: ${esc(ws.sheets[i].title)}</h3><ol class="kl">${g.map(([n,a])=>wsKeyHTML(n,a)).join("")}</ol>`).join("")}</section>`;
  app.innerHTML = `<header class="top noprint"><div class="wrap"><h1>Worksheets</h1></div></header><div class="wrap noprint" style="padding-bottom:20px"><div class="card"><p style="margin-top:0"><b>Week of ${nice(wk)}</b> · built from ${esc(ws.src.how)} (${ws.src.ids.length} readings) and your saved words.</p><p class="note">5 worksheets (about 15 min each) plus an answer key on the last pages. Black &amp; white, US Letter. Works offline.</p><button class="btn" id="wsprint">${li("print",16)} Print all (5 sheets + key)</button> <button class="btn" id="wsback">Back to Progress</button>
  ${weeks.length>1?`<p class="note">Earlier weeks:</p><div class="chips">${weeks.filter(w=>w!==wk).map(w=>`<button class="chip" data-go="#/ws/${w}">${nice(w)}</button>`).join("")}</div>`:""}</div></div><div class="wsdoc">${sheets}${keys}</div>`;
  { const c=document.querySelector(".wrap.noprint .card"); if(c) c.insertAdjacentHTML("beforeend", `<h3 class="wsth">This week's set</h3>${toc}`); }
  document.querySelectorAll(".wsgo").forEach(b=>b.onclick=()=>{ const t=document.getElementById("wsp-"+b.dataset.ws); if(t) t.scrollIntoView({behavior:"smooth",block:"start"}); });
  $("#wsprint").onclick = () => window.print(); $("#wsback").onclick = () => { location.hash = "#/progress"; };
  window.scrollTo(0,0);
}


/* ===== Shadowing mode: listen, say it, get graded (offline model -> online recogniser -> self-rating) ===== */
if(!S.shadow || typeof S.shadow!=="object") S.shadow = {hist:{}, sent:{}, best:0};
const SHN = w => String(w).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");
function lev(a,b){ const m=a.length,n=b.length; if(!m) return n; if(!n) return m; let p=Array.from({length:n+1},(_,j)=>j); for(let i=1;i<=m;i++){ const c=[i]; for(let j=1;j<=n;j++) c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1)); p=c; } return p[n]; }
const shEq = (a,b) => a===b || (a.length>=5 && b.length>=5 && lev(a,b)<=1);
function shGrade(target, hyp){
  const tw = target.split(/\s+/).filter(w=>SHN(w)), T = tw.map(SHN), H = String(hyp||"").split(/\s+/).map(SHN).filter(Boolean);
  const n=T.length, m=H.length, dp=Array.from({length:n+1},()=>new Array(m+1).fill(0));
  for(let i=1;i<=n;i++) for(let j=1;j<=m;j++) dp[i][j] = shEq(T[i-1],H[j-1]) ? dp[i-1][j-1]+1 : Math.max(dp[i-1][j],dp[i][j-1]);
  const hit = new Array(n).fill(false); let i=n, j=m;
  while(i>0 && j>0){ if(shEq(T[i-1],H[j-1]) && dp[i][j]===dp[i-1][j-1]+1){ hit[i-1]=true; i--; j--; } else if(dp[i-1][j]>=dp[i][j-1]) i--; else j--; }
  const ok = hit.filter(Boolean).length;
  return {words:tw, hit, score: n ? Math.round(100*ok/n) : 0};
}
function shLog(key, score, method, missed){
  const t = today(), h = (S.shadow.hist[t] = S.shadow.hist[t] || {n:0, sum:0, best:0}), o = S.shadow.sent[key] || {tries:0};
  h.n++; h.sum += score; h.best = Math.max(h.best, score); S.shadow.best = Math.max(S.shadow.best||0, score);
  S.shadow.sent[key] = {score, last:t, tries:o.tries+1, method, missed: missed||[], due: score<70 ? addDays(t,3) : null};
  save();
}
function shStreak(){ let n=0, d=today(); if(!S.shadow.hist[d]) d = addDays(d,-1); while(S.shadow.hist[d]){ n++; d = addDays(d,-1); } return n; }
function shDue(prefix){ const t=today(); return Object.entries(S.shadow.sent).filter(([k,v])=>v.due && v.due<=t && (!prefix || k.startsWith(prefix+":"))).map(([k])=>k); }
const SR_CLS = window.SpeechRecognition || window.webkitSpeechRecognition;
async function shEngine(){
  try{ const m = await import("./stt/stt.js"); if(await m.modelCached()) return {kind:"offline", m}; }catch(e){}
  if(SR_CLS && navigator.onLine) return {kind:"online"};
  return {kind:"record"};
}
const ENG_LABEL = {offline:"on-device model (works offline)", online:"online speech recognition", record:"record yourself and rate yourself"};
async function blobTo16k(blob){ const ab = await blob.arrayBuffer(); const ctx = new (window.AudioContext||window.webkitAudioContext)(); const buf = await new Promise((res,rej)=>ctx.decodeAudioData(ab,res,rej)); try{ctx.close();}catch(e){}
  const off = new OfflineAudioContext(1, Math.max(1600,Math.ceil(buf.duration*16000)), 16000), src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start(); return (await off.startRendering()).getChannelData(0); }
function shMarkHTML(g){ return g.words.map((w,i)=> g.hit[i] ? `<span class="shok">${esc(w)}</span>` : `<span class="shmiss">${esc(w)}</span>`).join(" "); }
let shSess = {n:0, sum:0, missed:{}};
function openShadow(i){
  const st = player.story; if(!st) return; pauseStory(); i = Math.max(0, Math.min(st.sentences.length-1, i)); player.i = i; highlight(i); updatePlayer();
  const s = st.sentences[i], key = st.id+":"+i, prev = S.shadow.sent[key], due = shDue(st.id).length;
  const canRec = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  $(".sheet").innerHTML = `<div class="grab"></div><div class="wrap prac shad">
   <div class="wordrow"><span class="lbl" style="flex:1;margin:0">Shadowing · sentence ${i+1} of ${st.sentences.length}</span><button class="iconbtn" id="xs" aria-label="Close">${li("x",20)}</button></div>
   <div class="psv" id="shsv">${esc(s.sv)}</div><div class="sen">${esc(s.en)}</div>
   <p class="note" id="sheng">Grading by: …</p>
   <div class="row"><button class="btn" id="shl">${li("play",16)} Listen</button><button class="btn primary" id="shs">${li("mic",16)} Listen, then say it</button></div>
   <div id="shres" class="shres" aria-live="polite">${prev?`Last time: <b>${prev.score}%</b> (${prev.last}).`:"Listen to the native voice, then say the sentence out loud."}</div>
   <div id="shmiss"></div>
   <div class="row" style="margin-top:8px"><button class="btn" id="shprev">‹ Previous</button><button class="btn" id="shnext">Next sentence ›</button></div>
   ${due?`<div class="row"><button class="btn" id="shdue">Weak sentences due (${due})</button></div>`:""}
   <p class="note" id="shsum">${shSess.n?`This session: ${shSess.n} sentence${shSess.n>1?"s":""}, average ${Math.round(shSess.sum/shSess.n)}%.`:""}</p>
   <p class="note">Honest note: the score shows how clearly the recogniser understood each word you said. It is not a judgement of your accent. Sentences under 70% come back in 3 days.</p></div>`;
  const msg = t => { $("#shres").innerHTML = t; };
  let eng = {kind:"record"}; shEngine().then(e => { eng = e; const el=$("#sheng"); if(el) el.textContent = "Grading by: " + ENG_LABEL[e.kind] + (canRec||e.kind==="online"?"":" (microphone not available)"); });
  $("#xs").onclick = () => { stopRec(); try{ shRecog && shRecog.abort(); }catch(e){} closeSheet(); };
  $("#shprev").onclick = () => openShadow(i-1); $("#shnext").onclick = () => openShadow(i+1);
  const dueB = $("#shdue"); if(dueB) dueB.onclick = () => { const k = shDue(st.id).map(x=>+x.split(":")[1]).sort((a,b)=>a-b); const nx = k.find(x=>x!==i) ?? k[0]; if(nx!=null) openShadow(nx); };
  $("#shl").onclick = () => { stopAll(); play(s.a, s.sv); };
  const finish = (score, method, g, hyp) => {
    const missed = g ? g.words.filter((w,k)=>!g.hit[k]) : [];
    shLog(key, score, method, missed.map(SHN)); shSess.n++; shSess.sum += score; missed.forEach(w=>{ shSess.missed[SHN(w)] = w.replace(/[^\p{L}\-]/gu,"").toLowerCase(); });
    if(g) $("#shsv").innerHTML = shMarkHTML(g);
    msg(`<span class="shscore">${score}%</span> ${method==="self"?"(your own rating)":""}${hyp!=null?`<br><span class="note">Heard: “${esc(hyp)||"…nothing clear"}”</span>`:""}<br><span class="note">${score>=85?"Very clear.":score>=70?"Good. A few words were unclear.":"Underlined words were missed. Listen again and try once more; this sentence will come back in 3 days."}</span>`);
    const mm = $("#shmiss"); mm.innerHTML = missed.length ? `<p class="note" style="margin:6px 0 2px">Missed words (tap to add to flashcards):</p><div class="chips">${missed.map(w=>`<button class="chip shchip" data-w="${esc(w.replace(/[^\p{L}\-]/gu,"").toLowerCase())}">+ ${esc(w)}</button>`).join("")}</div>` : "";
    mm.querySelectorAll("[data-w]").forEach(b => b.onclick = () => { const w=b.dataset.w, e=D.lex[w]; saveItem({sv:w, en:(e&&e[0])||"", kind:"word"}, b, w); });
    const sm = $("#shsum"); if(sm) sm.textContent = `This session: ${shSess.n} sentence${shSess.n>1?"s":""}, average ${Math.round(shSess.sum/shSess.n)}%.`;
  };
  const selfRate = (why, url) => { msg(`${why}<br>${url?`<button class="btn" id="shbk">${li("play",16)} Voice, then me</button> `:""}How did it go? <div class="row" style="margin-top:6px"><button class="btn" data-r="33">1 · Hard</button><button class="btn" data-r="67">2 · OK</button><button class="btn" data-r="100">3 · Good</button></div>`);
    const bk = $("#shbk"); if(bk) bk.onclick = () => { me.pause(); play(s.a, s.sv, () => setTimeout(()=>{ me.src=url; me.play().catch(()=>{}); }, 400)); };
    document.querySelectorAll("#shres [data-r]").forEach(b => b.onclick = () => finish(+b.dataset.r, "self", null, null)); };
  const gradeText = hyps => { let best = null; (Array.isArray(hyps)?hyps:[hyps]).forEach(h => { const g = shGrade(s.sv, h); if(!best || g.score>best.g.score) best = {g, h}; }); finish(best.g.score, eng.kind, best.g, best.h); };
  const say = async () => {
    const btn = $("#shs");
    if(rec && rec.state==="recording"){ stopRec(); return; }
    if(eng.kind==="online"){
      try{ shRecog = new SR_CLS(); shRecog.lang = "sv-SE"; shRecog.interimResults = false; shRecog.maxAlternatives = 3; let got = false;
        shRecog.onresult = ev => { got = true; const r = ev.results[0], alts = []; for(let k=0;k<r.length;k++) alts.push(r[k].transcript); gradeText(alts); };
        shRecog.onerror = ev => { got = true; if(ev.error==="not-allowed" || ev.error==="service-not-allowed") selfRate("The microphone or speech recognition is blocked (allow it in Settings › Safari › Microphone and Speech Recognition). Say it aloud and rate yourself."); else if(ev.error==="no-speech") msg("I didn't hear anything. Try again."); else { eng = {kind:"record"}; msg("Online recognition isn't available now (" + esc(ev.error) + "). Switched to record + self-rating; tap again."); } };
        shRecog.onend = () => { if(btn){ btn.innerHTML = li("mic",16)+" Listen, then say it"; btn.classList.remove("recording"); } if(!got) msg("I didn't hear anything. Try again."); };
        shRecog.start(); btn.textContent = "Listening… speak now"; btn.classList.add("recording"); msg("Listening…");
      }catch(e){ selfRate("Speech recognition couldn't start. Say it aloud and rate yourself."); }
      return;
    }
    try{
      recStream = recStream && recStream.active ? recStream : await navigator.mediaDevices.getUserMedia({audio:true});
    }catch(err){ selfRate("The microphone isn't available (permission refused or no microphone). Say it aloud and rate yourself."); return; }
    try{
      const chunks = []; rec = new MediaRecorder(recStream);
      rec.ondataavailable = e => { if(e.data && e.data.size) chunks.push(e.data); };
      rec.onstop = async () => { btn.innerHTML = li("mic",16)+" Listen, then say it"; btn.classList.remove("recording"); if(!chunks.length){ msg("Nothing was recorded. Try again."); return; }
        const blob = new Blob(chunks, {type: rec.mimeType || "audio/webm"}); const url = URL.createObjectURL(blob); if(recs[key]) URL.revokeObjectURL(recs[key]); recs[key] = url;
        if(eng.kind==="offline"){ msg("Checking what you said on this device…"); try{ const a = await blobTo16k(blob); gradeText(await eng.m.transcribe(a, 16000)); }catch(e){ selfRate("The offline model couldn't run here (" + esc(String(e&&e.message||e)).slice(0,80) + ").", url); } }
        else selfRate("Recorded.", url); };
      rec.start(); btn.textContent = "Done"; btn.classList.add("recording"); msg("Recording… say the sentence, then tap Done.");
      setTimeout(()=>{ if(rec && rec.state==="recording") stopRec(); }, 15000);
    }catch(e){ selfRate("Recording isn't supported here. Say it aloud and rate yourself."); }
  };
  $("#shs").onclick = () => { if(rec && rec.state==="recording" || (shRecog && $("#shs").classList.contains("recording"))){ if(eng.kind==="online"){ try{shRecog.stop();}catch(e){} } else stopRec(); return; } stopAll(); play(s.a, s.sv, () => setTimeout(say, 250)); };
  $(".sheet").onclick = null;
  $(".sheet").classList.add("open"); $(".backdrop").classList.add("open"); $(".sheet").scrollTop=0;
}
let shRecog = null;
function shTrendHTML(){
  const days = Object.keys(S.shadow.hist).sort().slice(-14);
  if(!days.length) return `<p class="note" style="margin-top:0">No shadowing yet. Open any reading and tap the Shadowing button to listen, say it, and get a score.</p>`;
  const bars = "▁▂▃▄▅▆▇█", avg = d => Math.round(S.shadow.hist[d].sum / S.shadow.hist[d].n);
  const due = shDue().length;
  return `<p style="margin-top:0"><b>${shStreak()}</b>-day streak · best sentence <b>${S.shadow.best||0}%</b> · ${due} weak sentence${due===1?"":"s"} due</p>
   <p class="trend" aria-label="Daily average score">${days.map(d=>bars[Math.min(7,Math.floor(avg(d)/12.5))]).join("")}</p>
   <table class="shtab"><tr><th>Date</th><th>Sentences</th><th>Average</th><th>Best</th></tr>${days.slice(-7).reverse().map(d=>`<tr><td>${d.slice(5)}</td><td>${S.shadow.hist[d].n}</td><td>${avg(d)}%</td><td>${S.shadow.hist[d].best}%</td></tr>`).join("")}</table>`;
}
async function shModelCard(){
  const box = $("#shmodel"); if(!box) return;
  let m = null; try{ m = await import("./stt/stt.js"); }catch(e){ box.innerHTML = `<p class="note" style="margin-top:0">The offline speech model needs the installed web app (not the single-file copy). Online recognition and self-rating still work.</p>`; return; }
  const cached = await m.modelCached(), bytes = cached ? await m.cacheBytes() : 0;
  box.innerHTML = cached ? `<p style="margin-top:0">Offline speech model is on this device (${Math.round(bytes/1048576)} MB). Shadowing is graded without internet.</p><button class="btn" id="mdel">Delete offline speech model</button>`
   : `<p class="note" style="margin-top:0">Download once (about 115 MB, use Wi-Fi) so shadowing is graded on this device without internet. Model: KB-Whisper tiny (Swedish, Apache-2.0). Needs a recent iPad with a few hundred MB of free memory.</p><button class="btn" id="mdl">${li("down",16)} Download offline speech model (~115 MB)</button><p class="note" id="mprog"></p>`;
  const d = $("#mdl"); if(d) d.onclick = async () => { d.disabled = true; try{ await m.download(p => { const el=$("#mprog"); if(el) el.textContent = "Downloading… " + p.pct + "%" + (p.total?` (${Math.round(p.loaded/1048576)} of ${Math.round(p.total/1048576)} MB)`:""); }); }catch(e){ const el=$("#mprog"); if(el) el.textContent = "Download failed: " + String(e&&e.message||e).slice(0,100) + ". Try again on Wi-Fi."; d.disabled=false; return; } shModelCard(); };
  const x = $("#mdel"); if(x) x.onclick = async () => { await m.removeModel(); shModelCard(); };
}

function renderProgress(){
  const A = S.adapt, L = lvl(), from = A.last || A.start || today();
  const st = weekStats(from, addDays(today(),1));
  if(pendingNote){ pendingNote.seen = 1; const h=A.hist[A.hist.length-1]; if(h) h.seen=1; save(); }
  const last = A.hist[A.hist.length-1];
  const allR = D.books.flatMap(b=>b.readings), readAll = allR.filter(isRead).length;
  const {due, fresh} = sessionItems(), up = upcoming(), mx = Math.max(1,...up.map(d=>d.n)), learned = Object.values(S.srs).filter(r=>r.box>=2).length;
  const on = D.books.filter(b=>b.readings.some(r=>isRead(r)||isStarted(r)));
  app.innerHTML = `<header class="top"><div class="wrap"><h1>Progress</h1></div></header><div class="wrap" style="padding-bottom:110px">
  <div class="section ovw"><div class="card"><div class="today"><div class="stat"><b>${readAll}<small> of ${allR.length}</small></b><span>parts read</span></div><div class="stat"><b>${S.saved.length}</b><span>saved words</span></div><div class="stat"><b>${LEVELS[L].code}</b><span>your level</span></div></div><div class="jump"><a data-jump="cards">Cards</a><a data-jump="rd">Reading</a><a data-jump="lvl">Level</a><a data-jump="ws">Worksheets</a></div></div></div>
  <div class="section" id="sec-cards"><h3>Today's cards</h3><div class="card"><div class="today"><div class="stat"><b>${fresh.length}</b><span>new</span></div><div class="stat"><b>${due.length}</b><span>to review</span></div><div class="stat"><b>${learned}</b><span>learned</span></div></div>
   <div style="margin-top:14px">${(due.length+fresh.length)?`<button class="btn primary" data-go="#/review" style="width:100%;justify-content:center">Start today's cards</button>`:`<div class="empty" style="padding:8px">All done for today. New cards arrive tomorrow.</div>`}</div>
   ${up.some(d=>d.n)?`<div class="week" aria-label="Cards due in the next 7 days">${up.map(d=>`<div><i style="height:${Math.max(3,Math.round(46*d.n/mx))}px"></i>${d.n}<br>${new Date(d.d+"T12:00").toLocaleDateString(undefined,{weekday:"short"})}</div>`).join("")}</div>`:""}
   <details class="cset"><summary>Card settings</summary><div class="row" style="align-items:center;justify-content:space-between;margin-top:10px"><span>New cards per day</span><span class="seg" id="npd">${[10,25,40].map(n=>`<button class="${S.settings.newPerDay===n?"on":""}" data-n="${n}">${n}</button>`).join("")}</span></div>
   <div class="row" style="align-items:center;justify-content:space-between;margin-top:12px"><span>Cards from</span><span class="seg" id="pool">${[["all","Both"],["list","My list"],["saved","Saved"]].map(([k,l])=>`<button class="${S.settings.pool===k?"on":""}" data-p="${k}">${l}</button>`).join("")}</span></div>
   <p class="note" style="margin:12px 0 0">Missed cards come back in 3 days. Known cards come back in 1 week, 2 weeks, then a month.</p></details></div></div>
  <div class="section" id="sec-rd"><h3>Reading</h3><div class="card">${on.length ? on.map(b=>{ const n=b.readings.length, d=b.readings.filter(isRead).length, ip=b.readings.filter(isStarted).length, all=d===n, pc=Math.round(b.readings.reduce((t,r)=>t+partPct(r),0)/n); return `<div class="pcourse${all?" complete":""}"><span class="pct">${all?li("check",14)+" ":""}${esc(b.en||b.title)}</span><span class="pcn">${all?"Read":`${d} of ${n} read${ip?` · ${ip} in progress`:""}`}</span><div class="cbar"><i style="width:${pc}%"></i></div></div>`; }).join("") : `<p class="note" style="margin:0">Nothing started yet. Open any part on the Novels, Golf or Topics tab.</p>`}</div></div>
  <div class="section" id="sec-lvl"><h3>Your level</h3><div class="card"><div class="ladder">${[1,2,3,4].map(k=>`<div class="${k===L?"on":""}"><b>${LEVELS[k].code}</b><span>${LEVELS[k].name}</span></div>`).join("")}</div>
   <p><b>${LEVELS[L].name} · ${LEVELS[L].code}:</b> ${LEVELS[L].desc}.</p>
   <p class="note">${last ? esc(last.why) : "You start at Level 1, the simpler version of each passage."} ${nextCheck()}</p>
   <details class="cset"><summary>How levels work</summary><p class="note">Once a week Läsa looks at your reading speed and how many words you saved or looked up. Fast reading with few saved words moves you up one level; slow reading or many saved words moves you down one. You can always switch a passage to Simpler or Harder yourself.</p></details></div></div>
  <div class="section" id="sec-wk"><h3>This week so far</h3><div class="card"><div class="today"><div class="stat"><b>${Math.round(st.wpm)||"–"}</b><span>words / min</span></div><div class="stat"><b>${st.words}</b><span>words read</span></div><div class="stat"><b>${Math.round(st.min)}</b><span>minutes</span></div><div class="stat"><b>${st.saves}</b><span>saved</span></div></div>
</div></div>
  <div class="section"><h3>Weekly notes</h3>${A.hist.length ? A.hist.slice().reverse().map(noteHTML).join("") : `<div class="card empty">Your first weekly note arrives 7 days after you start reading.</div>`}</div>
  <div class="section" id="sec-sh"><h3>Shadowing</h3><div class="card">${shTrendHTML()}<div id="shmodel" style="margin-top:10px"></div></div></div>
  <div class="section" id="sec-ws"><h3>Worksheets</h3><div class="card"><p class="note" style="margin-top:0">5 printable worksheets each week, made from what you read and saved.</p><button class="btn" data-go="#/ws">${li("print",16)} This week's worksheets</button></div></div>
  <div class="section" id="sec-theme"><h3>Theme</h3><div class="card"><div class="row" style="align-items:center;justify-content:space-between"><span>Colours</span><span class="seg" id="theme">${[["light","Light"],["dark","Dark"],["auto","Auto"]].map(([k,l])=>`<button class="${getTheme()===k?"on":""}" data-th="${k}">${l}</button>`).join("")}</span></div><p class="note" style="margin:10px 0 0">Auto follows your phone's setting.</p></div></div>
  <div class="section" id="sec-off"><h3>Offline</h3><div class="card"><p class="note" style="margin-top:0">Clips you play are kept for offline use. Save all audio now to read anywhere.</p>
   <button class="btn" id="offl">${li("down",16)} Save all audio for offline</button><p class="note" id="offm"></p></div></div></div>`;
  $("#offl").onclick = saveOffline;
  $("#theme").onclick = e => { const b = e.target.closest("[data-th]"); if(!b) return; setTheme(b.dataset.th); $("#theme").querySelectorAll("button").forEach(x => x.classList.toggle("on", x===b)); };
  $("#npd").onclick = e => { const b=e.target.closest("[data-n]"); if(b){ S.settings.newPerDay=+b.dataset.n; save(); renderProgress(); $("#sec-cards details").open = true; } };
  $("#pool").onclick = e => { const b=e.target.closest("[data-p]"); if(b){ S.settings.pool=b.dataset.p; save(); renderProgress(); $("#sec-cards details").open = true; } };
  shModelCard();
}
async function saveOffline(){
  const m = $("#offm");
  if(!("caches" in window) || !/^https?:/.test(location.protocol)){ m.textContent = "Offline saving works once Läsa is opened from a web address (http or https), not from a file."; return; }
  const files = new Set();
  D.books.forEach(b=>b.readings.forEach(r=>r.sents.forEach(s=>{ files.add(s.s.a); files.add(s.h.a); })));
  Object.values(D.lex).forEach(e=>e[1]&&files.add(e[1]));
  D.stories.forEach(s=>s.sentences.forEach(x=>{ files.add(x.a); x.toks.forEach(t=>t.a&&files.add(t.a)); }));
  D.master.words.concat(D.master.phrases).forEach(w=>w.a&&files.add(w.a));
  const list = [...files], c = await caches.open("lasa-audio-v2"); let done = 0, miss = 0;
  $("#offl").disabled = true;
  for(let k=0;k<list.length;k+=8){
    await Promise.all(list.slice(k,k+8).map(async f => { const u = AB+f; try{ if(!(await c.match(u))){ const r = await fetch(u); if(r.ok) await c.put(u, r); else miss++; } }catch(e){ miss++; } done++; }));
    m.textContent = `Saving audio… ${done} of ${list.length}`;
  }
  m.textContent = `Saved ${list.length-miss} audio clips for offline use.${miss?" "+miss+" clips weren't available.":""}`; $("#offl").disabled = false;
}

/*BRAIN-START*/
/* ===================== Hjärngympa (brain training) =====================
   Own storage key lasa_brain_v1 (lasa_v1 is only read, never changed here). */
const BKEY = "lasa_brain_v1";
let B = {}; try { B = JSON.parse(localStorage.getItem(BKEY)||"{}") || {}; } catch(e) { B = {}; }
B = Object.assign({v:1, drills:{}, days:[], en:false}, B);
if(!B.drills || typeof B.drills!=="object") B.drills = {};
if(!Array.isArray(B.days)) B.days = [];
const bsave = () => { try { localStorage.setItem(BKEY, JSON.stringify(B)); } catch(e) {} };
const bd = id => (B.drills[id] = Object.assign({level:1, best:{}, plays:0, last:null, hist:[]}, B.drills[id]||{}));
/* English first, Swedish smaller beneath */
const T = (sv, en) => `<span class="tt"><span class="ten">${en}</span><span class="tsv" lang="sv">${sv}</span></span>`;
let bTimers = [];
const bT = (f, ms) => { const t = setTimeout(f, ms); bTimers.push(t); return t; };
function brainStop(){ bTimers.forEach(clearTimeout); bTimers = []; }
const shuffle = a => { a = a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
function bStreak(){ const set = new Set(B.days); let d = today(), n = 0; if(!set.has(d)) d = addDays(d,-1); while(set.has(d)){ n++; d = addDays(d,-1); } return n; }
function bBestStreak(){ const ds = [...new Set(B.days)].sort(); let best = 0, cur = 0, prev = null; ds.forEach(d => { cur = (prev && addDays(prev,1)===d) ? cur+1 : 1; best = Math.max(best,cur); prev = d; }); return best; }

let _bpool = null;
/* Drills use ONLY DT's own list: the master word list (words.json) plus his saved words, minus "Knew it" removed ones. */
const dispEn = g => { let t = String(g||"").split(";")[0].replace(/\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  const alts = t.split(/\s*\/\s*/).map(x => x.trim()).filter(Boolean); if(!alts.length) return "";
  let o = alts.slice(0,2).join(" / "); if(o.length > 28) o = alts[0]; return o; };
function brainPool(){
  if(_bpool) return _bpool;
  const m = new Map();
  const add = (sv, en, a, src) => { const w = String(sv||"").toLowerCase().trim(); if(!/^[a-zåäöé][a-zåäöé -]{0,17}$/.test(w) || m.has(w) || isRemoved(w)) return;
    const lx = D.lex[w] || []; const g = dispEn(en || lx[0]); if(!g || /no gloss/i.test(g)) return; m.set(w, {sv:w, en:g, a:a || lx[1] || "", src}); };
  masterAll.forEach(x => { if(x.kind === "word") add(x.sv, x.en, x.a, "list"); });
  S.saved.forEach(x => { if(x.kind === "word") add(x.sv, x.en, null, "saved"); });
  _bpool = [...m.values()];
  return _bpool;
}
/* pick n words with different Swedish and different English, so no two cards or options look the same */
const bpick = (n, pool) => { const out = [], ses = new Set(), ens = new Set(); for(const w of shuffle(pool || brainPool())){ if(out.length >= n) break; const e = w.en.toLowerCase(); if(ses.has(w.sv) || ens.has(e)) continue; ses.add(w.sv); ens.add(e); out.push(w); } return out; };
const bget = w => brainPool().find(x => x.sv === w) || {sv:w, en:"", a:(D.lex[w]||[])[1]||""};
const BMIN = 3;
const bfew = (c, need) => { c.stage.innerHTML = `<div class="card bstart"><p>${T(`Din ordlista har för få ord för den här övningen än (${brainPool().length} ord, minst ${need} behövs). Spara fler ord när du läser, så kan du spela.`, `Your word list has too few words for this drill yet (${brainPool().length} words, at least ${need} needed). Save more words while you read, then you can play.`)}</p><button class="btn" data-go="#/">${T("Alla övningar","All drills")}</button></div>`; };
/* odd one out: groups made only from words in DT's list (a word sits in one group only) */
const BCATS = [
  ["golf","golf","klubba grepp uppställning sving bana hål slag utslag inspel putta chippa ruff flagga tränare elev övning lektion uppvärmning sikta avstånd riktning"],
  ["kroppen","the body","axlar knä höft handled halsen"],
  ["kläder","clothes","kappa stövlar mössa handske"],
  ["känslor","feelings","rädd glad ledsen orolig nyfiken lycklig"],
  ["verb i grundform","verbs (infinitive)","göra vara kunna vilja veta ge hitta skicka sitta behöva gilla ställa lägga visa förklara bestämma begå leta passa beställa betala berätta besöka tjäna märka stå"],
  ["ord för tid","time words","alltid aldrig redan ännu tidigare förut någonsin"],
  ["verb i dåtid","verbs (past tense)","stod fortsatte trodde hamnade gick fick såg"],
  ["sjukdom och värk","illness and pain","förkylning värk huvudvärk"]
].map(([sv,en,ws]) => ({sv, en, all: ws.split(" ")}));
const bcats = () => { const ok = new Set(brainPool().map(w => w.sv)); return BCATS.map(x => Object.assign({}, x, {words: x.all.filter(w => ok.has(w))})); };
const say = (x) => { if(x) play(x.a || null, x.sv); };

/* ---------- drills ---------- */
const DRILLS = [
 {id:"par", icon:"grid", sv:"Minnespar", en:"Memory pairs", dsv:"Vänd två kort. Hitta svenska ordet och dess betydelse.", den:"Turn two cards. Find the Swedish word and its meaning.",
  run(c){ const ws = bpick([6,8,10][c.lv-1]), np = ws.length; if(np < BMIN) return bfew(c, BMIN);
    const cards = shuffle(ws.flatMap((w,i) => [{k:i, t:w.sv, sv:1, w}, {k:i, t:w.en, sv:0, w}]));
    c.stage.innerHTML = `<p class="bq">${T("Hitta paren.","Find the pairs.")}</p><div class="pgrid n${np}">${cards.map((x,i)=>`<button class="pcard" data-i="${i}" aria-label="Card ${i+1}"><span>${esc(x.t)}</span></button>`).join("")}</div>`;
    let open = [], moves = 0, found = 0, lock = false;
    c.stage.querySelectorAll(".pcard").forEach(b => b.onclick = () => { const i = +b.dataset.i, x = cards[i]; if(lock || b.classList.contains("up") || b.classList.contains("ok")) return;
      b.classList.add("up"); if(x.sv) say(x.w); open.push([b,x]);
      if(open.length === 2){ moves++; const [[b1,x1],[b2,x2]] = open; open = [];
        if(x1.k === x2.k){ found++; b1.classList.add("ok"); b2.classList.add("ok"); c.fb(`Rätt! ${esc(x1.w.sv)} = ${esc(x1.w.en)}`, `Right! ${esc(x1.w.sv)} means ${esc(x1.w.en)}`, 1); c.add(10*c.lv); c.prog(found, np);
          if(found === np) bT(() => c.end({correct:np, total:moves, acc:Math.min(1, np*1.6/moves)}), 700); }
        else { lock = true; c.fb("Inte ett par. Försök igen.", "Not a pair. Try again.", 0); bT(() => { b1.classList.remove("up"); b2.classList.remove("up"); lock = false; }, 900); } } });
    c.prog(0, np); }},
 {id:"siffror", icon:"hash", sv:"Ordkedja", en:"Word chain", dsv:"Lyssna på orden från din lista och tryck dem i samma ordning.", den:"Listen to the words from your list and tap them in the same order.",
  run(c){ const keys = bpick([6,8,10][c.lv-1]); if(keys.length < 4) return bfew(c, 4);
    let len = [3,4,5][c.lv-1], trial = 0, pass = 0, strikes = 0; const maxT = 8, pace = [1300,1100,950][c.lv-1];
    const next = () => { if(strikes >= 2 || trial >= maxT) return c.end({correct:pass, total:trial, acc:trial?pass/trial:0, extra:`Longest chain: ${len-1+(strikes<2?1:0)} words`});
      trial++; c.prog(trial-1, maxT); const seq = Array.from({length:len}, () => Math.floor(Math.random()*keys.length)); let k = 0;
      c.stage.innerHTML = `<p class="bq">${T(`Lyssna: ${len} ord`, `Listen: ${len} words`)}</p><div class="bshow" id="bshow">…</div>`;
      const step = () => { if(k >= seq.length){ $("#bshow").textContent = ""; return bT(ask, 300); } const x = keys[seq[k]]; $("#bshow").textContent = c.lv === 3 ? "•" : x.sv; say(x); k++; bT(() => { $("#bshow").textContent = ""; bT(step, 200); }, pace); };
      bT(step, 600);
      const ask = () => { const got = [];
        c.stage.innerHTML = `<p class="bq">${T("Tryck orden i samma ordning.","Tap the words in the same order.")}</p><div class="bgot" id="bgot">&nbsp;</div><div class="npad wpad">${keys.map((x,i)=>`<button class="nkey" data-n="${i}">${esc(x.sv)}${c.lv===1?`<small>${esc(x.en)}</small>`:""}</button>`).join("")}</div><div class="row"><button class="btn" id="bundo">${T("Ångra","Undo")}</button></div>`;
        const show = () => { $("#bgot").textContent = got.length ? got.map(i=>keys[i].sv).join(" · ") : "\u00a0"; };
        $("#bundo").onclick = () => { got.pop(); show(); };
        c.stage.querySelectorAll(".nkey").forEach(b => b.onclick = () => { got.push(+b.dataset.n); say(keys[+b.dataset.n]); show();
          if(got.length === seq.length){ const ok = got.every((v,i) => v === seq[i]);
            if(ok){ pass++; c.add(len*10); c.fb(`Rätt! ${len} ord i rad.`, `Right! ${len} words in a row.`, 1); len++; }
            else { strikes++; c.fb(`Fel. Det var: ${seq.map(i=>keys[i].sv).join(", ")}.`, `Wrong. It was: ${seq.map(i=>keys[i].en).join(", ")}.`, 0); }
            c.stage.querySelectorAll(".nkey").forEach(x => x.disabled = true); bT(next, 1500); } }); };
    };
    next(); }},
 {id:"ordminne", icon:"eye", sv:"Ordminne", en:"Word recall", dsv:"Titta på orden. Sedan väljer du de ord du såg.", den:"Look at the words. Then pick the words you saw.",
  run(c){ const n = Math.min([5,7,9][c.lv-1], Math.floor(brainPool().length/2)); if(n < BMIN) return bfew(c, BMIN*2); const secs = [9,11,12][c.lv-1], rounds = 3; let r = 0, hitsT = 0, totT = 0;
    const round = () => { if(r >= rounds) return c.end({correct:hitsT, total:totT, acc:totT?hitsT/totT:0}); r++; c.prog(r-1, rounds);
      const all = bpick(n*2), shown = all.slice(0,n), other = all.slice(n, n*2);
      c.stage.innerHTML = `<p class="bq">${T(`Kom ihåg orden. ${secs} sekunder.`, `Remember the words. ${secs} seconds.`)}</p><div class="cbar tbar"><i id="btime" style="width:100%"></i></div><div class="wlist">${shown.map(w=>`<div class="wchip"><b>${esc(w.sv)}</b>${c.lv===1?`<small>${esc(w.en)}</small>`:""}</div>`).join("")}</div>`;
      requestAnimationFrame(() => { const t = $("#btime"); if(t){ t.style.transition = `width ${secs}s linear`; t.style.width = "0%"; } });
      bT(() => { const opts = shuffle(shown.concat(other)), pick = new Set();
        c.stage.innerHTML = `<p class="bq">${T("Vilka ord såg du? Tryck på dem och sedan Klar.","Which words did you see? Tap them, then Done.")}</p><div class="opts">${opts.map((w,i)=>`<button class="opt" data-i="${i}">${esc(w.sv)}</button>`).join("")}</div><div class="row"><button class="btn primary" id="bdone">${T("Klar","Done")}</button></div>`;
        c.stage.querySelectorAll(".opt").forEach(b => b.onclick = () => { const i = +b.dataset.i; pick.has(i) ? pick.delete(i) : pick.add(i); b.classList.toggle("sel"); });
        $("#bdone").onclick = () => { let hit = 0, miss = 0; c.stage.querySelectorAll(".opt").forEach(b => { const w = opts[+b.dataset.i], was = shown.includes(w), p = pick.has(+b.dataset.i); b.disabled = true; if(was && p){ hit++; b.classList.add("ok"); } else if(was){ b.classList.add("miss"); } else if(p){ miss++; b.classList.add("bad"); } });
          const sc = Math.max(0, hit - miss); hitsT += sc; totT += n; c.add(sc*10*c.lv);
          c.fb(`Du hittade ${hit} av ${n}${miss?`, ${miss} fel`:""}.`, `You found ${hit} of ${n}${miss?`, ${miss} wrong`:""}.`, hit >= n-1 && !miss);
          bT(round, 2200); }; }, secs*1000); };
    round(); }},
 {id:"udda", icon:"shapes", sv:"Udda ordet", en:"Odd one out", dsv:"Ett ord hör inte till gruppen. Hitta det snabbt.", den:"One word does not belong to the group. Find it fast.",
  run(c){ const BC = bcats(); let k = [4,5,6][c.lv-1]; while(k > 3 && BC.filter(x => x.words.length >= k-1).length < 2) k--;
    const cats = BC.filter(x => x.words.length >= k-1); if(cats.length < 2) return bfew(c, 8); const secs = [12,9,6][c.lv-1], rounds = 10; let r = 0, ok = 0;
    const round = () => { if(r >= rounds) return c.end({correct:ok, total:rounds, acc:ok/rounds}); r++; c.prog(r-1, rounds);
      const main = shuffle(cats)[0]; const oddCat = shuffle(BC.filter(x => x !== main && x.words.length))[0];
      const group = shuffle(main.words).slice(0, k-1), ow = shuffle(oddCat.words.filter(w => !main.words.includes(w)))[0];
      const items = shuffle(group.concat([ow])); const t0 = Date.now(); let done = false;
      c.stage.innerHTML = `<p class="bq">${T("Vilket ord passar inte in?","Which word does not fit?")}</p><div class="cbar tbar"><i id="btime" style="width:100%"></i></div><div class="opts big">${items.map(w=>`<button class="opt" data-w="${esc(w)}">${esc(w)}</button>`).join("")}</div>`;
      requestAnimationFrame(() => { const t = $("#btime"); if(t){ t.style.transition = `width ${secs}s linear`; t.style.width = "0%"; } });
      const fin = (w) => { if(done) return; done = true; const right = w === ow;
        c.stage.querySelectorAll(".opt").forEach(b => { b.disabled = true; if(b.dataset.w === ow) b.classList.add("ok"); else if(b.dataset.w === w) b.classList.add("bad"); });
        if(right){ ok++; c.add(10*c.lv + Math.max(0, Math.round((secs*1000-(Date.now()-t0))/1000))); }
        c.fb(`${w==null?"Tiden är slut. ":right?"Rätt! ":"Fel. "}${esc(ow)} hör till ${oddCat.sv}. De andra är ${main.sv}.`, `${w==null?"Time is up. ":right?"Right! ":"Wrong. "}${esc(ow)} belongs to ${oddCat.en}. The others are ${main.en}.`, right);
        bT(round, 1900); };
      c.stage.querySelectorAll(".opt").forEach(b => b.onclick = () => { say(bget(b.dataset.w)); fin(b.dataset.w); });
      bT(() => fin(null), secs*1000); };
    round(); }},
 {id:"lyssna", icon:"vol", sv:"Hör och välj", en:"Listen and pick", dsv:"Lyssna på ordet. Välj rätt svar.", den:"Listen to the word. Choose the right answer.",
  run(c){ const rounds = 12, pool = brainPool().filter(w => w.a), nopt = Math.min([4,4,6][c.lv-1], pool.length); let r = 0, ok = 0;
    if(nopt < BMIN) return bfew(c, BMIN);
    const round = () => { if(r >= rounds) return c.end({correct:ok, total:rounds, acc:ok/rounds}); r++; c.prog(r-1, rounds);
      const ans = shuffle(pool)[0]; const near = pool.filter(w => w !== ans && w.en.toLowerCase() !== ans.en.toLowerCase()); const sim = bpick(nopt-1, (c.lv > 1 ? near : near.filter(w => Math.abs(w.sv.length - ans.sv.length) <= 2)).length >= nopt-1 ? (c.lv > 1 ? near : near.filter(w => Math.abs(w.sv.length - ans.sv.length) <= 2)) : near);
      const opts = shuffle([ans].concat(sim)); const showSv = c.lv === 1;
      c.stage.innerHTML = `<p class="bq">${T(showSv?"Vilket ord hör du?":"Vad betyder ordet?", showSv?"Which word do you hear?":"What does the word mean?")}</p><div class="row center"><button class="btn primary bplay" id="bpl">${li("vol",18)} ${T("Lyssna igen","Play again")}</button></div><div class="opts">${opts.map((w,i)=>`<button class="opt" data-i="${i}">${esc(showSv?w.sv:w.en)}</button>`).join("")}</div>`;
      $("#bpl").onclick = () => say(ans); bT(() => say(ans), 300);
      c.stage.querySelectorAll(".opt").forEach(b => b.onclick = () => { const w = opts[+b.dataset.i], right = w === ans;
        c.stage.querySelectorAll(".opt").forEach(x => { x.disabled = true; if(opts[+x.dataset.i] === ans) x.classList.add("ok"); }); if(!right) b.classList.add("bad");
        if(right){ ok++; c.add(10*c.lv); }
        c.fb(`${right?"Rätt!":"Fel."} ${esc(ans.sv)} = ${esc(ans.en)}`, `${right?"Right!":"Wrong."} ${esc(ans.sv)} means ${esc(ans.en)}`, right); bT(round, 1700); }); };
    round(); }},
 {id:"pussel", icon:"type", sv:"Ordpussel", en:"Word puzzle", dsv:"Hitta bokstaven som saknas, eller lägg bokstäverna i rätt ordning.", den:"Find the missing letter, or put the letters in the right order.",
  run(c){ const rounds = 8; const [mn, mx] = [[4,7],[4,6],[6,10]][c.lv-1]; const pool = shuffle(brainPool().filter(w => /^[a-zåäöé]+$/.test(w.sv) && w.sv.length >= mn && w.sv.length <= mx)); let r = 0, ok = 0;
    if(pool.length < BMIN) return bfew(c, BMIN);
    const ABC = "abcdefghijklmnoprstuvyåäö";
    const round = () => { if(r >= rounds || r >= pool.length) return c.end({correct:ok, total:r, acc:r?ok/r:0}); const w = pool[r]; r++; c.prog(r-1, rounds);
      if(c.lv === 1){ const i = 1 + Math.floor(Math.random()*(w.sv.length-1)), L = w.sv[i];
        const opts = shuffle([L].concat(shuffle(ABC.split("").filter(x => x !== L)).slice(0,3)));
        c.stage.innerHTML = `<p class="bq">${T("Vilken bokstav saknas?","Which letter is missing?")}</p><div class="bshow mono">${esc(w.sv.slice(0,i))}<u>_</u>${esc(w.sv.slice(i+1))}</div><p class="bhint">${T("Betyder","Means")}: <b>${esc(w.en)}</b></p><div class="opts letters">${opts.map(x=>`<button class="opt" data-l="${x}">${x}</button>`).join("")}</div>`;
        c.stage.querySelectorAll(".opt").forEach(b => b.onclick = () => { const right = b.dataset.l === L; c.stage.querySelectorAll(".opt").forEach(x => { x.disabled = true; if(x.dataset.l === L) x.classList.add("ok"); }); if(!right) b.classList.add("bad");
          if(right){ ok++; c.add(10); } say(w); c.fb(`${right?"Rätt!":"Fel."} Ordet är ${esc(w.sv)}.`, `${right?"Right!":"Wrong."} The word is ${esc(w.sv)}.`, right); bT(round, 1600); });
      } else { let tiles = shuffle(w.sv.split("").map((ch,i)=>({ch,i}))); if(tiles.map(t=>t.ch).join("") === w.sv) tiles = tiles.reverse(); const got = [];
        c.stage.innerHTML = `<p class="bq">${T("Lägg bokstäverna i rätt ordning.","Put the letters in the right order.")}</p><p class="bhint">${T("Betyder","Means")}: <b>${esc(w.en)}</b></p><div class="bshow mono" id="bans">&nbsp;</div><div class="opts letters">${tiles.map((t,j)=>`<button class="opt" data-j="${j}">${t.ch}</button>`).join("")}</div><div class="row"><button class="btn" id="bundo">${T("Ångra","Undo")}</button><button class="btn" id="bskip">${T("Visa svaret","Show answer")}</button></div>`;
        const show = () => { $("#bans").textContent = got.length ? got.map(j=>tiles[j].ch).join("") : "\u00a0"; };
        const finish = (right) => { c.stage.querySelectorAll("button").forEach(x => x.disabled = true); if(right){ ok++; c.add(10*c.lv + w.sv.length); } $("#bans").textContent = w.sv; say(w);
          c.fb(`${right?"Rätt!":"Svaret är"} ${esc(w.sv)} = ${esc(w.en)}`, `${right?"Right!":"The answer is"} ${esc(w.sv)} means ${esc(w.en)}`, right); bT(round, 1800); };
        c.stage.querySelectorAll(".opt").forEach(b => b.onclick = () => { got.push(+b.dataset.j); b.disabled = true; show(); if(got.length === tiles.length) finish(got.map(j=>tiles[j].ch).join("") === w.sv); });
        $("#bundo").onclick = () => { const j = got.pop(); if(j != null) c.stage.querySelector(`.opt[data-j="${j}"]`).disabled = false; show(); };
        $("#bskip").onclick = () => finish(false); } };
    round(); }},
 {id:"nback", icon:"repeat", sv:"Ord-N-back", en:"Word N-back", dsv:"Ord visas ett i taget. Tryck Samma om ordet är samma som N steg tidigare.", den:"Words appear one at a time. Tap Same if the word is the same as N steps back.",
  run(c){ const N = c.lv, len = 20 + N, ms = [2600,2400,2300][c.lv-1]; const set = bpick(6); if(set.length < BMIN) return bfew(c, BMIN); const seq = [];
    for(let i=0;i<len;i++){ seq.push(i >= N && Math.random() < .33 ? seq[i-N] : set[Math.floor(Math.random()*set.length)]); }
    let i = -1, hit = 0, fa = 0, targets = 0, correct = 0, tapped = false;
    c.stage.innerHTML = `<p class="bq">${T(N===1?"Samma som förra ordet?":`Samma som för ${N} ord sedan?`, N===1?"Same as the previous word?":`Same as ${N} words ago?`)}</p><div class="bshow big" id="bshow">…</div><div class="row center"><button class="btn primary bsame" id="bsame">Same</button></div>`;
    const isT = j => j >= N && seq[j] === seq[j-N];
    $("#bsame").onclick = () => { if(i < 0 || tapped) return; tapped = true; const ok = isT(i); ok ? hit++ : fa++; $("#bshow").classList.add(ok ? "good" : "badw"); c.fb(ok?"Rätt!":"Inte samma.", ok?"Right!":"Not the same.", ok); };
    const step = () => { if(i >= 0){ const t = isT(i); if(t) targets++; if((t && tapped) || (!t && !tapped && i >= N)) correct++; }
      i++; c.prog(i, len); if(i >= len){ const tot = len - N; c.add(0); return c.end({correct, total:tot, acc:correct/tot, extra:`Caught ${hit} of ${targets} repeats · ${fa} wrong taps`}); }
      tapped = false; const el = $("#bshow"); el.className = "bshow big"; el.textContent = seq[i].sv; say(seq[i]); if(correct) c.setScore(correct*5*c.lv); bT(step, ms); };
    bT(step, 900); }}
];

function brainHome(){
  _bpool = null;
  const n = brainPool().length, st = bStreak();
  return `<div class="brainhome"><p class="sub topicsub">Short memory games with words from your own list. 3–5 minutes each.</p>
  <p class="bline">${li("cal",16)} ${st?`<b>${st===1?"1 day":`${st} days`} in a row</b> · `:""}${n} words from your list</p>
  <div class="books">${DRILLS.map(d => { const s = bd(d.id), best = Math.max(0, ...Object.values(s.best||{}).map(Number));
    return `<section class="book course drill"><div class="chead"><span class="cicon" aria-hidden="true">${li(d.icon,22)}</span><div class="ctitle"><h3>${d.en}</h3><p class="cdesc"><span lang="sv">${d.sv}</span></p></div></div>
    <p class="dd">${d.den}</p>
    <button class="cnext" data-go="#/brain/${d.id}"><span class="nl"><b>Level ${s.level} of 3</b><small>${s.plays?`Best score ${best}`:"Not played yet"}</small></span><span class="cbtn">Play ›</span></button></section>`; }).join("")}</div></div>`;
}
function brainBanner(){
  const lastId = U.last.brain && U.last.brain.id, d = DRILLS.find(x => x.id === lastId), fresh = DRILLS.find(x => !bd(x.id).plays);
  const pick = d || fresh || DRILLS[0];
  return `<button class="tbanner" data-go="#/brain/${pick.id}">${li(pick.icon,16)}<span class="tb"><b>${d?"Play again":"Try"}: ${pick.en}</b><small lang="sv">${pick.sv} · level ${bd(pick.id).level} of 3</small></span><span class="cbtn">›</span></button>`;
}

function renderBrain(id){
  const dr = DRILLS.find(d => d.id === id); if(!dr){ location.hash = "#/"; return; }
  _bpool = null; const s = bd(id); U.last.brain = {kind:"drill", id}; usave();
  app.innerHTML = `<header class="top"><div class="wrap"><button class="iconbtn" data-go="#/">‹ Back</button><h1>${dr.en}</h1></div></header>
  <div class="wrap brain"><div class="chead bhd"><span class="cicon">${li(dr.icon,22)}</span><div class="ctitle"><h3>${dr.en} <small lang="sv">${dr.sv}</small></h3></div></div>
  <div class="bstat"><span>Level <b>${s.level}</b> of 3</span><span>Score <b id="bsc">0</b></span><span>Best <b>${s.best[s.level]||0}</b></span><span id="bprog"></span></div>
  <div class="cbar"><i id="bbar" style="width:0%"></i></div><div id="bstage" class="bstage"></div><div id="bfb" class="bfb" aria-live="polite"></div></div>`;
  const stage = $("#bstage"); let score = 0;
  const c = { lv: s.level, stage,
    add(n){ score += n; $("#bsc").textContent = score; }, setScore(n){ score = n; $("#bsc").textContent = score; },
    prog(i, n){ $("#bbar").style.width = Math.round(100*i/n) + "%"; $("#bprog").textContent = `${Math.min(i+1,n)}/${n}`; },
    fb(sv, en, ok){ const f = $("#bfb"); f.className = "bfb " + (ok ? "good" : "badf"); f.innerHTML = T(sv, en); },
    end(res){ brainStop(); const lv = s.level, acc = res.acc || 0, prevBest = s.best[lv] || 0, rec = score > prevBest;
      if(rec) s.best[lv] = score; s.plays++; s.last = today(); s.hist = (s.hist||[]).concat([{d:today(), lv, score, acc:Math.round(acc*100)}]).slice(-20);
      let move = 0; if(acc >= .85 && lv < 3){ s.level = lv+1; move = 1; } else if(acc < .5 && lv > 1){ s.level = lv-1; move = -1; }
      if(!B.days.includes(today())) B.days.push(today()); B.days = B.days.slice(-400); bsave();
      $("#bbar").style.width = "100%"; $("#bfb").innerHTML = ""; $("#bfb").className = "bfb";
      stage.innerHTML = `<div class="card bres"><p class="lbl">Finished!</p><div class="today"><div class="stat"><b>${score}</b><span>points</span></div><div class="stat"><b>${Math.round(acc*100)}%</b><span>correct</span></div><div class="stat"><b>${bStreak()}</b><span>days in a row</span></div></div>
      ${rec?`<p class="brec">${T("Nytt rekord på den här nivån!","New best score at this level!")}</p>`:`<p class="note">${T(`Rekord på nivå ${lv}: ${prevBest}`, `Best at level ${lv}: ${prevBest}`)}</p>`}
      ${res.extra?`<p class="note">${esc(res.extra)}</p>`:""}
      <p class="note">${move>0?T(`Bra! Nästa gång: nivå ${s.level}, lite svårare.`, `Well done! Next time: level ${s.level}, a bit harder.`):move<0?T(`Nästa gång: nivå ${s.level}, lite lättare.`, `Next time: level ${s.level}, a bit easier.`):T(`Du stannar på nivå ${lv}.`, `You stay at level ${lv}.`)}</p>
      <div class="row"><button class="btn primary" id="bagain">Play again</button><button class="btn" data-go="#/">All games</button></div></div>`;
      $("#bagain").onclick = () => renderBrain(id); }
  };
  stage.innerHTML = `<div class="card bstart"><p>${T(dr.dsv, dr.den)}</p><p class="note">Level ${s.level} of 3. It changes with how you do.</p><button class="btn primary" id="bgo">Start</button></div>`;
  $("#bgo").onclick = () => { stage.innerHTML = ""; dr.run(c); };
}
/*BRAIN-END*/

route();
if("serviceWorker" in navigator && /^https?:/.test(location.protocol) && !window.SINGLE_FILE) navigator.serviceWorker.register("sw.js").catch(()=>{});
window.__lasa = {audio, S, sessionItems, grade, addDays, today, weeklyCheck, levelMix, flushSession, decide, weekStats, RMAP, READINGS, player, save};
})();

/* redesign: in-page jump links on Progress */
document.addEventListener("click", e => { const j = e.target.closest && e.target.closest("[data-jump]"); if(!j) return; const t = document.getElementById("sec-"+j.dataset.jump); if(t) t.scrollIntoView({behavior:"smooth", block:"start"}); });
