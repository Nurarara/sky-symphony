// Cloudflare Workers module. One fixed upstream and exact path only.
const path='/v2/point/51.5074/-0.1278/30'
export default {
 async fetch(request,env,context){
  const u=new URL(request.url)
  if(request.method!=='GET'||u.pathname!==path||u.search)return new Response('Not found',{status:404})
  const cache=caches.default,hit=await cache.match(u.href)
  if(hit)return hit
  const headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}
  try{
   const upstream=await fetch('https://api.adsb.lol'+path,{redirect:'error'})
   if(!upstream.ok)return new Response('{}',{status:upstream.status,headers})
   const data=await upstream.json()
   if(!Array.isArray(data.ac))throw Error('No aircraft array')
   headers['Cache-Control']='public, max-age=5'
   const result=new Response(JSON.stringify(data),{headers})
   context.waitUntil(cache.put(u.href,result.clone()))
   return result
  }catch{return new Response('{}',{status:502,headers})}
 }
}