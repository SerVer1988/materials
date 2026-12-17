Статус не поменялся. Ничего не добавилось в заказ приложения. проверь правильность исправленного кода:
window.__B=window.__B||{};__B['inbox']='2026-10-13a';
// ▸ inbox.js — приём данных из макроса CorelDRAW через облако (без открытия вкладки браузера)
// Макрос кладёт данные в строку «<код доступа>::inbox» таблицы material_data; открытое приложение раз в пару секунд
// проверяет её и подставляет данные в форму расхода. Расход не записывается — его подтверждает пользователь.
const INBOX_ON_KEY='lm7_inbox_on';      // '1' / '0' — выбор пользователя в настройках
const INBOX_SEEN_KEY='lm7_inbox_seen';  // id последнего обработанного сообщения
const INBOX_MAX_AGE=15*60*1000;         // более старые сообщения не подставляем
const CMD_SEEN_KEY='lm7_cmd_seen';      // id последней обработанной команды (например, «закрыть заказ»)
const CMD_MAX_AGE=24*60*60*1000;        // команды ждут до суток, если приложение было закрыто

// По умолчанию включено на компьютере (мышь) и выключено на телефоне — чтобы телефон не реагировал на макрос
function inboxEnabled(){
  const v=localStorage.getItem(INBOX_ON_KEY);
  if(v==='1') return true;
  if(v==='0') return false;
  return !!(window.matchMedia && matchMedia('(pointer: fine)').matches);
}
function setInbox(on){
  localStorage.setItem(INBOX_ON_KEY,on?'1':'0');
  updateInboxBtns();
  if(on) inboxPoll();
}
function updateInboxBtns(){
  const on=inboxEnabled();
  const a=document.getElementById('inbox-btn-on'), b=document.getElementById('inbox-btn-off');
  if(a) a.classList.toggle('active',on);
  if(b) b.classList.toggle('active',!on);
}

// Команды из макроса (сейчас одна: closeOrder — закрыть заказ)
function handleInboxCommand(p){
  if(!p || !p.id || localStorage.getItem(CMD_SEEN_KEY)===p.id) return;
  localStorage.setItem(CMD_SEEN_KEY,p.id);
  const age=Date.now()-new Date(p.t).getTime();
  if(isNaN(age) || age>CMD_MAX_AGE) return;
  if(p.action==='mergeCut'){                         // объединённый рез: размер рамки объектов без подписей
    if(age>INBOX_MAX_AGE){ toast('Сообщение «объединённый рез» устарело — запустите макрос ещё раз','info'); return; }
    handleMergeCut(p); return;
  }
  if(p.action==='openOrder'){                         // макрос «ПоказатьЗаказВПриложении»: открыть и подсветить заказ
    if(age>INBOX_MAX_AGE) return;
    if(p.path&&typeof setOrderPath==='function') setOrderPath(p.order||'',p.path);     // заодно путь к файлу для кнопки 📂
    if(!focusOrder(p.order||'')) toast(`⚠️ Заказ «${p.order}» не найден в приложении`,'err');
    return;
  }
  if(p.action==='closeOrder'){
    const o=findOrderForCommand(p.order||'');
    if(!o){ toast(`⚠️ Заказ «${p.order}» не найден в приложении`,'err'); return; }
    if(o.status==='closed'){ toast(`Заказ ${o.key} уже закрыт`,'info'); return; }
    setOrderStatus(o.key,'closed');
    toast(`🔒 Заказ ${o.key} закрыт (из CorelDRAW)`,'ok');
  }
}

// Ответ макросу Corel (строка «<код>::reply»): макрос ждёт его и показывает, какие листы есть, а каких нет
async function sbPostReply(id,order,text){
  try{
    await fetch(`${SB_URL}/rest/v1/material_data`,{method:'POST',headers:{...SB_HDR,'Prefer':'resolution=merge-duplicates,return=minimal'},
      body:JSON.stringify({id:sbRowId()+'::reply',payload:{id,order,text,t:new Date().toISOString()},updated_at:new Date().toISOString()})});
  }catch(e){ /* нет связи — макрос просто не получит ответ */ }
}
let inboxBusy=false;

