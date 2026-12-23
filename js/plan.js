window.__B=window.__B||{};__B['plan']='2026-10-13a';
// ▸ plan.js — ПЛАН: потребность по заказам (из макроса CorelDRAW или вставкой текста), проверка наличия на складе,
// бронь из наличия, подбор обрезка под полосу, статусы закупки: закупить → заказано → получено
// Строка плана: {id, order, mat, size, w, l, qty (целых листов), stripW, stripL (полоса «дорезать», 0 = нет),
//                status:'buy'|'ordered'|'received', booked (листов, забронировано из наличия),
//                stripBook:{w,l,place}|null (забронированный обрезок под полосу), created}
// Фильтры «По заказам» (иконки): planUI.f = {open,closed,date,pct}; любые можно включать вместе, хранятся на устройстве
const PLAN_SEEN_KEY='lm7_plan_seen';
const PLAN_UI_KEY='lm7_plan_ui';               // свёрнутость заказов / материалов / блока «Готово» (только на этом устройстве)
const PLAN_MAX_AGE=3*24*60*60*1000;            // сообщение из макроса ждёт до 3 суток, если приложение было закрыто
const SZ_RE='(\\d{2,5})\\s*[хxХX×*]\\s*(\\d{2,5})';
let planUI={}; try{ planUI=JSON.parse(localStorage.getItem(PLAN_UI_KEY)||'{}')||{}; }catch(e){ planUI={}; }
function savePlanUI(){ try{ localStorage.setItem(PLAN_UI_KEY,JSON.stringify(planUI)); }catch(e){} }

// ── Разбор текста заявки ──
// «На Заказ №105 требуется:
//  * ПВХ 3 мм - 1220х2440мм - 1шт + 1220х456 мм,
//  * Акрил 3 мм (мол.) - 1220х2440 мм - 2шт. + 1220х355 мм»
function parsePlanText(text){
  const out=[];
  String(text||'').split(/\r\n|\n|\r|\u2028/).forEach(raw=>{
    let s=raw.replace(/^[\s*•·\-–—]+/,'').replace(/^\d+[.)]\s+/,'').trim();
    if(!s) return;
    const all=[...s.matchAll(new RegExp(SZ_RE,'g'))];
    if(!all.length) return;                                    // заголовок и прочий текст пропускаем
    let mat=s.split(/\s[-–—]\s/)[0];
    if(mat===s || new RegExp(SZ_RE).test(mat)) mat=s.slice(0,all[0].index);
    mat=mat.replace(/[-–—:,\s]+$/,'').trim();
    const rest=s.slice(mat.length);
    const sizes=[...rest.matchAll(new RegExp(SZ_RE,'g'))];
    if(!mat||!sizes.length) return;
    const sheet=sizes[0];
    let strip=null;
    if(sizes[1] && /\+/.test(rest.slice(sheet.index+sheet[0].length,sizes[1].index))) strip=sizes[1];
    const q=rest.match(/(\d+(?:[.,]\d+)?)\s*(?:шт|лист)/i);          // «1шт», «4 листа», «0,7 листа»
    const qF=q?parseFloat(q[1].replace(',','.')):null;
    const w=+sheet[1], l=+sheet[2];
    // размер изделия в скобках после листа: «ПВХ 8 мм - 1220х2440 мм (1159х2388) - 5 листа»
    let det=null;
    if(!strip&&sizes[1]&&/\(/.test(rest.slice(sheet.index+sheet[0].length,sizes[1].index))) det=`${sizes[1][1]}×${sizes[1][2]}`;
    if(!q){ out.push({mat,w,l,qty:strip?0:1,sw:strip?+strip[1]:0,sl:strip?+strip[2]:0,simple:!strip}); return; }
    if(strip){ out.push({mat,w,l,qty:Math.round(qF),sw:+strip[1],sl:+strip[2]}); return; }
    const isSheet=sheetCandidates(mat).some(sh=>sameDims(sh,{w,l}));
    if(!isSheet){                                                       // размер — раскладка, а не лист: повторяем её нужное число раз
      for(let k=0;k<Math.max(1,Math.round(qF));k++) out.push({mat,w,l,qty:1,sw:0,sl:0,simple:true});
      return;
    }
    // размер — лист, количество в листах (может быть дробным: 0,7 листа → полоса во всю ширину)
    const W=Math.min(w,l), L=Math.max(w,l);
    let whole=Math.floor(qF), frac=qF-whole;
    if(frac>=PLAN_WHOLE_RATIO){ whole++; frac=0; }
    out.push({mat,w,l,qty:whole,sw:frac>0.001?W:0,sl:frac>0.001?Math.round(frac*L):0,frac:qF!==Math.round(qF)?qF:null,det});
  });
  return out.filter(x=>!x.simple).concat(planFromBlocks(out.filter(x=>x.simple)));
}

// ── Размеры листов по материалам (первое слово названия). Порядок не важен: берётся самый маленький лист, на который помещается раскладка ──
const SHEETS_BY_FAMILY={
  'акрил':[[1220,2440],[2050,3050]],
  'пвх':[[1220,2440],[2050,3050]],
  'акп':[[1220,2440],[1500,4000],[1220,4000],[1500,5000]],
  'фанера':[[1220,2440],[1500,2440],[1500,1500]],
  'полик-нат':[[2050,3050]],
  'абс':[[1200,600],[1240,615],[1220,900]],
  'дсп':[[2750,2070]],
  'пэт':[[1250,2050],[1220,2440]]
};
const PLAN_WHOLE_RATIO=0.75;   // раскладка занимает ≥ 75% длины листа — считаем целым листом (остаток слишком мал)
const familyOf=mat=>String(mat||'').toLowerCase().replace(/\s+/g,' ').trim().split(' ')[0];
function sheetCandidates(mat){
  const f=SHEETS_BY_FAMILY[familyOf(mat)];
  return f?f.map(([w,l])=>({w,l})):SIZES.map(parseSizeStr).filter(Boolean);
}
// Помещается ли раскладка a×b на лист sh; ширина листа W — меньшая сторона. Возвращает занятую длину листа
function fitBlock(a,b,sh){
  const W=Math.min(sh.w,sh.l), L=Math.max(sh.w,sh.l);
  let len=null;
  [[a,b],[b,a]].forEach(([bw,bl])=>{ if(bw<=W&&bl<=L&&(len===null||bl<len)) len=bl; });
  return len===null?null:{W,L,len};
}
function placeBlock(mat,a,b){
  let best=null;
  const tryList=list=>list.forEach(sh=>{ const f=fitBlock(a,b,sh); if(f&&(!best||sh.w*sh.l<best.area)) best={sh,f,area:sh.w*sh.l}; });
  tryList(sheetCandidates(mat));
  if(!best) tryList(SIZES.map(parseSizeStr).filter(Boolean));   // семейство неизвестно или не влезло — любой лист из справочника
  return best;
}
// Раскладки «Материал - 1155х2038 мм» (без количества) → листы.
// Блок, занимающий ≥75% листа, считается целым листом. Меньший блок остаётся В СВОЁМ РАЗМЕРЕ (300×150 так и пишется,
// не растягивается до ширины листа): так под него можно найти небольшой обрезок. Каждый малый блок — отдельная строка плана.
function planFromBlocks(list){
  const groups=new Map(), res=[];
  list.forEach(x=>{
    const pb=placeBlock(x.mat,x.w,x.l);
    if(!pb){ res.push({mat:x.mat,w:x.w,l:x.l,qty:1,sw:0,sl:0,blocks:[x.w+'×'+x.l],noFit:true}); return; }   // не помещается ни на один лист
    const key=x.mat+'||'+pb.sh.w+'x'+pb.sh.l;
    if(!groups.has(key)) groups.set(key,{mat:x.mat,sh:pb.sh,whole:[],small:[]});
    const g=groups.get(key);
    if(pb.f.len/pb.f.L>=PLAN_WHOLE_RATIO) g.whole.push(x.w+'×'+x.l); else g.small.push({w:x.w,l:x.l});
  });
  groups.forEach(g=>{
    if(g.whole.length) res.push({mat:g.mat,w:g.sh.w,l:g.sh.l,qty:g.whole.length,sw:0,sl:0,blocks:g.whole});
    g.small.forEach(b=>res.push({mat:g.mat,w:g.sh.w,l:g.sh.l,qty:0,sw:b.w,sl:b.l}));
  });
  return res;
}
const normName=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
function canonMat(name){ const a=normMaterial(String(name).replace(/\s+/g,' ').trim()); return MATS.find(m=>normName(m)===normName(a))||a; }   // normMaterial: акрил без цвета → (мол.)
function fmtSheet(w,l){
  const hit=SIZES.find(s=>{ const p=parseSizeStr(s); return p&&p.w===w&&p.l===l; });
  return hit||`${w}х${l}`;
}
const sameDims=(a,b)=>a&&b&&((a.w===b.w&&a.l===b.l)||(a.w===b.l&&a.l===b.w));

