'use strict'
const $=q=>document.querySelector(q)
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const dates=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'})
const stamp=t=>dates.format(t)
const levels=['All','High','Medium','Low','Unknown']
function demo(){
  const ips=['10.8.0.14','10.8.0.21','10.8.0.52','10.8.0.3','10.8.0.9']
  const events=['Policy exception','Unusual DNS volume','Unknown TLS issuer','New service observed','Repeated login failures','Unusual session length','Policy exception','New device activity'].flatMap((name,i)=>
    Array.from({length:[4,2,1,3,2,1,1,2][i]},(_,j)=>({
      name,src:ips[i%5],dst:ips[(i+2)%5],time:Date.now()-i*480000-j*30000,
      port:i===1?53:443,proto:i===1?'UDP':'TCP',level:[1,2,3,3,1,2,2,3][i]
    })))
  return {events,demo:true}
}
let data=JSON.parse(localStorage.getItem('snapshot')||'null')||demo()
let sort='Priority',cases,hosts,open,high,filter=0,query='',limit=30
function index(){
  data.review??={}
  data.log??=[]
  cases=correlate(data.events)
  hosts=new Map()
  for(const c of cases){
    c.status=data.review[c.id]?.status||'Open'
    for(const ip of new Set([c.src,c.dst])){
      if(!hosts.has(ip))hosts.set(ip,[])
      hosts.get(ip).push(c)
    }
  }
  open=cases.filter(c=>c.status!=='Resolved')
  high=open.filter(c=>c.level===1)
}
function save(next){
  try{localStorage.setItem(next.live?'monitor':'snapshot',JSON.stringify(next))}
  catch{message('Storage full','Try a smaller file. Your previous snapshot is unchanged.');return false}
  data=next
  index()
  return true
}
const pages=['Overview','Incidents','Devices','History','Tools']
const icons=['M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z','M12 3L22 21H2ZM12 9V15M12 17V19','M8 2H16V8H8ZM2 16H10V22H2ZM14 16H22V22H14ZM12 8V12M6 16V12H18V16','M3 12A9 9 0 1 1 6 19M3 5V12H10M12 6V12L16 15']
icons.push('M3 6H21M3 12H21M3 18H21M8 3V9M16 9V15M10 15V21')
const button=(text,act,cl='btn')=>`<button class="${cl}" data-act="${act}">${text}</button>`
function card(c){
  return button(`<i class="dot s${c.level}"></i><div><span class="tag s${c.level}">${levels[c.level]} · ${c.status}</span><br>${data.pins?.[c.id]?'★ ':''}${esc(c.name)}<small>${c.src} → ${c.dst}</small><small>${stamp(c.time)} · ${c.items.length} alert${c.items.length===1?"":"s"}</small></div>`,'case:'+c.id,'card')
}
function radar(){
  const points=cases.slice(0,12).map((c,i)=>{
    const a=i*2.4,r=19+((i*17)%49)
    return `<circle cx="${90+Math.sin(a)*r}" cy="${90+Math.cos(a)*r}" r="${5-c.level}" fill="currentColor"/>`
  }).join('')
  return `<svg viewBox="0 0 180 180" aria-hidden="true"><g fill="none" stroke="currentColor" opacity=".4"><circle cx="90" cy="90" r="78"/><circle cx="90" cy="90" r="54"/><circle cx="90" cy="90" r="28"/><path d="M0 90H180M90 0V180M35 35L145 145M35 145L145 35"/></g><path d="M90 90L90 12A78 78 0 0 1 155 47Z" fill="currentColor" opacity=".17"/>${points}</svg>`
}
const dlg=$('dialog')
function modal(title,body){
  dlg.innerHTML=`<div class="row"><h2>${esc(title)}</h2><button data-act="close" aria-label="Close">✕</button></div>${body}`
  if(!dlg.open)dlg.showModal()
  dlg.scrollTop=0
}
function message(title,text){modal(title,'<p>'+esc(text)+'</p>'+button('OK','close'))}
function home(){
  const count=high.length
  return `<h1>Command centre</h1><section class="hero">${radar()}<label>High severity</label><b>${count}</b>Unresolved incidents</section>
  <div class="stats">${[data.events.length,cases.length,hosts.size].map((n,i)=>button(n+'<small>'+['Alerts','Incidents','Devices'][i]+'</small>',i===2?'page:2':'page:1','')).join('')}</div>
  <small>${data.demo?'Synthetic demo':data.live?'Monitor':'Offline snapshot'} · Latest event ${stamp(data.events[0].time)}</small>
  <div class="grid">${button("Network map","map")}${button("Analytics","charts")}</div><div class="row"><h2>Review queue</h2>${button('View all →','page:1','active')}</div>
  ${open.slice().sort((a,b)=>a.level-b.level).slice(0,4).map(card).join('')||'<p>All incidents reviewed.</p>'}
  ${button('Import EVE JSON','import')}`
}
let page=0
function render(){
  dlg.close()
  page=Number(location.hash.slice(1))||0
  if(!pages[page])page=0
  $('#source').textContent=data.live?'● MONITOR ▾':data.demo?'● DEMO ▾':'● IMPORT ▾'
  $('nav').innerHTML=pages.map((s,i)=>button(`<svg viewBox="0 0 24 24"><path d="${icons[i]}"/></svg>${s}`,'page:'+i,i===page?'active':'')).join('')
  $('main').innerHTML=page===4?toolsPage():!page?home():`<h1>${pages[page]}</h1>`+(page===3?
    '<p>Local review history for this snapshot</p>'+ (data.log.slice(0,limit).map(l=>`<article><small>${stamp(l.time)} · #${l.id+1}</small>${esc(l.name||cases[l.id]?.name||'Archived')} · ${l.status}<small>${esc(l.note)}</small></article>`).join('')||'<p>No reviews yet.</p>')+(data.log.length>limit?button('Load more','more'):''):
    '<input type="search" aria-label="Search" placeholder="Search by address or signature" value="'+esc(query)+'"><div id="list"></div>')
  if(page===1||page===2){
    $('input[type=search]').oninput=e=>{query=e.target.value;limit=30;list()}
    list()
  }
}
function list(){
  const match=c=>(c.src+' '+c.dst+' '+c.name+' '+(data.alias?.[c.src]||'')+' '+(data.alias?.[c.dst]||'')).toLowerCase().includes(query.trim().toLowerCase())
  const items=page===1?cases.filter(c=>match(c)&&(!filter||filter===c.level||filter===5&&c.status!=='Resolved'||filter===6&&c.status==='Resolved'||filter===7&&data.pins?.[c.id])).sort((a,b)=>sort==='Priority'?a.level-b.level:sort==='Volume'?b.items.length-a.items.length:b.time-a.time):
    [...hosts].filter(([ip,cs])=>(ip+' '+(data.alias?.[ip]||'')).toLowerCase().includes(query.trim().toLowerCase()))
  $('#list').innerHTML=(page===1?'<div class="chips">'+[...levels,'Unresolved','Resolved','Pinned'].map((s,i)=>button(s,'filter:'+i,i===filter?'active':'')).join('')+'</div><select id="sort" aria-label="Sort incidents">'+['Priority','Newest','Volume'].map(v=>'<option '+(sort===v?'selected':'')+'>'+v+'</option>').join('')+'</select>':'<p>Addresses observed in alerts. Select one to see its connections.</p>')+
    (items.slice(0,limit).map(x=>page===1?card(x):button('<div>'+esc(data.alias?.[x[0]]||'')+' '+x[0]+'<small>'+x[1].length+' incidents · '+stamp(x[1][0].time)+'</small></div>','host:'+x[0],'card')).join('')||'<p>No matches.</p>')+(items.length>limit?button('Load more','more'):'')
}
let pending
$('#source').onclick=()=>data.live?livePanel():modal('Data source',`<p>${data.demo?'Synthetic demo':'Imported snapshot'} · Offline only</p><p>Import a Suricata eve.json file up to 8 MiB. Only the first 2,000 valid alerts are kept. Replacing a snapshot clears its reviews.</p>${button('Choose file','import','btn primary')}${button('Clear data and reset demo','reset')}`)
function review(id){
  const c=cases[id]
  modal(c.name,`<label>#${c.id+1} · ${levels[c.level]} · ${c.status}</label>
  <p>${c.src} → ${c.dst}</p>
  <details><summary>${c.items.length} alert${c.items.length===1?"":"s"} · 5 minute window</summary>${c.items.map(e=>`<small>${stamp(e.time)} · ${esc(e.proto)} / ${e.port||'—'} · ${levels[e.level]}</small>`).join('')}</details>
  <p>${esc(data.alias?.[c.src]||c.src)} → ${esc(data.alias?.[c.dst]||c.dst)}</p>
  ${button(data.pins?.[id]?'★ Unpin incident':'☆ Pin incident','pin:'+id,'btn pin')}
  ${button('Response preview','preview:'+id)}
  <textarea maxlength="320" placeholder="Analyst notes" aria-label="Analyst notes">${esc(data.review[id]?.note||'')}</textarea>
  ${['Open','Reviewing','Resolved'].map((s,i)=>button(s===c.status?'Save notes':['Reopen','Start review','Resolve'][i],'save:'+id+','+i,s==='Resolved'?'btn primary':'btn')).join('')}`)
}
document.addEventListener('click',e=>{
  const act=e.target.closest('[data-act]')?.dataset.act
  if(!act)return
  const [cmd,...args]=act.split(':'),arg=args.join(':')
  switch(cmd){
    case 'close':dlg.close();break
    case 'page':if(page!==+arg)location.hash=arg;else navigate();break
    case 'case':review(+arg);break
    case 'filter':filter=+arg;limit=30;list();break
    case 'more':limit+=30;page===3?render():list();break
    case 'host':{
      const cs=hosts.get(arg)
      modal(arg,zonePicker(arg)+'<input id="alias" aria-label="Device name" maxlength="50" placeholder="Device name" value="'+esc(data.alias?.[arg]||'')+'">'+button('Save device name','alias:'+arg)+'<p>Recent connections · up to 30 incidents</p>'+cs.slice(0,30).map(card).join('')+button('All related incidents','related:'+arg))
      break
    }
    case 'related':query=arg;filter=0;limit=30;history.pushState(null,'','#1');render();scrollTo(0,0);break
    case 'save':{
      const [id,i]=arg.split(',').map(Number)
      const entry={id,name:cases[id].name,time:Date.now(),note:$('textarea').value,status:['Open','Reviewing','Resolved'][i]}
      if(save({...data,review:{...data.review,[id]:entry},log:[entry,...data.log]}))render()
      break
    }
    case 'import':dlg.close();$('#file').click();break
    case 'reset':pending=demo();modal('Reset to demo?', '<p>This replaces local alerts and reviews.</p>'+button('Reset','replace'));break
    case 'replace':if(pending&&save(pending)){stopLive(false);localStorage.removeItem('monitor');pending=null;history.replaceState(null,'','#0');navigate()}break
  }
})
$('#file').onchange=e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(file)importFile(file)
}
function importFile(file){
  const worker=new Worker('model.js')
  modal('Reading alerts…','<p>Processing locally</p>')
  dlg.onclose=()=>{if(!dlg.open){worker.terminate();dlg.onclose=null}}
  worker.onerror=()=>message('Import failed','Check your Android System WebView and file.')
  worker.onmessage=({data:x})=>{
    worker.terminate()
    if(x.error)return message('Import failed',x.error)
    pending={...x,imported:Date.now()}
    modal('Replace snapshot?',`<p>${x.events.length} alerts · ${x.ignored} other events · ${x.skipped} invalid rows · ${x.omitted} over limit</p><p>Existing alerts and reviews will be replaced.</p>${button('Replace and open','replace','btn primary')}${button('Cancel','close')}`)
  }
  worker.postMessage(file)
}
function navigate(){query='';filter=0;limit=30;render();scrollTo(0,0)}
window.onhashchange=navigate