async function inboxPoll(){
  if(inboxBusy || !inboxEnabled() || !ACCESS_CODE) return;
  if(document.visibilityState!=='visible') return;

  inboxBusy=true;

  try{

    // ============================================================
    // 1. СНАЧАЛА ОБРАБАТЫВАЕМ ОЧЕРЕДЬ ЗАКАЗОВ
    //    Она не зависит от формы расхода и material_data
    // ============================================================

    try{

      console.log('QUEUE: проверка очереди');

      const qr=await fetch(
        `${SB_URL}/rest/v1/command_queue?status=eq.pending&action=eq.sendOrder&order=created_at.asc,id.asc&limit=1`,
        {
          headers:{
            ...SB_HDR,
            'Accept':'application/json'
          }
        }
      );

      console.log('QUEUE: ответ',qr.status,qr.statusText);

      if(qr.ok){

        const queue=await qr.json();

        console.log('QUEUE: найдено',queue.length);

        if(queue.length){

          const q=queue[0];

          console.log('QUEUE: берём заказ',q.id,q.order_key);

          // Забираем запись себе
          const claim=await fetch(
            `${SB_URL}/rest/v1/command_queue?id=eq.${q.id}&status=eq.pending`,
            {
              method:'PATCH',
              headers:{
                ...SB_HDR,
                'Content-Type':'application/json',
                'Prefer':'return=minimal'
              },
              body:JSON.stringify({
                status:'processing',
                attempts:(q.attempts||0)+1
              })
            }
          );

          if(!claim.ok){

            console.warn(
              'QUEUE: не удалось перевести запись в processing',
              claim.status,
              await claim.text()
            );

          }else{

            try{

              const payload=q.payload||{};

              const order=String(
                q.order_key ||
                payload.order ||
                ''
              ).trim();

              const planText=String(
                payload.text ||
                ''
              );

              if(!order){
                throw new Error('В очереди отсутствует order_key');
              }

              if(!planText){
                throw new Error('В очереди отсутствует текст заказа');
              }

              console.log(
                'QUEUE: загружаем заказ',
                order
              );

              // Открываем раздел ПЛАН
              go(
                'plan',
                document.getElementById('nbtn-plan')
              );

              // Уникальный ID для строк заказа
              const baseId=
                (
                  parseInt(
                    String(
                      q.command_id || q.id
                    ).replace(/\D/g,'').slice(-12),
                    10
                  ) || q.id
                ) * 100;

              // Добавляем заказ в приложение
              addPlanFromText(
                order,
                planText,
                baseId,
                true
              );

              console.log(
                'QUEUE: заказ добавлен',
                order
              );

              // Ответ Corel о наличии материалов
              try{

                const rep=planAvailabilityReport(
                  order,
                  planText
                );

                if(
                  rep &&
                  typeof sbPostReply==='function'
                ){

                  await sbPostReply(
                    q.command_id || String(q.id),
                    order,
                    rep
                  );
                }

              }catch(e){
                console.warn(
                  'QUEUE: ошибка ответа Corel',
                  e
                );
              }

              // Помечаем выполненным
              const done=await fetch(
                `${SB_URL}/rest/v1/command_queue?id=eq.${q.id}`,
                {
                  method:'PATCH',
                  headers:{
                    ...SB_HDR,
                    'Content-Type':'application/json',
                    'Prefer':'return=minimal'
                  },
                  body:JSON.stringify({
                    status:'done',
                    processed_at:new Date().toISOString(),
                    error:null
                  })
                }
              );

              console.log(
                'QUEUE: статус done',
                done.status
              );

            }catch(e){

              console.error(
                'QUEUE: ошибка обработки',
                e
              );

              await fetch(
                `${SB_URL}/rest/v1/command_queue?id=eq.${q.id}`,
                {
                  method:'PATCH',
                  headers:{
                    ...SB_HDR,
                    'Content-Type':'application/json',
                    'Prefer':'return=minimal'
                  },
                  body:JSON.stringify({
                    status:'error',
                    error:String(e.message||e)
                  })
                }
              );
            }
          }
        }
      }else{

        console.warn(
          'QUEUE: ошибка запроса',
          await qr.text()
        );
      }

    }catch(e){

      // Ошибка очереди НЕ должна ломать остальные функции inbox
      console.warn(
        'QUEUE: ошибка связи',
        e
      );
    }


    // ============================================================
    // 2. СТАРЫЙ INBOX / CMD
    // ============================================================

    const acc=document.getElementById('access-screen');
    const sel=document.getElementById('out-pre');

    // Для старого inbox форма всё ещё нужна
    if(
      !acc ||
      getComputedStyle(acc).display!=='none' ||
      !sel ||
      sel.options.length<2
    ){
      return;
    }

    const idIn=sbRowId()+'::inbox';
    const idCmd=sbRowId()+'::cmd';

    try{

      const flt='in.'+
        encodeURIComponent(
          `("${idIn}","${idCmd}")`
        );

      const r=await fetch(
        `${SB_URL}/rest/v1/material_data?id=${flt}&select=id,payload`,
        {
          headers:SB_HDR
        }
      );

      if(!r.ok) return;

      const rows=await r.json();

      const rowIn=rows.find(
        x=>x.id===idIn
      );

      const rowCmd=rows.find(
        x=>x.id===idCmd
      );

      if(rowCmd){
        handleInboxCommand(
          rowCmd.payload
        );
      }

      const p=rowIn && rowIn.payload;

      if(
        p &&
        p.id &&
        localStorage.getItem(INBOX_SEEN_KEY)!==p.id
      ){

        localStorage.setItem(
          INBOX_SEEN_KEY,
          p.id
        );

        const age=
          Date.now() -
          new Date(p.t).getTime();

        if(
          !isNaN(age) &&
          age<=INBOX_MAX_AGE
        ){

          if(
            p.path &&
            p.order &&
            typeof setOrderPath==='function'
          ){
            setOrderPath(
              p.order,
              p.path
            );
          }

          fillExpenseForm({
            mat:p.mat||'',
            det:p.det||'',
            sheet:p.sheet||'',
            qty:parseInt(p.qty)||1,
            note:p.note||'',
            order:p.order||''
          });

          if(
            typeof setExpenseExtra==='function'
          ){
            setExpenseExtra(
              p.cat||'',
              p.cut||'',
              p.detLabel||''
            );
          }

          if(p.brak){

            const bk=
              document.getElementById(
                'out-brak'
              );

            if(bk){
              bk.checked=true;
            }
          }

          toast(
            p.brak
              ? '🗑 Брак из CorelDRAW подставлен: проверьте и запишите'
              : '📥 Данные из CorelDRAW подставлены',
            'ok'
          );
        }
      }

    }catch(e){

      console.warn(
        'INBOX error:',
        e
      );
    }

  }finally{

    inboxBusy=false;
  }
}

    // ─────────────────────────────────────────────
    // 2. Очередь заказов CorelDRAW
    // ─────────────────────────────────────────────
    console.log('QUEUE: отправляю запрос command_queue');
    const qr=await fetch(
      `${SB_URL}/rest/v1/command_queue?status=eq.pending&action=eq.sendOrder&order=created_at.asc,id.asc&limit=1`,
      {
        headers:{
          ...SB_HDR,
          'Accept':'application/json'
        }
      }
    );