// Размер полосы для ЗАКУПКИ: если полоса идёт во всю ширину листа, её длина округляется вверх до 100 мм (1177 → 1200), не больше длины листа.
// Только для показа; подбор обрезка и раскладка работают по точным размерам.
const ceil100=v=>Math.ceil(v/100)*100;
function stripBuyDims(l){
  const W=Math.min(l.w,l.l), L=Math.max(l.w,l.l);
  let a=l.stripW, b=l.stripL;
  if(a===W&&b!==W) b=Math.min(ceil100(b),L);          // полоса во всю ширину листа — длину округляем вверх
  else if(b===W&&a!==W) a=Math.min(ceil100(a),L);
  return a+'×'+b;                                      // обычный кусок (300×150) — как есть
}

// ── Добавление строк (с проверкой повторов) ──
// auto=true — заявка из CorelDRAW: без вопросов. Если заказа нет — создаётся новый со всеми строками;
// если есть — добавляются только строки, которых в заказе ещё нет (материал + лист + размер полосы). Повторная отправка дублей не даёт.
function addPlanFromText(order,text,baseId,auto){
  order=String(order||'').trim().replace(/\s+/g,' ');
  if(!order){ const m=String(text).match(/Заказ\s*№?\s*([^\s:,]+)/i); order=m?m[1]:''; }
  if(!order){ toast('Укажите заказ','err'); return false; }
  const unhideMats=mats=>{                                   // позицию удаляли (✕), а в файле она снова есть — возвращаем
    if(typeof matDone==='undefined') return; let ch=false;
    mats.forEach(m=>{ if(matDoneHidden(order,m)){ matDone[mdKey(order,m)]=[3,Date.now()]; ch=true; } });
    if(ch) persistMatDone();
  };
  const parsed=parsePlanText(text);
  if(!parsed.length){ toast('Не удалось разобрать заявку: нужны строки вида «Материал - 1220х2440 - 1шт + 1220х456»','err'); return false; }
  if(!db.plan) db.plan=[];
  const base=baseId||Date.now()*100;
  let lines=parsed.map((p,i)=>({id:base+i,order,mat:canonMat(p.mat),size:fmtSheet(p.w,p.l),w:p.w,l:p.l,qty:p.qty,stripW:p.sw,stripL:p.sl,blocks:p.blocks||null,frac:p.frac||null,noFit:!!p.noFit,det:p.det||null,status:'buy',booked:0,created:now()}));
  lines=lines.filter(l=>!db.plan.some(x=>x.id===l.id));          // уже добавлено (с другого устройства)
  if(!lines.length) return false;
  const isNewOrder=!db.plan.some(x=>x.order===order)&&!ordersList().some(o=>o.key===order);
  if(auto){
    const lineKey=l=>[l.mat,l.w+'x'+l.l,l.stripW||0,l.stripL||0,l.det||''].join('|');
    // Повторы внутри заявки (два одинаковых размера одного материала) — это РАЗНЫЕ детали, их вносим все.
    // Повторная отправка не дублирует строки, а ОБНОВЛЯЕТ их: изменилось количество листов (раскладку доработали) — берём новое;
    // у старой строки не было размера изделия, а теперь есть — дополняем. Строки, которых в новой заявке нет, не трогаем.
    const exist=db.plan.filter(x=>x.order===order&&!x.fromBrak), byKey=new Map(), used=new Set();
    exist.forEach(x=>{ const k=lineKey(x); if(!byKey.has(k)) byKey.set(k,[]); byKey.get(k).push(x); });
    let updated=0; const updMats=new Set();
    const fresh=[];
    lines.forEach(l=>{
      const hit=(byKey.get(lineKey(l))||[]).find(x=>!used.has(x.id));
      if(hit){ used.add(hit.id); if(hit.qty!==l.qty){ hit.qty=l.qty; hit.blocks=l.blocks; hit.frac=l.frac; updated++; updMats.add(l.mat); } return; }
      if(l.det){
        const old=exist.find(x=>!used.has(x.id)&&!x.det&&x.mat===l.mat&&x.w===l.w&&x.l===l.l&&(x.stripW||0)===(l.stripW||0)&&(x.stripL||0)===(l.stripL||0));
        if(old){ used.add(old.id); old.det=l.det; old.qty=l.qty; old.blocks=l.blocks; old.frac=l.frac; updated++; updMats.add(l.mat); return; }
      }
      fresh.push(l);
    });
    lines=fresh;
    unhideMats(updMats);
    if(updated){ save(); renderAll(); }
    if(!lines.length){
      toast(updated?`🔄 Заказ ${order}: обновлено строк плана: ${updated}`:`Заказ ${order}: все материалы уже в плане`,'info');
      return updated>0;
    }
  }

  const repeats=lines.filter(l=>db.plan.some(x=>x.order===order&&x.mat===l.mat));
  const commit=list=>{
    if(!list.length){ toast('Повторы пропущены, новых строк нет','info'); return; }
    unhideMats(new Set(list.map(l=>l.mat)));
    list.forEach(l=>db.plan.push(l)); ensureOrder(order);
    save(); fillOrderSelects(); renderAll();
    toast(auto?(isNewOrder?`🆕 Новый заказ ${order}: строк ${list.length}`:`➕ В заказ ${order} добавлено строк: ${list.length}`):`📋 В план добавлено строк: ${list.length} (заказ ${order})`,'ok');
  };
  if(auto){ commit(lines); return true; }
  if(repeats.length){
    const desc=repeats.map(l=>`• ${l.mat} — ${l.size} — ${l.qty} шт`+(l.stripW?` + ${l.stripW}×${l.stripL}`:'')).join('\n');
    askDialog(`По заказу ${order} эти материалы уже есть в плане:\n${desc}\n\nВсё равно добавить?`,'Всё равно добавить','Пропустить повторы','bprim',
      ()=>commit(lines),()=>commit(lines.filter(l=>!repeats.includes(l))));
    return true;
  }
  commit(lines); return true;
}
function addPlanManual(){
  const order=document.getElementById('plan-order-inp').value;
  const text=document.getElementById('plan-text').value;
  if(addPlanFromText(order,text)){
    document.getElementById('plan-text').value='';
    togglePlanAdd(false);
  }
}
// Форма заявки — панель «add-plan», открывается кнопкой «＋» внизу (navPlusClick)
function togglePlanAdd(force){
  const p=document.getElementById('add-plan'); if(!p) return;
  if(force===undefined) toggleAddPanel('add-plan'); else p.classList.toggle('open',!!force);
}

// Сообщение из макроса (строка «<код>::plan»)
// Отчёт для макроса Corel: какие листы и обрезки по заявке есть в наличии, каких нет (свободные = склад минус бронь под заказы)
function planAvailabilityReport(order,text){
  const items=parsePlanText(text); if(!items.length) return '';
  const ctx=planContext(), sheets=new Map(), strips=[], out=[];
  items.forEach(it=>{
    const mat=canonMat(it.mat), size=fmtSheet(it.w,it.l), k=mat+'||'+size;
    if(it.qty>0){ if(!sheets.has(k)) sheets.set(k,{mat,size,need:0}); sheets.get(k).need+=it.qty; }
    if(it.sw>0&&it.sl>0) strips.push({mat,size,w:it.sw,l:it.sl,k});
  });
  const freeOf=k=>Math.max(0,(ctx.stockQ[k]||0)-(ctx.res[k]||[]).reduce((s,x)=>s+x.left,0));
  sheets.forEach((g,k)=>{
    const free=freeOf(k), ok=free>=g.need;
    const bg=ok?[]:planBiggerSheets(ctx,g.mat,g.size);
    out.push(`${ok?'ЕСТЬ:':'НЕТ:'} ${g.mat} ${g.size}: нужно ${g.need} л., в наличии ${free}${ok?'':' — докупить '+(g.need-free)+(bg.length?' (но есть крупнее: '+planBiggerTxt(bg)+')':'')}`);
  });
  strips.forEach(s=>{
    const sc=findStripScraps(s.mat,s.w,s.l,0);
    if(sc.length){ const c=sc[0]; out.push(`ЕСТЬ: ${s.mat} полоса ${s.w}×${s.l}: есть обрезок ${c.w}×${c.l}${c.place?' ('+c.place+')':''}`); }
    else { const fr=freeOf(s.k); out.push(`${fr>0?'ЕСТЬ:':'НЕТ:'} ${s.mat} полоса ${s.w}×${s.l}: обрезка нет${fr>0?', можно из листа '+s.size+' (свободно '+fr+')':' и листа '+s.size+' нет'}`); }
  });
  return out.join('\n');
}

