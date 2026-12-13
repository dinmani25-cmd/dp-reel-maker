const C='reelmaker-v3',F=['./','./index.html','./manifest.json','./icon.svg','./sw.js','./src/styles.css','./src/app.js','./src/audio.js','./src/renderer.js','./src/export.js','./src/data/cats.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('reelmaker-')&&k!==C).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>e.respondWith(fetch(e.request).then(r=>{const k=r.clone();caches.open(C).then(c=>c.put(e.request,k));return r}).catch(()=>caches.match(e.request))));
