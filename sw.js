const key='sky-london-1'
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(key)
 await cache.addAll(['./','./app.js','./style.css'])
 await cache.add('./sample.json').catch(()=>{})
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(!u.href.startsWith(self.registration.scope)||!['','app.js','style.css','sample.json','index.html'].includes(u.pathname.split('/').pop()))return
 const file=u.pathname.endsWith('/index.html')?'./':u.pathname
 e.respondWith((async()=>{
  const cache=await caches.open(key)
  try{
   const r=await fetch(e.request)
   if(r.ok){await cache.put(file,r.clone());return r}
   return (await cache.match(file))||r
  }catch{return (await cache.match(file))||new Response('Offline',{status:503})}
 })())
})