function handleInboxPlan(p){
  if(!p||!p.id||localStorage.getItem(PLAN_SEEN_KEY)===p.id) return;
  localStorage.setItem(PLAN_SEEN_KEY,p.id);
  const age=Date.now()-new Date(p.t).getTime();
  if(isNaN(age)||age>PLAN_MAX_AGE) return;
  const baseId=(parseInt(String(p.id).replace(/\D/g,'').slice(-12),10)||0)*100;  // одинаковые id на всех устройствах → нет дублей
  if(p.path&&typeof setOrderPath==='function') setOrderPath(p.order||'',p.path);   // путь к файлу для кнопки 📂
  go('plan',document.getElementById('nbtn-plan'));
  addPlanFromText(p.order||'',p.text||'',baseId||undefined,true);
  try{ const rep=planAvailabilityReport(p.order||'',p.text||''); if(rep&&typeof sbPostReply==='function') sbPostReply(p.id,p.order||'',rep); }catch(e){ console.warn('reply',e); }
}

// ── Расчёт по строке ──
function planContext(){
  const by=calcStockDetailed(), stockQ={};
  Object.keys(by).forEach(m=>by[m].forEach(s=>{ stockQ[`${m}||${s.size}`]=s.qty; }));
  const res=calcReserves(), recv={};
  db.income.forEach(r=>{ if(r.order){ const k=`${r.order}||${r.mat}||${r.size}`; recv[k]=(recv[k]||0)+r.qty; } });
  // Полосы без подходящего обрезка одного материала и листа делят листы между собой (по площади, до 75% листа);
  // «владелец» листа — первая полоса в каждой группе. Так «ПВХ 3 мм» со всех заказов складывается в минимум листов.
  const closed=new Set(ordersList().filter(o=>o.status==='closed').map(o=>o.key));
  const grp={}, sheetOwner=new Set();
  planAll().sort((a,b)=>a.id-b.id).forEach(l=>{
    if(closed.has(l.order)||!(l.stripW>0&&l.stripL>0)||l.stripBook||isStripDone(l)) return;
    if(findStripScraps(l.mat,l.stripW,l.stripL,l.id).length) return;
    const k=l.mat+'||'+l.size; (grp[k]=grp[k]||[]).push(l);
  });
  Object.keys(grp).forEach(k=>{
    const ls=grp[k], sh=parseSizeStr(ls[0].size), cap=(sh?sh.w*sh.l:1220*2440)*0.75;
    let run=cap+1;
    ls.forEach(l=>{ const a=l.stripW*l.stripL; if(run+a>cap){ sheetOwner.add(l.id); run=0; } run+=a; });
  });
  return {stockQ,res,recv,sheetOwner};
}
// Строки Плана (кроме автосозданных из брака, если запись брака удалена или снята)
function planAll(){ return (db.plan||[]).filter(x=>!x.fromBrak||db.expense.some(e=>e.id===x.fromBrak&&e.brak)); }
// Полоса уже вырезана (есть расход по этому заказу и материалу с размером изделия = полосе). Брак не в счёт — деталь надо резать заново.
function isStripDone(l){
  if(!(l.stripW>0&&l.stripL>0)) return false;
  const d={w:l.stripW,l:l.stripL}, pk=[...new Set(planAll().map(x=>x.order))];
  return db.expense.some(e=>!e.brak&&e.det&&e.mat===l.mat&&e.order&&sameDims(parseSizeStr(e.det),d)&&(e.order===l.order||planOrderFor(e.order,pk)===l.order));
}
// Действующие брони обрезков: открытые заказы, полоса ещё не вырезана
function activeStripBooks(){
  const closed=new Set(ordersList().filter(o=>o.status==='closed').map(o=>o.key));
  return planAll().filter(x=>x.stripBook&&!closed.has(x.order)&&!isStripDone(x));
}
// Для раздела «Склад → Обрезки»: ключ «материал||ШxД||место» → [заказы, где обрезок в брони]
function scrapBookingsMap(){
  const m={};
  activeStripBooks().forEach(x=>{ const b=x.stripBook, k=`${x.mat}||${b.w}x${b.l}||${b.place||''}`; (m[k]=m[k]||[]).push(x.order); });
  return m;
}
// Подходящие обрезки под полосу (самый подходящий — первым).
// Обрезки, уже забронированные под полосы ДРУГИХ строк плана (skipId — текущая строка), не предлагаются
function findStripScraps(mat,w,l,skipId){
  const out=[], used={};
  activeStripBooks().forEach(x=>{
    if(x.id===skipId||x.mat!==mat) return;
    const k=x.stripBook.w+'x'+x.stripBook.l+'|'+(x.stripBook.place||'');
    used[k]=(used[k]||0)+1;
  });
  db.remainders.forEach(rec=>(rec.pieces||[]).forEach(p=>{
    if(p.mat!==mat||p.type==='scrap_sub'||!(p.qty>0)) return;
    if(!((p.w>=w&&p.l>=l)||(p.w>=l&&p.l>=w))) return;
    const place=p.place||rec.place||'', k=p.w+'x'+p.l+'|'+place;
    const take=Math.min(used[k]||0,p.qty); used[k]=(used[k]||0)-take;
    const left=p.qty-take;
    if(left>0) out.push({w:p.w,l:p.l,qty:left,place});
  }));
  return out.sort((a,b)=>a.w*a.l-b.w*b.l);
}
// Свободные листы того же материала БОЛЬШЕГО размера, из которых можно вырезать нужный (нужен 1220×2440, на складе есть 2050×3050).
// taken — сколько листов этого размера уже занято другими группами закупки
function planBiggerSheets(ctx,mat,size,taken){
  const sh=parseSizeStr(size); if(!sh) return [];
  const out=[];
  Object.keys(ctx.stockQ).forEach(k=>{
    const i=k.indexOf('||'); if(k.slice(0,i)!==mat) return;
    const sz=k.slice(i+2); if(sz===size) return;
    const b=parseSizeStr(sz); if(!b||b.w*b.l<=sh.w*sh.l||!fitBlock(sh.w,sh.l,b)) return;
    const free=Math.max(0,ctx.stockQ[k]-(ctx.res[k]||[]).reduce((t,x)=>t+x.left,0)-((taken&&taken[k])||0));
    if(free>0) out.push({size:sz,free,area:b.w*b.l});
  });
  return out.sort((a,b)=>a.area-b.area);
}
const planBiggerTxt=a=>a.map(x=>`${x.size} — ${x.free} шт`).join(', ');
function planLineInfo(line,ctx){
  const k=`${line.mat}||${line.size}`, rk=`${line.order}||${k}`;
  const booked=line.booked||0;
  const hasStrip=line.stripW>0&&line.stripL>0;
  const stripDone=hasStrip&&isStripDone(line);
  const scraps=hasStrip&&!stripDone?findStripScraps(line.mat,line.stripW,line.stripL,line.id):[];
  const stripBooked=hasStrip&&!stripDone&&!!line.stripBook;
  const canBookStrip=scraps.length>0&&!stripBooked;
  // Строка только из полосы (0 шт + 495×1138): если подходящего обрезка нет — на неё нужен целый лист.
  // Он попадает в «к закупке», а при «Получено» оформляется в приход. Если лист уже пришёл или забронирован из наличия — потребность сохраняется.
  const recvAvail=ctx.recv[rk]||0;
  const owner=ctx.sheetOwner?ctx.sheetOwner.has(line.id):scraps.length===0;
  const needSheet=hasStrip&&!stripDone&&!stripBooked&&((scraps.length===0&&owner)||(line.qty===0&&(recvAvail>0||booked>0)));
  const sharesSheet=hasStrip&&!stripDone&&!stripBooked&&scraps.length===0&&!owner&&!needSheet;
  const qtyEff=line.qty+(needSheet?1:0);
  const take=Math.min(Math.max(0,qtyEff-booked),recvAvail);
  ctx.recv[rk]=recvAvail-take;
  const received=take, toBuy=Math.max(0,qtyEff-booked-received);
  const stock=ctx.stockQ[k]||0, reserved=(ctx.res[k]||[]).reduce((s,x)=>s+x.left,0);
  const free=Math.max(0,stock-reserved);
  const covered=qtyEff>0&&toBuy===0;
  let status=covered||(line.status==='received'&&toBuy===0)?'received':(line.status==='ordered'?'ordered':'buy');
  if(line.qty===0&&hasStrip&&(stripDone||stripBooked)) status='received';     // строка только из полосы: обрезок в брони или полоса вырезана
  // «Готово» — всё по строке закрыто и мешать не должно: листы получены/забронированы, полоса вырезана или обрезок забронирован
  const done=status==='received'&&(!hasStrip||stripDone||stripBooked);
  return {booked,received,toBuy,free,canBook:Math.min(free,toBuy),hasStrip,stripDone,scraps,stripBooked,canBookStrip,covered,status,done,needSheet,sharesSheet};
}

