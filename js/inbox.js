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