console.log('QUEUE: ответ Supabase:', qr.status, qr.statusText);

if(!qr.ok){
  console.log('QUEUE: ошибка:', await qr.text());
}
    if(!qr.ok) return;

    const queue=await qr.json();

    if(!queue.length) return;

    const q=queue[0];

    // Сразу переводим запись в processing.
    // Это не даёт следующему циклу взять её повторно.
    const claim=await fetch(
      `${SB_URL}/rest/v1/command_queue?id=eq.${q.id}&status=eq.pending`,
      {
        method:'PATCH',
        headers:{
          ...SB_HDR,
          'Content-Type':'application/json',
          'Prefer':'return=minimal'
        },
        body:JSON.stringify({
          status:'processing',
          attempts:(q.attempts||0)+1
        })
      }
    );

    if(!claim.ok) return;

    try{
      const payload=q.payload||{};

      const order=String(
        q.order_key ||
        payload.order ||
        ''
      ).trim();

      const text=String(
        payload.text ||
        ''
      );

      if(!order || !text){
        throw new Error('В очереди отсутствует заказ или текст заявки');
      }

      // Открываем раздел ПЛАН
      go('plan',document.getElementById('nbtn-plan'));

      // Уникальный ID строк плана
      const baseId=
        (parseInt(
          String(q.command_id||q.id).replace(/\D/g,'').slice(-12),
          10
        )||q.id)*100;

      // Загружаем заказ
      addPlanFromText(
        order,
        text,
        baseId,
        true
      );

      // Проверяем наличие
      try{
        const rep=planAvailabilityReport(order,text);

        if(rep && typeof sbPostReply==='function'){
          await sbPostReply(
            q.command_id||String(q.id),
            order,
            rep
          );
        }
      }catch(e){
        console.warn('reply',e);
      }

      // Успешно обработан
      await fetch(
        `${SB_URL}/rest/v1/command_queue?id=eq.${q.id}`,
        {
          method:'PATCH',
          headers:{
            ...SB_HDR,
            'Content-Type':'application/json',
            'Prefer':'return=minimal'
          },
          body:JSON.stringify({
            status:'done',
            processed_at:new Date().toISOString(),
            error:null
          })
        }
      );

    }catch(e){

      console.error('Ошибка обработки command_queue:',e);

      await fetch(
        `${SB_URL}/rest/v1/command_queue?id=eq.${q.id}`,
        {
          method:'PATCH',
          headers:{
            ...SB_HDR,
            'Content-Type':'application/json',
            'Prefer':'return=minimal'
          },
          body:JSON.stringify({
            status:'error',
            error:String(e.message||e)
          })
        }
      );

    }

  }catch(e){
    console.warn('inboxPoll:',e);
  }finally{
    inboxBusy=false;
  }
}
setInterval(inboxPoll,2500);
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible') inboxPoll(); });
window.addEventListener('focus',inboxPoll);
updateInboxBtns();