// ── Получено → добавить в приход ──
let planRecvId=null, planRecvGroup=null;
function openPlanReceive(id){
  const l=planLine(id); if(!l) return;
  const f=planLineInfo(l,planContext());
  if(f.toBuy<=0){ setPlanStatus(id,'received'); return; }          // оприходовать нечего (например, только полоса) — просто отметка
  planRecvId=id;
  document.getElementById('plan-recv-info').textContent=`${l.mat} — ${l.size} мм · заказ ${l.order}`;
  document.getElementById('plan-recv-qty').value=f.toBuy;
  const sel=document.getElementById('plan-recv-place');
  sel.innerHTML=PLACES.map(p=>`<option value="${escHtml(p)}">${escHtml(p)}</option>`).join('')+'<option value="">— не указано —</option>';
  document.getElementById('plan-recv-modal').classList.add('show');
}
function closePlanRecv(){ document.getElementById('plan-recv-modal').classList.remove('show'); planRecvId=null; planRecvGroup=null; }
function confirmPlanReceive(){
  if(planRecvGroup) return confirmGroupReceive();
  const l=planLine(planRecvId); if(!l) return;
  const qty=parseInt(document.getElementById('plan-recv-qty').value,10);
  if(!qty||qty<1){ toast('Укажите количество листов','err'); return; }
  const place=document.getElementById('plan-recv-place').value;
  if(!MATS.includes(l.mat)){ MATS.push(l.mat); releaseRename('mats',l.mat); }
  if(!SIZES.includes(l.size)) SIZES.push(l.size);
  db.income.push({id:Date.now(),dt:now(),mat:l.mat,size:l.size,w:l.w,l:l.l,qty,place,order:l.order,note:'Из плана закупок'});
  ensureOrder(l.order);
  closePlanRecv(); save(); fillAllSelects(); renderAll();
  toast(`📥 Добавлено в приход: ${l.mat} ${l.size} — ${qty} шт`,'ok');
}

// ── Действия ──
const planLine=id=>db.plan.find(x=>x.id===id);
function bookPlan(id){
  const l=planLine(id); if(!l) return;
  const info=planLineInfo(l,planContext());
  if(info.canBook<=0){ toast('Свободных листов этого материала и размера нет','err'); return; }
  l.booked=(l.booked||0)+info.canBook;
  save(); renderAll(); toast(`🔒 В брони: ${info.canBook} шт`,'ok');
}
function unbookPlan(id){ const l=planLine(id); if(!l) return; l.booked=0; save(); renderAll(); toast('Бронь снята','ok'); }
// Бронь именно того обрезка, который показан в строке «подходит обрезок …»
function bookStrip(id){
  const l=planLine(id); if(!l) return;
  const s=findStripScraps(l.mat,l.stripW,l.stripL,l.id)[0];
  if(!s){ toast('Подходящего обрезка уже нет','err'); renderAll(); return; }
  l.stripBook={w:s.w,l:s.l,place:s.place};
  save(); renderAll(); toast(`🔒 Обрезок ${s.w}×${s.l} в брони`,'ok');
}
function unbookStrip(id){ const l=planLine(id); if(!l) return; l.stripBook=null; save(); renderAll(); toast('Бронь обрезка снята','ok'); }
function setPlanStatus(id,st){ const l=planLine(id); if(!l) return; l.status=st; save(); renderAll(); }
function cutStrip(id){
  const l=planLine(id); if(!l||!l.stripW) return;
  fillExpenseForm({mat:l.mat,det:`${l.stripW}х${l.stripL}`,sheet:'',qty:1,note:'',order:l.order});   // дальше — обычный «Выбрать обрезок»
}
function deletePlanLine(id){
  const l=planLine(id); if(!l) return;
  confirm2(`Удалить строку плана: ${l.mat} — ${l.size}?`,()=>{ db.plan=softDelete(db.plan,id); save(); renderAll(); toast('Строка удалена'); });
}
function deletePlanOrder(i){
  const key=window.__planKeys[i];
  confirm2(`Удалить весь план по заказу ${key}?`,()=>{
    db.plan.filter(x=>x.order===key).forEach(x=>deletedIds.add(x.id));
    db.plan=db.plan.filter(x=>x.order!==key); save(); renderAll(); toast('План заказа удалён');
  });
}
function planF(){ const d={open:1,closed:0,date:0,pct:0}; const f=planUI.f; return (f&&typeof f==='object')?Object.assign(d,f):d; }
function paintPlanFilters(){
  const f=planF();
  ['open','closed','date','pct'].forEach(k=>{ const el=document.getElementById('pfl-'+k); if(el){ el.classList.toggle('on',!!f[k]); el.setAttribute('aria-pressed',f[k]?'true':'false'); } });
}
function setPlanFilter(k){ const f=planF(); f[k]=f[k]?0:1; planUI.f=f; savePlanUI(); renderPlan(); }
// ── Срочность заказа: 1..5 ──
function planPriority(o){
  const p=planUI['p:'+o];
  return p>=1&&p<=5?p:3;
}

function setPlanPriority(o,p,ev){
  if(ev) ev.stopPropagation();
  planUI['p:'+o]=p;
  savePlanUI();
  renderPlan();
}

// ── Сворачивание ──
function togglePlanOrder(i){
  const key=window.__planKeys[i]; if(key===undefined) return;
  planUI['o:'+key]=!(window.__planCollapsed||{})[key]; savePlanUI(); renderPlan();
}
function togglePlanRow(id){ planUI['r:'+id]=!planUI['r:'+id]; savePlanUI(); renderPlan(); }
function togglePlanDone(i){
  const key=window.__planKeys[i]; if(key===undefined) return;
  planUI['d:'+key]=!planUI['d:'+key]; savePlanUI(); renderPlan();
}

