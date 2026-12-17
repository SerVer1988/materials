const CACHE = 'lm-v3';

// Установка
self.addEventListener('install', e => {
  self.skipWaiting();
});

// Активация
self.addEventListener('activate', e => {
  e.waitUntil(clients.claim());
});

// GET-запросы
self.addEventListener('fetch', e => {
  if(e.request.method !== 'GET') return;

  const url = new URL(e.request.url);

  // Supabase вообще не кэшируем и не перехватываем
  if(url.origin !== self.location.origin){
    return;
  }

  e.respondWith(
    fetch(e.request, {cache:'no-cache'})
      .then(res => {
        if(res && res.ok){
          const clone = res.clone();

          caches.open(CACHE)
            .then(c => c.put(e.request, clone))
            .catch(() => {});

        }

        return res;
      })
      .catch(async () => {
        const cached = await caches.match(e.request);

        if(cached){
          return cached;
        }

        return new Response('', {
          status: 504,
          statusText: 'Gateway Timeout'
        });
      })
  );
});
