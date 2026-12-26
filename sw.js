/* Service Worker - مستشفى حميات التل الكبير
   غيّر رقم النسخة V عند كل نشر جديد */
const V='v14',
SHELL=['./','index.html','i18n.js','manifest.json','logo.svg','icon-192.png','icon-512.png','maskable-512.png','apple-touch-icon.png','favicon-32.png',
'qrcode.js','jszip.min.js','jszip_min.js','exceljs.min.js','exceljs_min.js','xlsx.full.min.js','xlsx_full_min.js','firebase-app-compat.js','firebase-firestore-compat.js','firebase-auth-compat.js',
'ibm-plex-sans-arabic-arabic-400-normal.woff2','ibm-plex-sans-arabic-arabic-500-normal.woff2','ibm-plex-sans-arabic-arabic-700-normal.woff2',
'ibm-plex-sans-arabic-latin-400-normal.woff2','ibm-plex-sans-arabic-latin-500-normal.woff2','ibm-plex-sans-arabic-latin-700-normal.woff2'];

/* التثبيت لا يفشل لو ملف واحد ناقص */
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))))});

self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});

self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});

/* stale-while-revalidate للملفات المحلية فقط، ولا يُخزَّن إلا الرد السليم.
   مسارات /__/ (إعدادات Firebase) لا تُخزَّن أبدًا */
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/__/')||u.pathname.endsWith('/firebase-config.js'))return;
 e.respondWith(caches.open(V).then(async c=>{
  const hit=await c.match(r,{ignoreSearch:r.mode==='navigate'});
  const net=fetch(r).then(x=>{if(x&&x.ok&&x.type==='basic')c.put(r,x.clone());return x}).catch(()=>null);
  if(hit){e.waitUntil(net);return hit}
  const x=await net;
  return x||(r.mode==='navigate'?c.match('./'):Response.error());
 }));
});