// ── Отрисовка ──
const fmtFrac=v=>String(Math.round(v*100)/100).replace('.',',');
const STATUS_TXT={buy:'Закупить',ordered:'Заказано',received:'Получено'};
function planRowHtml(l,f){
  const rc=!!planUI['r:'+l.id];
  const stripTxt=f.hasStrip?` + <span class="pl-strip">${stripBuyDims(l)}</span>`:'';
  let avail=`На складе свободно: <b>${f.free} шт</b>`;
  if(f.booked) avail+=` · в брони из наличия <b>${f.booked}</b>`;
  if(f.received) avail+=` · получено под заказ <b>${f.received}</b>`;
  if(f.needSheet) avail+=` · на полосу нужен целый лист`;
  if(f.sharesSheet) avail+=` · полоса — из общего листа с другими полосами`;
  avail+=` · <b>к закупке: ${f.toBuy} шт</b>`;
  let strip='';
  if(f.hasStrip){
    if(f.stripDone) strip=`<div class="pl-line ok">✅ Полоса ${l.stripW}×${l.stripL} вырезана</div>`;
    else if(f.stripBooked){ const b=l.stripBook; strip=`<div class="pl-line ok">🔒 Полоса ${l.stripW}×${l.stripL}: в брони обрезок <b>${b.w}×${b.l}</b>${b.place?` (${escHtml(b.place)})`:''}</div>`; }
    else if(f.scraps.length){ const s=f.scraps[0]; strip=`<div class="pl-line ok">✂️ Полоса ${l.stripW}×${l.stripL}: подходит обрезок <b>${s.w}×${s.l}</b>${s.place?` (${escHtml(s.place)})`:''}${f.scraps.length>1?` и ещё ${f.scraps.length-1}`:''}</div>`; }
    else strip=`<div class="pl-line bad">⚠️ Полоса ${l.stripW}×${l.stripL}: подходящего обрезка нет — потребуется отдельный лист</div>`;
  }
  const btns=[];
  if(f.canBook>0) btns.push(`<button class="btn bprim" onclick="bookPlan(${l.id})">🔒 В бронь (${f.canBook})</button>`);
  if(f.booked) btns.push(`<button class="btn bghost" onclick="unbookPlan(${l.id})">Снять бронь</button>`);
  if(f.status!=='received'){
    btns.push(l.status==='ordered'?`<button class="btn bghost" onclick="setPlanStatus(${l.id},'buy')">↩️ В закупку</button>`:`<button class="btn bghost" onclick="setPlanStatus(${l.id},'ordered')">📦 Заказано</button>`);
    btns.push(`<button class="btn bghost" onclick="openPlanReceive(${l.id})">✅ Получено</button>`);
  }
  if(f.hasStrip&&!f.stripDone){
    if(f.stripBooked){
      btns.push(`<button class="btn bghost" onclick="unbookStrip(${l.id})">Снять бронь куска</button>`);
      btns.push(`<button class="btn bghost" onclick="cutStrip(${l.id})">✂️ Дорезать</button>`);
    } else if(f.canBookStrip) btns.push(`<button class="btn bprim" onclick="bookStrip(${l.id})">🔒 В бронь</button>`);
    else btns.push(`<button class="btn bghost" onclick="cutStrip(${l.id})">✂️ Дорезать</button>`);
  }
  btns.push(`<button class="btn bdng pl-del" onclick="deletePlanLine(${l.id})" title="Удалить строку">🗑</button>`);
  return `<div class="pl-row${rc?' collapsed':''}${f.done?' done':''}">
    <div class="pl-head" onclick="togglePlanRow(${l.id})"><span class="pl-arrow">${rc?'▸':'▾'}</span><div class="pl-name">${matChip(l.mat)}</div><span class="pl-st ${f.status}">${STATUS_TXT[f.status]}</span></div>
    <div class="pl-need"><b>${l.size}</b> мм — <b>${l.qty} шт</b>${stripTxt}</div>
    ${l.blocks?`<div class="pl-line">Раскладка: ${l.blocks.join(' + ')}${l.frac?` → <b>≈ ${fmtFrac(l.frac)} листа</b>`:''}</div>`:''}
    ${l.noFit?'<div class="pl-line bad">⚠️ Размер раскладки не помещается ни на один стандартный лист — проверьте</div>':''}
    <div class="pl-line">${avail}</div>${strip}
    <div class="pl-btns">${btns.join('')}</div>
  </div>`;
}
// ══════════════════════ ПО ЗАКАЗАМ: только площади (нужно / потрачено), без закупки ══════════════════════
// Нужно, м² = сумма по строкам плана заказа (листы × площадь листа + площадь полос). Потрачено, м² = по расходу заказа:
// целый лист — площадь листа, расход «из обрезка» — площадь изделия. Строки возврата брака в «нужно» не входят —
// повторная вырезка как раз и даёт перерасход.
// Какому заказу плана принадлежит ключ из расхода: точный ключ; короткий «номер_заказчик» (префикс полного ключа); иначе по номеру, если он один
function planOrderFor(key,planKeys){
  if(!key) return null;
  if(planKeys.includes(key)) return key;
  const pre=planKeys.filter(k=>k.startsWith(key+'_'));
  if(pre.length===1) return pre[0];
  const no=splitOrder(key).no.toLowerCase();
  const same=planKeys.filter(k=>splitOrder(k).no.toLowerCase()===no);
  return same.length===1?same[0]:null;
}
function calcOrderBalance(){
  const res=new Map();
  const get=(o,m)=>{ if(!res.has(o)) res.set(o,new Map()); const mm=res.get(o); if(!mm.has(m)) mm.set(m,{mat:m,need:0,spent:0}); return mm.get(m); };
  // Нужно, м² — площадь изделий из заявки (размер изделия × кол-во). Если размера изделия в заявке нет (старые заявки) —
  // площадь листов и полос из плана.
  planAll().forEach(l=>{
    if(l.fromBrak) return;
    const e=get(l.order,l.mat), det=l.det?parseSizeStr(l.det):null;
    if(det) e.need+=det.w*det.l*(l.qty||1)/1e6;
    else e.need+=((l.qty||0)*l.w*l.l)/1e6;
    if(l.stripW>0&&l.stripL>0) e.need+=l.stripW*l.stripL/1e6;
  });
  // Вырезано, м² — площадь вырезанных изделий (размер изделия из расхода × кол-во), без брака.
  // Если у расхода листом нет размера изделия — площадь листа (чтобы не терять учёт).
  db.expense.forEach(r=>{
    if(!r.order||r.rev||r.brak) return;
    const ok=planOrderFor(r.order,[...res.keys()]); if(!ok) return;                   // только заказы, которые есть в плане
    const q=r.qty||0, full=(r.etype==='full'||!r.etype), d=parseSizeStr(r.det||'');
    let a=0;
    if(r.m2>0) a=r.m2;                                                              // объединённый рез: доля площади, посчитанная приложением
    else if(d) a=d.w*d.l*q/1e6;
    else if(full){ const s=(r.w>0&&r.l>0)?{w:r.w,l:r.l}:parseSizeStr(r.size||''); a=s?s.w*s.l*q/1e6:0; }
    get(ok,r.mat).spent+=a;
  });
  return res;
}
function poDiffHtml(need,spent,closed){
  const d=Math.round((need-spent)*100)/100;
  if(Math.abs(d)<0.005) return `<span class="po-d ok">впритык</span>`;
  if(d>0) return closed?`<span class="po-d ok">экономия ${f2(d)}</span>`:`<span class="po-d">осталось ${f2(d)}</span>`;
  return `<span class="po-d bad">перерасход ${f2(-d)}</span>`;
}
function planCloseOrder(i){
  const key=(window.__planKeys||[])[i]; if(key===undefined) return;
  confirm2(`Закрыть заказ ${key}? Итог (экономия или перерасход) попадёт в «Итоги».`,()=>{ setOrderStatus(key,'closed'); (db.orders||[]).filter(o=>o.key===key).forEach(o=>{ o.auto=false; o.autoOff=false; }); save(); renderPlan(); toast('🔒 Заказ закрыт','ok'); });
  document.getElementById('ov-yes').textContent='Да, закрыть';
}
function planReopenOrder(i){ const key=(window.__planKeys||[])[i]; if(key===undefined) return; setOrderStatus(key,'open'); (db.orders||[]).filter(o=>o.key===key).forEach(o=>{ o.auto=false; o.autoOff=true; }); save(); renderPlan(); toast('Заказ открыт снова (автозакрытие для него выключено)','ok'); }

