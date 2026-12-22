const CITY={lat:51.5074,lon:-0.1278,radius:30}
const FEED_URL='https://proxy.cors.dev/https://api.adsb.lol/v2/point/'+[CITY.lat,CITY.lon,CITY.radius].join('/')
const $=s=>document.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d')
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),tau=2*Math.PI
const clamp=x=>Math.min(1,Math.max(0,x))
const project=(lat,lon)=>[(lon-CITY.lon)*60*Math.cos(CITY.lat*tau/360),(CITY.lat-lat)*60]
const airports=[['Heathrow',51.470,-.454],['London City',51.505,.050],['Gatwick',51.154,-.182],['Luton',51.875,-.368],['Stansted',51.886,.239]]
const river=[[51.48,-.88],[51.49,-.76],[51.465,-.64],[51.43,-.54],[51.39,-.49],[51.385,-.42],[51.413,-.37],[51.393,-.32],[51.42,-.31],[51.44,-.335],[51.462,-.306],[51.486,-.31],[51.485,-.273],[51.472,-.25],[51.49,-.23],[51.465,-.214],[51.463,-.18],[51.483,-.155],[51.485,-.126],[51.5,-.122],[51.509,-.119],[51.511,-.091],[51.505,-.075],[51.502,-.055],[51.508,-.035],[51.486,-.026],[51.483,-.009],[51.504,.001],[51.493,.024],[51.5,.075],[51.51,.12],[51.485,.17],[51.45,.24],[51.466,.31],[51.45,.37],[51.49,.45],[51.51,.55],[51.48,.7]]
let planes=new Map(),selected,record=false,pulse=false,muted=false,replay=false
let ac,bus,master,wet,grid=0,voices=[],failures=0
const now=()=>performance.now()/1000
function pitch(ft){
 const n=Math.round(clamp(ft/40000)*20),step=n%5,oct=2+Math.floor(n/5)
 return {name:['D','E','F♯','A','B'][step]+oct,f:73.41619*2**(oct-2+[0,2,4,7,9][step]/12)}
}
function gain(value,to){
 const g=ac.createGain();g.gain.value=value;g.connect(to);return g
}
function osc(type,f,to,t,end){
 const o=ac.createOscillator();o.type=type;o.frequency.value=f;o.connect(to);o.start(t)
 if(end)o.stop(end)
 return o
}
function level(){master.gain.setTargetAtTime(muted?0:+$('input').value/100,ac.currentTime,.035)}
function audio(){
 ac=new (window.AudioContext||window.webkitAudioContext)()
 const ready=ac.resume()
 master=gain(0,ac.destination);bus=ac.createDynamicsCompressor()
 bus.threshold.value=-20;bus.ratio.value=5;bus.connect(master)
 wet=gain(.62,master)
 const rev=ac.createConvolver(),ir=ac.createBuffer(2,ac.sampleRate*3,ac.sampleRate)
 for(let c=0;c<2;c++){
  const a=ir.getChannelData(c)
  for(let i=0;i<a.length;i++)a[i]=(Math.random()*2-1)*(1-i/a.length)**3
 }
 rev.buffer=ir;bus.connect(rev);rev.connect(wet)
 const pad=gain(0,bus)
 for(const f of [73.32,73.55])osc('sine',f,pad,ac.currentTime)
 pad.gain.setTargetAtTime(.052,ac.currentTime,.65)
 level();setInterval(schedule,40);return ready
}
function sound(p,t){
 const chime=p.chime,up=p.baro_rate>500,down=p.baro_rate< -500
 const f=p.pitch.f*(chime?2:1),end=t+(pulse?1.3:1.95)
 const pan=ac.createStereoPanner();pan.pan.value=clamp(.5+p.x/(2*CITY.radius))*2-1
 pan.connect(p.channel)
 const env=gain(0,pan),v=.085*(1-.73*clamp(p.d/CITY.radius))
 env.gain.setValueAtTime(0,t);env.gain.linearRampToValueAtTime(v,t+.014)
 env.gain.exponentialRampToValueAtTime(.00005,end)
 const lp=ac.createBiquadFilter();lp.connect(env)
 lp.frequency.setValueAtTime(Math.min(18000,f*(up?12:chime?6:down?5:2.2)),t)
 lp.frequency.exponentialRampToValueAtTime(f*.95,t+.42)
 const o=osc(up&&!chime?'triangle':'sine',f,lp,t,end)
 if(chime)osc('sine',f*1.5,gain(.45,lp),t+.08,end)
 else if(down){
  const mod=gain(f*.9,o.frequency);mod.gain.setTargetAtTime(0,t,.17)
  osc('sine',2.01*f,mod,t,end)
 }else if(!up)osc('triangle',f,gain(.28,lp),t,end)
 p.chime=false;p.ring=t
}
function schedule(){
 if(ac.state!=='running')return
 const time=ac.currentTime
 grid=Math.max(grid,Math.ceil(time*3))
 if(grid/3>time+.12)return
 const t=grid/3
 for(const p of voices){
  if(!p.channel){p.channel=gain(1,bus);p.next=grid+Math.floor(Math.random()*(p.chime?3:12))}
  if(grid>=p.next){
   sound(p,t)
   p.next=grid+Math.round((6-4*clamp(((p.gs??300)-150)/400))*3*(pulse?1:1.8))
  }
 }
 if(pulse&&grid%8===0&&planes.size){
  const g=gain(.12*clamp(planes.size/35),bus)
  g.gain.exponentialRampToValueAtTime(.0001,t+.38)
  osc('sine',130,g,t,t+.4).frequency.exponentialRampToValueAtTime(46,t+.14)
 }
 grid++
}
function rank(){
 const next=[...planes.values()].sort((a,b)=>a.d-b.d).slice(0,24)
 for(const p of voices)if(!next.includes(p)&&p.channel){
  p.channel.gain.setTargetAtTime(0,ac.currentTime,.12);p.channel=null
 }
 voices=next
}
function position(p,t){
 const elapsed=Math.min(12,Math.max(0,t-p.at)),ease=reduce.matches?0:Math.exp(-elapsed*2)
 p.x=p.x0+p.dx*ease+p.vx*elapsed
 p.y=p.y0+p.dy*ease+p.vy*elapsed
 p.d=Math.hypot(p.x,p.y)
}
function apply(frame,reset=false){
 const next=new Map(),t=now()
 for(const a of frame.ac){
  if(!a.hex||!Number.isFinite(a.lat)||!Number.isFinite(a.lon)||a.alt_baro==='ground')continue
  const [x,y]=project(a.lat,a.lon),theta=(a.track||0)*tau/360
  const speed=Number.isFinite(a.track)?(a.gs||0)/3600:0
  const p=(!reset&&planes.get(a.hex))||{trail:[],chime:!reset&&planes.size>0}
  if(p.at!=null)position(p,t)
  Object.assign(p,{...a,flight:a.flight?.trim()||a.hex.toUpperCase(),gs:a.gs,baro_rate:a.baro_rate,t:a.t,
   at:t,x0:x,y0:y,dx:(p.x??x)-x,dy:(p.y??y)-y,vx:speed*Math.sin(theta),vy:-speed*Math.cos(theta),theta,
   pitch:pitch(a.alt_baro??15000)})
  position(p,t);next.set(a.hex,p)
 }
 planes=next;rank();detail()
 $('#count').textContent=planes.size
 $('#caption').textContent=(planes.size===1?'plane':'planes')+' above London'+(replay?' · Replay':' right now')
 $('output').textContent=replay?'◷ Replay':'● Live'
 $('time').textContent=new Date(frame.at||Date.now()).toISOString().slice(11,19)+' UTC'
}
function detail(){
 const p=planes.get(selected),el=$('#card')
 el.hidden=!p
 if(p)el.textContent=p.flight+'   ·   '+(p.t||'Unknown type')+'   ·   '+p.pitch.name+'     ×\n'+
 (p.alt_baro?.toLocaleString('en-GB')??'—')+' ft   ·   '+(p.gs??'—')+' kt   ·   '+
 (p.baro_rate==null?'Rate unknown':p.baro_rate>500?'Climbing':p.baro_rate< -500?'Descending':'Level')+
 (voices.includes(p)?'':'\nOutside the nearest 24')
}
let w,h,r,s,base,prev=-1
function dot(c,x,y,size,color,stroke=false){
 c.beginPath();c.arc(x,y,size,0,tau)
 if(stroke){c.strokeStyle=color;c.stroke()}else{c.fillStyle=color;c.fill()}
}
function line(c,x,y,X,Y,color){
 c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=color;c.stroke()
}
function resize(){
 w=canvas.clientWidth;h=canvas.clientHeight
 const d=devicePixelRatio||1
 canvas.width=w*d;canvas.height=h*d
 r=Math.max(1,Math.min(w,h)*.443);s=r/CITY.radius
 ctx.setTransform(d,0,0,d,w*d/2,h*d/2)
 base=document.createElement('canvas');base.width=canvas.width;base.height=canvas.height
 const c=base.getContext('2d');c.setTransform(d,0,0,d,w*d/2,h*d/2)
 c.font='10px monospace';c.textAlign='center'
 for(let i=0;i<560;i++){
  const x=(Math.sin(i*31.8)*.5)*w,y=Math.sin(i*i+2)*h*.5
  dot(c,x,y,i%4*.24,'#94caff40')
 }
 for(let i=0;i<180;i++){
  const a=tau*i/180,x=Math.sin(a),y=-Math.cos(a),len=i%15===0?10:i%5===0?6:3
  line(c,x*(r+3),y*(r+3),x*(r+3+len),y*(r+3+len),i%15?'#6496bd55':'#bdefff99')
 }
 for(let j=1;j<=3;j++){
  const z=r*j/3
  dot(c,0,0,z,'#87caff44',true)
  c.fillStyle='#7c9bb9';c.fillText(Math.round(CITY.radius*j/3)+' NM',0,z-6)
 }
 c.fillStyle='#9aeaff';c.fillText('N',0,-r+15)
 for(let i=0;i<4;i++){
  const a=i*tau/8
  line(c,-r*Math.cos(a),-r*Math.sin(a),r*Math.cos(a),r*Math.sin(a),'#79b5e918')
 }
 c.save();c.beginPath();c.arc(0,0,r,0,tau);c.clip()
 c.beginPath()
 for(const pair of river){const [x,y]=project(...pair);c.lineTo(x*s,y*s)}
 c.strokeStyle='#60c5f98c';c.shadowBlur=7;c.shadowColor='#45c8ff';c.lineWidth=1.4;c.stroke();c.restore()
 for(const [name,lat,lon] of airports){
  const [x,y]=project(lat,lon)
  dot(c,x*s,y*s,2,'#bed6ef')
  c.fillStyle='#9cb4d0';c.fillText(name,x*s,y*s-6)
 }
}
new ResizeObserver(resize).observe(canvas);resize()
function color(ft){
 const t=clamp((ft??15000)/35000)*2
 const [a,b]=t<1?[[255,187,83],[255,119,172]]:[[255,119,172],[99,235,255]]
 return 'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*(t<1?t:t-1))).join(',')+')'
}
function render(){
 requestAnimationFrame(render)
 const t=now()
 if(t-prev<(reduce.matches ? .48 : .014))return
 prev=t
 const c=ctx
 c.clearRect(-w/2,-h/2,w,h);c.drawImage(base,-w/2,-h/2,w,h)
 if(!reduce.matches&&!record){
  c.save();c.rotate(t*.24)
  for(let i=0;i<32;i++){
   c.beginPath();c.moveTo(0,0);c.arc(0,0,r,-.016*(i+1),-.016*i)
   c.fillStyle='rgba(79,204,255,'+(.07-i*.002)+')';c.fill()
  }
  line(c,0,0,r,0,'#80e6ff50');c.restore()
 }
 const boxes=[]
 c.font=(w<480?'9':'10')+'px monospace'
 for(const p of planes.values()){
  position(p,t)
  const x=p.x*s,y=p.y*s,col=color(p.alt_baro)
  if(!p.trail.length||t-p.trail.at(-1).time>.95)p.trail.push({x:p.x,y:p.y,time:t})
  while(p.trail.length&&p.trail[0].time<t-90)p.trail.shift()
  for(let i=1;i<p.trail.length;i++){
   const a=p.trail[i-1],b=p.trail[i];c.globalAlpha=.76*(1-(t-a.time)/90)
   line(c,a.x*s,a.y*s,b.x*s,b.y*s,col)
  }
  c.globalAlpha=1
  const age=ac&&!muted?ac.currentTime-p.ring:NaN
  if(age>=0&&age<1&&!reduce.matches){
   c.globalAlpha=1-age;dot(c,x,y,5+age*24,col,true);c.globalAlpha=1
  }
  if(p.hex===selected)dot(c,x,y,10,'white',true)
  if(Number.isFinite(p.track))line(c,x,y,x+9*Math.sin(p.theta),y-9*Math.cos(p.theta),col)
  c.shadowBlur=12;c.shadowColor=col;dot(c,x,y,3.4,col);c.shadowBlur=0;dot(c,x,y,1.25,'white')
  if(record)continue
  const width=c.measureText(p.flight).width
  for(const [u,v] of [[7,-5],[7,12],[-width-7,-5],[-width-7,12]]){
   const a=x+u,b=y+v
   if(a<4-w/2||a+width>w/2-4||boxes.some(([l,k,z])=>Math.abs(k-b)<11&&a<l+z+2&&a+width+2>l))continue
   boxes.push([a,b,width]);c.fillStyle=col;c.fillText(p.flight,a,b);break
  }
 }
}
render()
function recording(on){record=on;document.body.classList.toggle('rec',on);selected=null;detail()}
canvas.onclick=e=>{
 if(record)return recording(false)
 const box=canvas.getBoundingClientRect()
 let best=20;selected=null
 for(const p of planes.values()){
  const d=Math.hypot(e.clientX-box.left-w/2-p.x*s,e.clientY-box.top-h/2-p.y*s)
  if(d<best){best=d;selected=p.hex}
 }
 detail()
}
$('#card').onclick=()=>{selected=null;detail()}
$('#start').onclick=async()=>{
 try{
  await (ac?ac.resume():audio())
  $('#intro').hidden=true;$('nav').hidden=false
 }catch{$('small').textContent='Audio unavailable. Tap to retry.'}
}
$('#mute').onclick=()=>{muted=!muted;$('#mute').textContent=muted?'Sound':'Mute';ac.resume();level()}
$('input').oninput=()=>level()
$('#mode').onclick=()=>{
 pulse=!pulse;$('#mode').textContent=pulse?'Pulse':'Calm'
 wet.gain.setTargetAtTime(pulse?.25:.62,ac.currentTime,.1)
 for(const p of voices)p.next=Math.min(p.next??grid,grid+Math.floor(Math.random()*6))
}
$('#rec').onclick=()=>recording(true)
onkeydown=e=>{if(e.key==='Escape')recording(false)}
$('#full').onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
 }catch{recording(true)}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&ac)ac.resume().catch(()=>{})})
