import {writeFile} from 'node:fs/promises'
import {setTimeout as wait} from 'node:timers/promises'
const url='https://api.airplanes.live/v2/point/51.5074/-0.1278/30'
const frames=[]
let fails=0
while(frames.length<60){
 const start=Date.now()
 try {
  const res=await fetch(url,{signal:AbortSignal.timeout(8500)})
  if(!res.ok)throw Error('HTTP '+res.status)
  const {ac,now}=await res.json()
  if(!Array.isArray(ac)||!ac.length||now && frames.at(-1)?.now===now)throw Error('Empty or stale')
  frames.push({at:start,now,ac:ac.map(({hex,flight,lat,lon,alt_baro,gs,track,baro_rate,t})=>({hex,flight,lat,lon,alt_baro,gs,track,baro_rate,t}))})
  console.log(frames.length,ac.length)
  fails=0
 } catch(e){console.warn(e.message); if(++fails===3)throw e}
 if(frames.length<60)await wait(Math.max(0,start+10000*2**fails-Date.now()))
}
await writeFile('sample.json',JSON.stringify(frames))