const PL_ICON_COPY='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>';
const PL_ICON_LINK='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
// «27.10.26 14:32» → время в мс (0, если не разобрать)
function planParseDt(s){ const m=String(s||'').match(/^(\d{2})\.(\d{2})\.(\d{2})\s+(\d{2}):(\d{2})/); return m?new Date(2000+(+m[3]),(+m[2])-1,+m[1],+m[4],+m[5]).getTime():0; }
// ── Переход из Прихода/Расхода к заказу, материал подсвечивается ──
const PL_ICON_GO='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>';
function orderGoBtn(kind,r){
  return r&&r.order?`<button class="dbtn gbtn" title="К заказу ${escHtml(r.order)}" onclick="event.stopPropagation();goToOrderMat('${kind}',${r.id})">${PL_ICON_GO}</button>`:'';
}
function flashEl(el){
  if(!el) return;
  el.classList.remove('flash-hl'); void el.offsetWidth; el.classList.add('flash-hl');
  el.scrollIntoView({behavior:'smooth',block:'center'});
  setTimeout(()=>el.classList.remove('flash-hl'),3800);
}
// Показать заказ в приложении: «План → По заказам» (раскрыть карточку, подсветить; mat — подсветить строку материала).
// Если заказа нет в Плане (приход/расход без заявки) — раздел «Заказы». Возвращает false, если заказ не найден.
function focusOrder(orderKey,mat){
  orderKey=String(orderKey||'').trim(); if(!orderKey) return false;
  const mt=mat?normName(mat):'';
  const o=planOrderFor(orderKey,[...calcOrderBalance().keys()]);
  if(o){                                                     // заказ есть в Плане → «По заказам»
    const isClosed=ordersList().some(x=>x.key===o&&x.status==='closed');
    const f=planF(), showAll=!!f.open===!!f.closed, need=isClosed?'closed':'open';
    if(!showAll&&!f[need]){ f[need]=1; planUI.f=f; }          // фильтр скрывал бы заказ — включаем нужный
    planUI['o:'+o]=false; savePlanUI(); planMat=''; planView='orders';
    const si=document.getElementById('plan-s'); if(si) si.value='';
    go('plan',document.getElementById('nbtn-plan')); planTabs('orders');
    setTimeout(()=>{
      const card=[...document.querySelectorAll('#plan-list .pl-ocard')].find(c=>c.dataset.o===o); if(!card) return;
      const row=mt?[...card.querySelectorAll('.po-row[data-m]')].find(x=>normName(x.dataset.m)===mt):null;
      flashEl(row||card.querySelector('.pl-ohead'));
    },300);
    return true;
  }
  const ex=ordersList().find(x=>x.key===orderKey)||(typeof findOrderForCommand==='function'?findOrderForCommand(orderKey):null);
  if(!ex) return false;                                      // нигде нет
  ordersOpen.add(ex.key);
  const si=document.getElementById('ord-s'); if(si) si.value='';
  if(ordersFilter!=='all'&&ex.status!==ordersFilter) setOrdersFilter('all');
  go('orders');
  setTimeout(()=>{
    const card=[...document.querySelectorAll('#orders-list .ocard')].find(c=>c.dataset.o===ex.key); if(!card) return;
    const pos=mt?[...card.querySelectorAll('.opos[data-m]')].find(x=>normName(x.dataset.m)===mt):null;
    flashEl(pos||card.querySelector('.ohead'));
  },300);
  return true;
}
// Из Прихода/Расхода: к заказу записи, материал подсвечивается
function goToOrderMat(kind,id){
  const r=(db[kind]||[]).find(x=>x.id===id); if(!r||!r.order) return;
  if(!focusOrder(r.order,r.mat)) toast('Заказ не найден: '+r.order,'err');
}
function goToExpenseFromPlan(order, mat){
  order=String(order||'').trim();
  if(!order) return;

  const r=(db.expense||[]).find(x=>{
    if(!x || x.order!==order || x.rev || x.brak) return false;
    if(mat && normName(x.mat)!==normName(mat)) return false;

    const q=x.qty||0;
    const d=parseSizeStr(x.det||'');
    const full=(x.etype==='full'||!x.etype);

    return (
      (x.m2>0) ||
      (d && d.w>0 && d.l>0 && q>0) ||
      (full && ((x.w>0&&x.l>0) || parseSizeStr(x.size||'')))
    );
  });

  if(!r){
    toast(`Расход по «${order}»${mat?' / '+mat:''} не найден`,'err');
    return;
  }

  // Переходим в Расход
  go('expense');

  // Сбрасываем фильтр/поиск, чтобы строка точно была видна
  const si=document.getElementById('out-s');
  if(si) si.value='';

  // Даём Расходу отрисоваться
  setTimeout(()=>{
    const row=[...document.querySelectorAll('#out-tbody tr[data-rid]')]
      .find(x=>String(x.dataset.rid)===String(r.id));

    if(row){
      flashEl(row);
    }
  },300);
}
function copyOrderName(i,ev){
  if(ev) ev.stopPropagation();
  const key=(window.__planKeys||[])[i]; if(key===undefined) return;
  const ok=()=>toast('📋 Скопировано: '+key,'ok'), bad=()=>toast('Не удалось скопировать','err');
  const fallback=()=>{ try{ const t=document.createElement('textarea'); t.value=key; t.style.cssText='position:fixed;top:0;left:0;opacity:0'; document.body.appendChild(t); t.focus(); t.select(); t.setSelectionRange(0,key.length); const r=document.execCommand('copy'); t.remove(); r?ok():bad(); }catch(e){ bad(); } };
  if(navigator.clipboard&&window.isSecureContext) navigator.clipboard.writeText(key).then(ok,fallback); else fallback();
}