const forced=new URLSearchParams(location.search).has('replay')
let recordingData
async function samples(){
 if(recordingData)return recordingData
 const response=await fetch('sample.json')
 if(!response.ok)throw Error('Replay unavailable')
 const data=await response.json()
 if(!data.length||!data.every(f=>Array.isArray(f.ac)))throw Error('Invalid recording')
 return recordingData=data
}
async function playReplay(){
 try{
  const frames=await samples()
  replay=true
  $('#switch').href='./';$('#switch').textContent='Try live'
  $('footer a').textContent='Recorded data: ADSB.lol (ODbL)'
  let i=0
  function tick(){
   apply(frames[i],i===0)
   i=(i+1)%frames.length
   setTimeout(tick,10000)
  }
  tick()
 }catch{
  $('output').textContent='Replay unavailable · retrying'
  $('#caption').textContent='Waiting for flight data'
  setTimeout(forced?playReplay:poll,40000)
 }
}
async function poll(){
 const start=Date.now()
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000)
 try{
  const response=await fetch(FEED_URL,{signal:controller.signal,cache:'no-store'})
  if(!response.ok)throw Error(response.status)
  const data=await response.json()
  if(data.now && Math.abs(Date.now()-(data.now<1e11?data.now*1000:data.now))>120000)throw Error("Stale feed")
  const ac=data.ac??data.aircraft
  if(!Array.isArray(ac))throw Error('Feed error')
  apply({ac});failures=0
 }catch{
  failures++
  $('#caption').textContent=planes.size?'planes at last update':'Waiting for flight data'
  $('output').textContent='Retrying in '+(failures===1?20:40)+' s'
  if(failures>=3)return playReplay()
 }finally{clearTimeout(timer)}
 setTimeout(poll,Math.max(1000,start+10000*2**failures-Date.now()))
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{})
if(forced||!navigator.onLine)playReplay()
else{poll();samples().catch(()=>{})}
