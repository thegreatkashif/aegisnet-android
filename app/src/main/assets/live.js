'use strict'
let session=null
function zonePicker(ip){
  return '<label>Trust zone</label><select id="zone" aria-label="Trust zone">'+['Unassigned','Workstations','IoT','Services','Management'].map(s=>'<option '+(data.zones?.[ip]===s?'selected':'')+'>'+s+'</option>').join('')+'</select>'
}
function livePanel(){
  if(session){
    const m=session.meta
    modal('Monitor controls',`<p>${esc(session.url.host)} · ${esc(session.status)}</p>
      ${m?`<p>Last check · ${stamp(m.checked)}<br>Log modified · ${stamp(m.modified)}<br>Unread bytes · ${m.lag}<br>Invalid rows · ${m.bad}</p>`:''}
      <p>Live data is separate from your offline snapshot. Disconnect to return to it.</p>
      ${button('Refresh now','refresh')}${button('Disconnect','disconnect','btn primary')}`)
  }else modal('Live monitoring',`<p>Use your trusted AegisNet HTTPS endpoint. Connect to a different feed to replace the previous live cache. The token stays in memory during this session.</p>
    <input id="endpoint" aria-label="Live endpoint" type="url" autocomplete="off" placeholder="https://lab.example:8443/live">
    <input id="secret" aria-label="Live token" type="password" autocomplete="off" placeholder="Access token">
    ${button('Connect','connect','btn primary')}<p id="feedback" role="status"></p>`)
}
function health(s,status,warn=false){
  if(session!==s)return
  s.status=status
  const bar=$('#health')
  bar.hidden=false
  bar.classList.toggle('warn',warn)
  bar.textContent=(s.meta?.sample?'SAMPLE · ':'')+status+'  ›'
}
function stopLive(restore=true){
  if(!session)return
  clearTimeout(session.timer)
  session.controller?.abort()
  session.token=''
  session=null
  $('#health').hidden=true
  if(restore){
    data=JSON.parse(localStorage.getItem('snapshot')||'null')||demo()
    index()
    navigate()
  }
}
function mergeFeed(previous,events,s,m){
  const next={events,live:true,sample:m.sample,endpoint:s.url.href,version:m.version,
    imported:Date.now(),review:{},pins:{},alias:previous?.alias||{},zones:previous?.zones||{},log:previous?.log||[]}
  if(!previous)return next
  const key=e=>JSON.stringify([e.src,e.dst,e.name,e.time,e.proto,e.port,e.level])
  const old=new Map()
  for(const c of correlate(previous.events))for(const e of c.items)old.set(key(e),c)
  const used=new Set()
  for(const c of correlate(events)){
    const match=c.items.map(e=>old.get(key(e))).find(o=>o&&!used.has(o.id))
    if(!match)continue
    used.add(match.id)
    const review=previous.review?.[match.id]
    if(review){
      const changed=c.items.some(e=>!old.has(key(e)))
      next.review[c.id]={...review,status:changed&&review.status==='Resolved'?'Open':review.status}
    }
    if(previous.pins?.[match.id])next.pins[c.id]=true
  }
  return next
}
function parseLive(eve){
  return new Promise((resolve,reject)=>{
    const w=new Worker('model.js')
    w.onmessage=e=>{w.terminate();e.data.error?reject(Error()):resolve(e.data.events)}
    w.onerror=()=>{w.terminate();reject(Error())}
    w.postMessage(new Blob([eve]))
  })
}
function schedule(s,ms){
  clearTimeout(s.timer)
  if(session===s)s.timer=setTimeout(()=>poll(s),ms)
}
function editing(){
  return dlg.open||document.hidden||document.activeElement?.matches('input,select,textarea')
}
async function poll(s){
  if(!s||s!==session||s.busy)return
  if(document.hidden){health(s,'Paused · app hidden',true);return}
  s.busy=true
  const ctrl=s.controller=new AbortController()
  const timeout=setTimeout(()=>ctrl.abort(),12000)
  let delay=5000
  try{
    const headers={Authorization:'Bearer '+s.token}
    if(s.version)headers['X-Aegis-Version']=s.version
    const r=await feedRequest(s.url,{headers,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal})
    if(session!==s)return
    if(r.status===401||r.status===403){
      s.token=''
      health(s,'Access denied · disconnect and check token',true)
      delay=0
      return
    }
    const size=Number(r.headers.get('content-length'))
    if(!r.ok||!size||size>8388608)throw Error()
    const m=await r.json()
    if(session!==s)return
    if(!m.ready||!/^([0-9a-f]{64})$/.test(m.version)||![m.checked,m.modified,m.lag,m.bad].every(Number.isFinite))throw Error()
    s.failures=0
    const eve=m.eve
    delete m.eve
    s.meta=m
    if(m.version!==s.version){
      if(eve===''){health(s,'Connected · waiting for alerts · current view unchanged',true);return}
      if(typeof eve!=='string')throw Error()
      const events=await parseLive(eve)
      if(session!==s)return
      if(editing()){health(s,'Updates ready · finish editing to apply');return}
      const prior=data.live?data:JSON.parse(localStorage.getItem('monitor')||'null')
      const prev=prior?.endpoint===s.url.href&&prior.sample===m.sample?prior:null
      const next=mergeFeed(prev,events,s,m)
      if(!save(next)){health(s,'Storage full · sync stopped',true);delay=0;return}
      s.version=m.version
      render()
    }
    const stale=Date.now()-m.modified>120000
    health(s,(stale?'Log idle > 2 min':m.lag?'Catching up':'Live')+' · '+stamp(m.checked)+' · '+high.length+' high priority',stale||!!m.lag)
  }catch{
    if(session!==s)return
    delay=Math.min(60000,5000*2**Math.min(4,s.failures++))
    health(s,'Offline · retry in '+delay/1000+'s · showing cached data',true)
  }finally{
    clearTimeout(timeout)
    s.busy=false
    if(delay&&s.token)schedule(s,delay)
  }
}
function preview(id){
  const c=cases[id]
  const zones=data.zones||{}
  const blocked=[c.src,c.dst].some(ip=>!zones[ip]||['Management','Unassigned'].includes(zones[ip]))
  const reason=blocked?'Protected or unknown zone. No action permitted.':
    c.level===1?'High severity. Recommend administrator review of temporary isolation.':'Monitor and gather context.'
  const affected=hosts.get(c.src).length
  modal('Response simulation',`<label>Dry run only</label><h2>${esc(c.name)}</h2>
    <p>${esc(zones[c.src]||'Unassigned')} → ${esc(zones[c.dst]||'Unassigned')}</p>
    <p>${reason}</p><p>Source appears in ${affected} incidents. Service dependencies are unverified. No network change will occur.</p>
    ${button('Record simulation','record:'+id)}`)
}
document.addEventListener('click',e=>{
  const [cmd,id]=(e.target.closest('[data-act]')?.dataset.act||'').split(':')
  switch(cmd){
    case 'live':livePanel();break
    case 'connect':{
      let url
      const token=$('#secret').value.trim()
      try{
        url=new URL($('#endpoint').value.trim())
        if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/live'||!/^[!-~]{32,}$/.test(token))throw Error()
      }catch{return $('#feedback').textContent='Use https://host:port/live and a token of at least 32 characters.'}
      if(!localStorage.getItem('snapshot')&&!save(data))return
      session={url,token,failures:0}
      $('#secret').value=''
      dlg.close()
      health(session,'Connecting…')
      poll(session)
      break
    }
    case 'refresh':dlg.close();if(session?.token)poll(session);break
    case 'disconnect':dlg.close();stopLive();break
    case 'preview':{
      const note=$('textarea').value
      preview(+id)
      dlg.dataset.draft=note
      break
    }
    case 'record':{
      const entry={id:+id,name:cases[id].name,status:'Simulation',time:Date.now(),note:dlg.querySelectorAll('p')[1].textContent}
      if(save({...data,log:[entry,...data.log]})){
        review(+id)
        $('textarea').value=dlg.dataset.draft||''
        delete dlg.dataset.draft
      }
      break
    }
  }
})
document.addEventListener('visibilitychange',()=>{
  if(!session?.token)return
  if(document.hidden){clearTimeout(session.timer);health(session,'Paused · app hidden',true)}
  else poll(session)
})
index()
render()
function feedRequest(url,options){
  if(!navigator.userAgent.includes('AegisNetNative/3'))return fetch(url,options)
  const headers={...options.headers,'X-Feed-Url':url.href,'X-Feed-Auth':options.headers.Authorization}
  delete headers.Authorization
  return fetch('/relay',{...options,headers})
}