function renderPlanOrders(){
  const box=document.getElementById('plan-list'); if(!box) return;
  const q=(document.getElementById('plan-s')?.value||'').trim().toLowerCase();
  const bal=calcOrderBalance(), stages=calcOrderStages(), pf=planF();
  if(typeof mergePrune==='function') mergePrune(bal);
  const closed=new Set(ordersList().filter(o=>o.status==='closed').map(o=>o.key));
  // дата и время заказа — когда добавлена первая строка его плана
  const born=new Map();
  planAll().forEach(l=>{ const t=planParseDt(l.created), c=born.get(l.order); if(!c||(t&&(!c.t||t<c.t))) born.set(l.order,{t,s:l.created||''}); });
  const showAll=!!pf.open===!!pf.closed;                // оба или ни одного — без фильтра по статусу
  const items=[...bal.keys()]
    .filter(o=>showAll||(pf.closed?closed.has(o):!closed.has(o)))
    .filter(o=>!q||o.toLowerCase().includes(q)||[...bal.get(o).keys()].some(m=>m.toLowerCase().includes(q)))
    .filter(o=>!planMat||bal.get(o).has(planMat))
    .map(o=>{
      const isClosed=closed.has(o);
      const mats=[...bal.get(o).values()].filter(e=>!planMat||e.mat===planMat).filter(e=>!matDoneHidden(o,e.mat))
        .sort((a,b)=>(+matDoneEff(o,a))-(+matDoneEff(o,b))||a.mat.localeCompare(b.mat,'ru'));   // готовые материалы — вниз, невыполненные сверху
      const tNeed=mats.reduce((s,e)=>s+e.need,0), tSpent=mats.reduce((s,e)=>s+e.spent,0);
      let pct=tNeed>0?Math.round(tSpent/tNeed*100):0;
      if(isClosed&&pct<100) pct=100;                    // выполненный заказ — 100%
      const b=born.get(o)||{t:0,s:''};
      return {o,isClosed,mats,tNeed,tSpent,pct,ts:b.t,dt:b.s,day:b.t?new Date(b.t).setHours(0,0,0,0):0};
    });
    // Сортировка по срочности:
  // 5 — сверху, 4, 3, 2, 1 — снизу.
  // Приоритет 1 дополнительно становится прозрачным.
  items.sort((a,b)=>{
    if(a.isClosed!==b.isClosed) return a.isClosed?1:-1;

    const pa=planPriority(a.o), pb=planPriority(b.o);
    if(pa!==pb) return pb-pa;

    if(pf.date&&pf.pct){
      const d=b.day-a.day;
      if(d) return d;
      const p=b.pct-a.pct;
      if(p) return p;
      if(b.ts!==a.ts) return b.ts-a.ts;
    }
    else if(pf.date){
      if(b.ts!==a.ts) return b.ts-a.ts;
    }
    else if(pf.pct){
      const p=b.pct-a.pct;
      if(p) return p;
    }

    return b.o.localeCompare(a.o,'ru',{numeric:true});
  });
  window.__planKeys=items.map(it=>it.o); window.__planCollapsed={};
  if(!items.length){ box.innerHTML='<div class="empty"><div class="ei">📋</div>Заказов нет.<br>Заявки приходят из CorelDRAW или кнопкой «＋».<br><span style="font-size:11px">Проверьте фильтры сверху.</span></div>'; return; }
  box.innerHTML=(typeof mergeBarHtml==='function'?mergeBarHtml():'')+items.map((it,oi)=>{
    const o=it.o, isClosed=it.isClosed, sp=splitOrder(o), mats=it.mats;
        const priority=planPriority(o);

    const priorityHtml=`
      <div class="pl-priority" onclick="event.stopPropagation()" title="Срочность заказа">
        ${[1,2,3,4,5].map(p=>`
          <button
            class="pl-prio p${p}${priority===p?' active':''}"
            onclick="setPlanPriority('${escHtml(o)}',${p},event)"
            title="Срочность ${p}">
          </button>
        `).join('')}
      </div>`;
    const oc=planUI['o:'+o]!==undefined?!!planUI['o:'+o]:isClosed;
    window.__planCollapsed[o]=oc;
    const chk=(m,on)=>{
      return `<span class="po-chk${on?' on':''}" data-o="${escHtml(o)}" data-m="${escHtml(m)}" onclick="toggleMatDone(this)" title="${on?'Вырезан и готов (нажмите, чтобы снять)':'Отметить: материал вырезан и готов'}"><svg viewBox="0 0 24 24" width="22" height="22"><circle cx="12" cy="12" r="10.5" class="c"/><path d="M7 12.5l3.4 3.4L17 9" class="t"/></svg></span>`; };
    const rows=`<div class="po-row po-head"><span></span><span></span><span></span><span>нужно</span><span>вырезано</span><span>итог, м²</span><span></span></div>`+
      mats.map(e=>{ const on=matDoneEff(o,e); return `<div class="po-row${on?' po-done':''}" data-m="${escHtml(e.mat)}"><span class="po-mg${typeof mergeHas==='function'&&mergeHas(o,e.mat)?' on':''}" data-o="${escHtml(o)}" data-m="${escHtml(e.mat)}" onclick="toggleMergeSel(this)" title="Объединённый рез: отметить материал (красный = выбран)">${PL_ICON_LINK}</span>${chk(e.mat,on)}<div class="po-mat" data-o="${escHtml(o)}" data-m="${escHtml(e.mat)}" onclick="openMatNote(this)" title="Пометка: нет материала, ждём поставку…">${matChip(e.mat)}${(typeof matNoteGet==='function'&&matNoteGet(o,e.mat))?`<span class="po-note" title="${escHtml(matNoteGet(o,e.mat))}">⚠️ ${escHtml(matNoteGet(o,e.mat))}</span>`:''}</div><span class="po-c"><b>${f2(e.need)}</b></span><span class="po-c"><b>${f2(e.spent)}</b></span>${poDiffHtml(e.need,e.spent,isClosed)}
<span style="display:flex;align-items:center;gap:4px">
  ${e.spent>0
    ? `<button
         class="dbtn gbtn"
         title="К расходу"
         onclick="event.stopPropagation();goToExpenseFromPlan('${escHtml(o)}','${escHtml(e.mat)}')"
       >${PL_ICON_GO}</button>`
    : ''
  }
  <span
    class="po-del"
    data-o="${escHtml(o)}"
    data-m="${escHtml(e.mat)}"
    onclick="deleteOrderMat(this)"
    title="Удалить позицию из заказа"
  >✕</span>
</span>
    return `<div class="ocard pl-ocard ${isClosed?'is-closed ':''}${priority===1?'pl-priority-low':''}" data-o="${escHtml(o)}">
      <div class="ohead pl-ohead" style="cursor:pointer" onclick="togglePlanOrder(${oi})">
<div class="otitle">
  <div class="pl-title-line">
    <span class="pl-arrow">${oc?'▸':'▾'}</span>
    <span class="pl-copy" role="button" aria-label="Копировать название" title="Копировать название" onclick="copyOrderName(${oi},event)">${PL_ICON_COPY}</span>
    ${typeof orderFileBtn==='function'?orderFileBtn(o):''}
    <b>${escHtml(sp.no)}</b>
    ${sp.customer?` <span class="ocust">${escHtml(sp.customer)}</span>`:''}
  </div>
  <div class="pl-osum-l">
    нужно <b>${f2(it.tNeed)}</b> м² · потрачено <b>${f2(it.tSpent)}</b> м² ${poDiffHtml(it.tNeed,it.tSpent,isClosed)}
  </div>
</div>

<div class="pl-osum-r">
  <div class="pl-priority">
    ${[1,2,3,4,5].map(p=>`
      <button
        class="pl-prio p${p}${priority===p?' active':''}"
        onclick="setPlanPriority('${escHtml(o)}',${p},event)"
        title="Срочность ${p}">
      </button>
    `).join('')}
  </div>

  <div class="pl-status-line">
    <span class="pl-pct">${it.pct}%</span>
    ${stageTag(stages.get(o))}
  </div>

  ${it.dt?`<span class="pl-dt">${escHtml(it.dt)}</span>`:''}
</div>
        </div>
      </div>
      <div class="obody"${oc?' style="display:none"':''}>${rows}
        <div class="oactions" style="margin-top:8px">${isClosed?`<button class="btn bghost bsm" onclick="planReopenOrder(${oi})">↩️ Открыть снова</button>`:`<button class="btn bprim bsm" onclick="planCloseOrder(${oi})">✅ Закрыть заказ</button>`}<button class="pl-clear" onclick="deletePlanOrder(${oi})">очистить план</button></div>
      </div>
    </div>`;
  }).join('');
  
}

// ══════════════════════ ЗАКУПКА: материалы со всех заказов вместе ══════════════════════
let planView='buy', planMat='';
function setPlanView(v){ planView=v; renderPlan(); }
function setPlanMat(m){ planMat=(planMat===m)?'':m; renderPlan(); }

// Группы «материал + лист»: сколько нужно со всех открытых заказов, сколько есть свободно, сколько купить
function planGroupsData(){
  const ctx=planContext(), lines=planAll().sort((a,b)=>a.id-b.id);
  const closed=new Set(ordersList().filter(o=>o.status==='closed').map(o=>o.key));
  const infos=new Map(); lines.forEach(l=>infos.set(l.id,planLineInfo(l,ctx)));
  const groups=new Map(), matNeed=new Map(), matLines=new Map();
  lines.forEach(l=>{
    if(closed.has(l.order)) return;
    const f=infos.get(l.id), k=l.mat+'||'+l.size;
    if(!f.done) matLines.set(l.mat,(matLines.get(l.mat)||0)+1);
    if(!groups.has(k)) groups.set(k,{key:k,mat:l.mat,size:l.size,need:0,free:f.free,stock:ctx.stockQ[k]||0,orders:new Map(),orderRows:new Map(),lines:[],ordered:0,strips:0});
    const g=groups.get(k); g.lines.push(l);
    if(f.toBuy>0){ g.need+=f.toBuy; g.orders.set(l.order,(g.orders.get(l.order)||0)+f.toBuy); if(l.status==='ordered') g.ordered+=f.toBuy; matNeed.set(l.mat,(matNeed.get(l.mat)||0)+f.toBuy); }
    if(f.needSheet||f.sharesSheet) g.strips++;
    // что именно нужно по заказу: размеры изделий (из заявки) и полосы
    const addRow=(label,n)=>{ if(!g.orderRows.has(l.order)) g.orderRows.set(l.order,new Map()); const rr=g.orderRows.get(l.order); rr.set(label,(rr.get(label)||0)+n); };
    if(f.toBuy>0&&l.qty>0) addRow(l.det||'',l.qty);
    if(f.needSheet||f.sharesSheet) addRow(l.stripW+'×'+l.stripL,1);
  });
  groups.forEach(g=>{ g.cover=Math.min(g.free,g.need); g.buy=g.need-g.cover; g.wait=Math.min(g.ordered,g.buy); g.toOrder=g.buy-g.wait; });
  const taken={}; groups.forEach(g=>{ taken[g.key]=g.cover; });
  groups.forEach(g=>{ g.alt=g.buy>0?planBiggerSheets(ctx,g.mat,g.size,taken):[]; });
  return {groups,infos,matNeed,matLines};
}
function planMatChips(){ const el=document.getElementById('plan-mats'); if(el) el.innerHTML=''; }   // фильтр по материалам убран: есть строка поиска
function planOrderShort(o){ const sp=splitOrder(o); return escHtml(sp.no)+(sp.customer?' '+escHtml(sp.customer.length>16?sp.customer.slice(0,15)+'…':sp.customer):''); }

function renderPlan(){
  const buy=planView==='buy';
  document.getElementById('pv-buy')?.classList.toggle('active',buy);
  document.getElementById('pv-ord')?.classList.toggle('active',!buy);
  const fw=document.getElementById('pfl-wrap'); if(fw) fw.style.display=buy?'none':'flex';
  paintPlanFilters();
  const si=document.getElementById('plan-s'); if(si) si.placeholder=buy?'Поиск: материал или заказ…':'Поиск: заказ или материал…';
  if(buy) renderPlanBuy(); else { renderPlanOrders(); const G=planGroupsData(); planMatChips(G.matLines); }
}
function renderPlanBuy(){
  const box=document.getElementById('plan-list'); if(!box) return;
  const q=(document.getElementById('plan-s')?.value||'').trim().toLowerCase();
  const G=planGroupsData();
  planMatChips(G.matNeed);
  let gs=[...G.groups.values()].filter(g=>g.need>0)
    .filter(g=>!planMat||g.mat===planMat)
    .filter(g=>!q||g.mat.toLowerCase().includes(q)||[...g.orders.keys()].some(o=>o.toLowerCase().includes(q)));
  gs.sort((a,b)=>(b.toOrder>0)-(a.toOrder>0)||a.mat.localeCompare(b.mat,'ru'));
  window.__planGroupKeys=gs.map(g=>g.key);
  if(!gs.length){ box.innerHTML='<div class="empty"><div class="ei">🎉</div>Закупать нечего: всё есть в наличии или уже заказано.<br>Заявки появляются из CorelDRAW или кнопкой «＋».</div>'; return; }
  const tot=gs.reduce((s,g)=>({o:s.o+g.toOrder,w:s.w+g.wait,c:s.c+g.cover}),{o:0,w:0,c:0});
  const ords=new Set(); gs.forEach(g=>g.orders.forEach((n,o)=>ords.add(o)));
  const sum=`<div class="pg-sum"><b>${tot.o}</b> л. к закупке${tot.w?` · ждём ${tot.w}`:''}${tot.c?` · из наличия ${tot.c}`:''} <span class="pg-sub">· ${gs.length} поз. · ${ords.size} заказ.</span></div>`;
  box.innerHTML=sum+gs.map((g,i)=>{
    const badge=g.toOrder>0?`<div class="pg-badge buy">Купить ${g.toOrder}</div>`:(g.wait>0?`<div class="pg-badge wait">Ждём ${g.wait}</div>`:`<div class="pg-badge ok">Есть в наличии</div>`);
    const tbl=[...g.orderRows.entries()].map(([o,rr])=>{
      const dets=[...rr.entries()].map(([lab,n])=>lab?(lab+(n>1?` ×${n}`:'')):`×${n}`).join(', ');
      return `<div class="pg-orow"><span class="pg-o">${planOrderShort(o)}</span><span class="pg-d">${escHtml(dets)}</span></div>`;
    }).join('');
    const btns=[];
    if(g.toOrder>0) btns.push(`<button class="btn bghost bsm" onclick="orderGroup(${i})">📦 Заказано (${g.toOrder})</button>`);
    if(g.buy>0) btns.push(`<button class="btn bghost bsm" onclick="receiveGroup(${i})">✅ Получено</button>`);
    if(g.cover>0) btns.push(`<button class="btn bprim bsm" onclick="bookGroup(${i})">🔒 В бронь (${g.cover})</button>`);
    return `<div class="pg">
      <div class="pg-top"><div class="pg-mat">${matChip(g.mat)}<span class="pg-sz">${escHtml(g.size)}</span></div>${badge}</div>
      <div class="pg-line">Нужно <b>${g.need}</b> · в наличии свободно <b>${g.free}</b>${g.cover?` → из наличия <b>${g.cover}</b>`:''}${g.strips?` · полос: ${g.strips}`:''}</div>
      ${g.alt&&g.alt.length?`<div class="pg-line pg-alt">💡 Но есть крупнее: <b>${escHtml(planBiggerTxt(g.alt))}</b> — можно вырезать из него</div>`:''}
      <div class="pg-tbl">${tbl}</div>
      <div class="pg-btns">${btns.join('')}</div>
    </div>`;
  }).join('');
}
function planGroupByIdx(i){ const key=(window.__planGroupKeys||[])[i]; if(!key) return null; const G=planGroupsData(); return {G,g:G.groups.get(key)}; }
// «Заказано»: строки, которые не закрываются наличием, помечаются заказанными
function orderGroup(i){
  const r=planGroupByIdx(i); if(!r||!r.g) return;
  let cover=r.g.cover;
  r.g.lines.forEach(l=>{ const t=r.G.infos.get(l.id).toBuy; if(t<=0) return; const use=Math.min(cover,t); cover-=use; if(t-use>0&&l.status!=='ordered') l.status='ordered'; });
  save(); renderAll(); renderPlan(); toast('📦 Отмечено как заказано','ok');
}
// «Получено»: приход в запас (без заказа), затем сам бронируется под строки, которым нужен материал
function receiveGroup(i){
  const r=planGroupByIdx(i); if(!r||!r.g) return;
  planRecvId=null; planRecvGroup={key:r.g.key,mat:r.g.mat,size:r.g.size};
  document.getElementById('plan-recv-info').textContent=`${r.g.mat} — ${r.g.size} мм · в запас, затем в бронь под заказы`;
  document.getElementById('plan-recv-qty').value=Math.max(1,r.g.buy);
  const sel=document.getElementById('plan-recv-place');
  sel.innerHTML=PLACES.map(p=>`<option value="${escHtml(p)}">${escHtml(p)}</option>`).join('')+'<option value="">— не указано —</option>';
  document.getElementById('plan-recv-modal').classList.add('show');
}
function confirmGroupReceive(){
  const gr=planRecvGroup; if(!gr) return;
  const qty=parseInt(document.getElementById('plan-recv-qty').value,10);
  if(!qty||qty<1){ toast('Укажите количество листов','err'); return; }
  const place=document.getElementById('plan-recv-place').value, sz=parseSizeStr(gr.size)||{w:0,l:0};
  if(!MATS.includes(gr.mat)){ MATS.push(gr.mat); releaseRename('mats',gr.mat); }
  if(!SIZES.includes(gr.size)) SIZES.push(gr.size);
  db.income.push({id:Date.now(),dt:now(),mat:gr.mat,size:gr.size,w:sz.w,l:sz.l,qty,place,order:'',note:'Из плана закупок'});
  closePlanRecv();
  // теперь материал свободен на складе — сразу бронируем под строки плана
  const G=planGroupsData(), g=G.groups.get(gr.key); if(g) planAutoBook(g,G.infos);
  save(); fillAllSelects(); renderAll(); renderPlan();
  toast(`📥 Получено ${qty} л. ${gr.mat} — в наличии и в брони под заказы`,'ok');
}
function planAutoBook(g,infos){
  let avail=g.free;
  g.lines.forEach(l=>{ const f=infos.get(l.id); if(avail<=0||f.toBuy<=0) return; const t=Math.min(avail,f.toBuy); l.booked=(l.booked||0)+t; avail-=t; });
}
function bookGroup(i){
  const r=planGroupByIdx(i); if(!r||!r.g) return;
  planAutoBook(r.g,r.G.infos); save(); renderAll(); renderPlan();
  toast(`🔒 В брони: ${r.g.cover} л.`,'ok');
}

// ══════════════════════ АВТОЗАКРЫТИЕ ЗАКАЗА ══════════════════════
// Заказ закрывается сам, когда ВСЕ материалы заказа «готовы»: стоит зелёная галочка (поставили вы или она появилась сама,
// потому что вырезано не меньше, чем нужно). Снятая галочка или новая строка (повторная вырезка после брака)
// снова открывают автозакрытый заказ. Закрытый вручную заказ автоматом не открывается,
// а открытый вручную — автоматом не закрывается (флаг autoOff).
function isOrderCut(key,planKeys,bal){
  const mats=(bal||calcOrderBalance()).get(key); if(!mats) return false;
  const list=[...mats.values()].filter(e=>!matDoneHidden(key,e.mat)); if(!list.length) return false;
  return list.every(e=>matDoneEff(key,e));
}
function autoCloseOrders(){
  if(!db.orders) db.orders=[];
  const keys=[...new Set(planAll().map(l=>l.order))], closedNow=[], balAll=calcOrderBalance();
  keys.forEach(key=>{
    const recs=db.orders.filter(o=>o.key===key);
    const cur=recs.length?recs.reduce((a,b)=>((b.ts||b.id||0)>=(a.ts||a.id||0)?b:a)):null;
    const status=cur?cur.status:'open', done=isOrderCut(key,keys,balAll), ts=Date.now();
    if(status!=='closed'&&done&&!(cur&&cur.autoOff)){
      if(recs.length) recs.forEach(o=>{ o.status='closed'; o.ts=ts; o.closedAt=now(); o.auto=true; });
      else db.orders.push({id:ts,key,status:'closed',ts,created:now(),closedAt:now(),auto:true});
      closedNow.push(key);
    } else if(status==='closed'&&cur&&cur.auto&&!done){
      recs.forEach(o=>{ o.status='open'; o.ts=ts; o.closedAt=''; });
    }
  });
  if(closedNow.length) setTimeout(()=>toast(`🔒 Заказ ${closedNow.map(k=>splitOrder(k).no).join(', ')} закрыт автоматически: всё вырезано`,'ok'),600);
}
// при каждом сохранении проверяем заказы (после загрузки всех скриптов)
window.addEventListener('load',()=>{
  const _save=window.save; if(typeof _save!=='function') return;
  window.save=function(){ try{ autoCloseOrders(); }catch(e){ console.warn('autoClose',e); } return _save.apply(this,arguments); };
});
