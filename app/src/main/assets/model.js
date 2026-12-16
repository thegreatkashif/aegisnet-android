'use strict'
function parseEve(text){
  const events=[]
  let skipped=0, ignored=0, omitted=0
  for(const line of text.split('\n')){
    if(!line.trim())continue
    try{
      const x=JSON.parse(line)
      if(x.event_type!=='alert'){ignored++;continue}
      const {src_ip:src,dest_ip:dst,alert,timestamp}=x
      if(![src,dst].every(s=>typeof s==='string' && /^[a-fA-F0-9:.]{2,45}$/.test(s)) ||
         typeof alert?.signature!=='string'||!alert.signature.trim()||
         typeof timestamp!=='string'||!Number.isFinite(Date.parse(timestamp)))throw Error()
      if(events.length>=2000){omitted++;continue}
      events.push({src,dst,time:Date.parse(timestamp),name:alert.signature.slice(0,140),
        level:[1,2,3].includes(alert.severity)?alert.severity:4,
        proto:String(x.proto||'Unknown').slice(0,12),port:Number(x.dest_port)||0})
    }catch{skipped++}
  }
  if(!events.length)throw Error('No usable Suricata alerts. Choose newline-delimited EVE JSON with timestamps and both addresses.')
  events.sort((a,b)=>b.time-a.time)
  return {events,skipped,ignored,omitted}
}
function correlate(events){
  const latest=new Map(),cases=[]
  for(const e of events){
    const key=JSON.stringify([e.src,e.dst,e.name])
    let c=latest.get(key)
    if(!c||c.time-e.time>300000){
      c={...e,id:cases.length,items:[]}
      cases.push(c)
      latest.set(key,c)
    }
    c.items.push(e)
    c.level=Math.min(c.level,e.level)
  }
  return cases
}
if(typeof module!=='undefined')module.exports={parseEve,correlate}
if(typeof WorkerGlobalScope!=='undefined' && self instanceof WorkerGlobalScope){
  self.onmessage=async ({data:file})=>{
    try{
      if(file.size>8388608)throw Error('Choose a file up to 8 MiB.')
      self.postMessage(parseEve(await file.text()))
    }catch(e){self.postMessage({error:e.message})}
  }
}
