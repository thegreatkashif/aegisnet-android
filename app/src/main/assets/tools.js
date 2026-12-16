'use strict'
function toolsPage(){
  return `<h1>Tools</h1><div class="hero"><label>${data.demo?'Demo':data.live?'Monitor':'Local snapshot'}</label><h2>${data.events.length} alerts · ${hosts.size} addresses</h2>
  <small>Latest event · ${new Date(data.events[0].time).toLocaleString()}</small>
  <small>${data.demo?'Synthetic data': 'Imported '+(data.imported?new Date(data.imported).toLocaleString():'previously')}</small></div>
  <h2>Investigate</h2><div class="grid">${button('Network map','map')}${button('Analytics','charts')}${button('Pinned','pinned')}${button('Report','report')}</div>
  <h2>Data sources</h2>${button(session?'Monitor controls':'Live monitoring','live','btn primary')}${button('Import EVE JSON','import','btn primary')}${button('Fetch HTTPS snapshot','feed')}
  <p>Live updates run while the app is open. The backend keeps collecting when you leave.</p>
  <h2>Display</h2>${['compact','dim'].map((k,i)=>button(['Compact cards','Black background'][i]+' · '+(document.body.classList.contains(k)?'On':'Off'),'toggle:'+k)).join('')}
  ${button('Clear data and reset demo','reset')}<small>AegisNet Android · 0.3</small>`
}
function network(){
  const nodes=[...hosts].sort((a,b)=>b[1].length-a[1].length).slice(0,10)
  const point=i=>[150+117*Math.sin(i*2*Math.PI/nodes.length),150-117*Math.cos(i*2*Math.PI/nodes.length)]
  const edges=new Set()
  for(const c of cases){
    const a=nodes.findIndex(x=>x[0]===c.src),b=nodes.findIndex(x=>x[0]===c.dst)
    if(a<0||b<0||a===b)continue
    const [x,y]=point(Math.min(a,b)),[u,v]=point(Math.max(a,b))
    edges.add(`<line x1="${x}" y1="${y}" x2="${u}" y2="${v}"/>`)
  }
  modal('Network map',`<p>Up to 10 busiest addresses. Lines connect endpoints seen together in alerts. They do not establish reachability.</p>
  <svg viewBox="0 0 300 300" class="map">${[...edges].join('')}${nodes.map(([ip],i)=>{
    const [x,y]=point(i)
    return `<g data-act="host:${ip}"><circle cx="${x}" cy="${y}" r="22"/><text x="${x}" y="${y+4}">${i+1}</text></g>`
  }).join('')}</svg>${nodes.map(([ip,cs],i)=>button('<div>'+(i+1)+' · '+esc(data.alias?.[ip]||ip)+' · '+esc(data.zones?.[ip]||'Unassigned')+'<small>'+ip+' · '+cs.length+' incidents</small></div>','host:'+ip,'card')).join('')}`)
}
function charts(){
  const bins=Array(12).fill(0),counts=new Map()
  for(const e of data.events){
    const n=Math.floor((data.events[0].time-e.time)/300000)
    if(n<12)bins[11-n]++
    counts.set(e.proto,(counts.get(e.proto)||0)+1)
  }
  const peak=Math.max(...bins)
  modal('Analytics',`<h2>Alerts over one hour</h2><div class="bars">${bins.map(n=>`<svg viewBox="0 0 20 70" preserveAspectRatio="none"><rect width="20" y="${70-n/peak*70}" height="${n/peak*70}"/></svg>`).join('')}</div>
  <p>Five-minute intervals ending at ${stamp(data.events[0].time)} · Peak ${peak}</p>
  <h2>Incidents by severity</h2>${levels.slice(1).map((s,i)=>`<article class="row s${i+1}"><b>${s}</b>${cases.filter(c=>c.level===i+1).length}</article>`).join('')}
  <h2>Top protocols</h2>${[...counts].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([p,n])=>`<article class="row"><b>${esc(p)}</b>${n} alerts</article>`).join('')}
  <h2>Review progress</h2><p>${cases.length-open.length} resolved · ${open.length} unresolved · ${high.length} high priority</p>`)
}
function report(){
  const summary=['AEGISNET / '+(data.demo?'DEMO':data.sample?'SAMPLE':data.live?'MONITOR':'SNAPSHOT'),new Date().toISOString(),
    data.events.length+' alerts · '+hosts.size+' addresses · '+cases.length+' incidents',
    open.length+' unresolved · '+high.length+' high severity unresolved',
    'Latest event '+new Date(data.events[0].time).toISOString(),
    ...levels.slice(1).map((s,i)=>s+' severity: '+cases.filter(c=>c.level===i+1).length),
    'Notes, addresses, names and signatures omitted.'].join('\n')
  modal('Summary report','<pre>'+esc(summary)+'</pre>'+button('Copy summary','copy','btn primary')+'<p id="result" role="status"></p>')
}
let request
async function fetchSnapshot(){
  const field=$('#url'),token=$('#token').value.trim()
  let url
  try{
    url=new URL(field.value)
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/snapshot'||token.length<32)throw Error()
  }catch{return $('#result').textContent='Use https://host:port/snapshot and a token of at least 32 characters.'}
  const ctrl=new AbortController()
  request=ctrl
  const timeout=setTimeout(()=>ctrl.abort(),15000)
  $('#result').textContent='Fetching…'
  $('#get').disabled=true
  try{
    const res=await feedRequest(url,{headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:ctrl.signal})
    if(!res.ok)throw Error()
    const reader=res.body.getReader(),chunks=[]
    let total=0
    while(true){
      const {value,done}=await reader.read()
      if(done)break
      total+=value.byteLength
      if(total>8388608){ctrl.abort();throw Error()}
      chunks.push(value)
    }
    if(request!==ctrl||!dlg.open)return
    $('#token').value=''
    importFile(new Blob(chunks))
  }catch{
    if(request===ctrl&&$('#result')){
      $('#result').textContent='Fetch failed. Check server, TLS certificate, token and 8 MiB limit.'
      $('#get').disabled=false
    }
  }finally{clearTimeout(timeout)}
}
dlg.addEventListener('close',()=>{if(!dlg.open){request?.abort();request=null;pending=null;dlg.replaceChildren()}})
document.addEventListener('change',e=>{if(e.target.id==='sort'){sort=e.target.value;list()}})
document.addEventListener('click',async e=>{
  const action=e.target.closest('[data-act]')?.dataset.act||''
  const arg=action.slice(action.indexOf(':')+1)
  switch(action.split(':')[0]){
    case 'map':network();break
    case 'charts':charts();break
    case 'report':report();break
    case 'copy':{
      const output=$('#result')
      try{await navigator.clipboard.writeText($('pre').innerText);output.textContent='Copied'}
      catch{output.textContent='Select the text above to copy it manually.'}
      break
    }
    case 'feed':modal('Read-only feed','<p>Enter your trusted lab endpoint. The access token is sent only to that HTTPS endpoint and is not saved by the app.</p><input type="url" id="url" autocomplete="off" aria-label="Endpoint" placeholder="https://lab.example/snapshot"><input id="token" type="password" autocomplete="off" aria-label="Access token" placeholder="Access token"><button class="btn primary" id="get" data-act="get">Fetch snapshot</button><p id="result" role="status"></p>');break
    case 'get':fetchSnapshot();break
    case 'pinned':filter=7;query='';limit=30;history.pushState(null,'','#1');render();scrollTo(0,0);break
    case 'toggle':localStorage.setItem(arg,String(document.body.classList.toggle(arg)));render();break
    case 'alias':if(save({...data,zones:{...data.zones,[arg]:$('#zone').value},alias:{...data.alias,[arg]:$('#alias').value.trim()}}))render();break
    case 'pin':{
      if(save({...data,pins:{...data.pins,[arg]:!data.pins?.[arg]}})){
        e.target.textContent=data.pins[arg]?'★ Unpin incident':'☆ Pin incident'
        if(page===1)list()
      }
      break
    }
  }
})
for(const key of ['compact','dim'])document.body.classList.toggle(key,localStorage.getItem(key)==='true')

