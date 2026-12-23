/* Service Worker - مستشفى حميات التل الكبير
   غيّر رقم النسخة V عند كل نشر جديد */
const V='v6',
SHELL=['./','index.html','i18n.js','manifest.json','logo.svg','icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png','icons/apple-touch-icon.png','icons/favicon-32.png',
'vendor/qrcode.js','vendor/exceljs.min.js','vendor/xlsx.full.min.js','vendor/firebase-app-compat.js','vendor/firebase-firestore-compat.js','vendor/firebase-auth-compat.js',
'vendor/ibm-plex-sans-arabic-arabic-400-normal.woff2','vendor/ibm-plex-sans-arabic-latin-400-normal.woff2','vendor/ibm-plex-sans-arabic-latin-500-normal.woff2','vendor/ibm-plex-sans-arabic-latin-700-normal.woff2','vendor/ibm-plex-sans-arabic-arabic-500-normal.woff2','vendor/ibm-plex-sans-arabic-arabic-700-normal.woff2'];

/* التثبيت لا يفشل لو ملف واحد ناقص */
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))))});

self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});

self.addEventListener('message',e=>{if(e.data==='SKIP_WAITING')self.skipWaiting()});

/* stale-while-revalidate للملفات المحلية فقط، ولا يُخزَّن إلا الرد السليم */
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(caches.open(V).then(async c=>{
  const hit=await c.match(r,{ignoreSearch:r.mode==='navigate'});
  const net=fetch(r).then(x=>{if(x&&x.ok&&x.type==='basic')c.put(r,x.clone());return x}).catch(()=>null);
  if(hit){e.waitUntil(net);return hit}
  const x=await net;
  return x||(r.mode==='navigate'?c.match('./'):Response.error());
 }));
});
