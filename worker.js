importScripts('core.js')
async function config(){return {...defaults,...(await db.get('cfg')).cfg}}
async function schedule(){
 const c=await config()
 if(c.watch)await chrome.alarms.create('monitor',{periodInMinutes:c.minutes})
 else await chrome.alarms.clear('monitor')
}
async function scan(){
 const c=await config()
 const [a,b,d,t]=await Promise.all(['ipwho.is/','api.ipify.org?format=json','api6.ipify.org?format=json','www.cloudflare.com/cdn-cgi/trace'].map((h,i)=>request('https://'+h,{},i===3?'text':'json').catch(()=>null)))
 const info=a?.success?a:{}, org=[info.connection?.isp,info.connection?.org].filter(Boolean).join(' / ')
 const trace=Object.fromEntries((t||'').split('\n').map(l=>l.split('=')))
 const x={time:Date.now(),label:c.label,ip:info.ip||'',country:info.country_code||'',city:info.city||'',org,asn:info.connection?.asn||'',zone:info.timezone?.id||'',v4:b?.ip||'',v6:d?.ip?.includes(':')?d.ip:'',cf:trace.ip||'',edge:trace.colo||'',tls:trace.tls||'',http:trace.http||''}
 const {last={},rows=[]}=await db.get(null)
 x.notes=assess(x,last,c.region)
 const next={...last}
 for(const k of ['ip','country','v4','v6'])if(x[k])next[k]=x[k]
 await db.set({rows:[x,...rows].slice(0,c.limit),last:next})
 const warn=x.notes.filter(n=>!n.includes('不同协议'))
 await chrome.action.setBadgeBackgroundColor({color:warn.length?'#b43c35':'#6050c5'})
 await chrome.action.setBadgeText({text:!x.ip?'?':warn.length?'!':x.country||'OK'})
 if(c.watch&&warn.length&&(warn.join()!==rows[0]?.notes?.filter(n=>!n.includes('不同协议')).join()||warn.some(n=>n.includes('变化'))))
 await chrome.notifications.create({type:'basic',iconUrl:'icon.png',title:'白龙 · '+(x.country||'未知地区'),message:warn.join(' / ')}).catch(()=>{})
}
let q=Promise.resolve()
function run(f){q=q.catch(()=>{}).then(f);return q}
chrome.runtime.onStartup.addListener(schedule)
chrome.runtime.onInstalled.addListener(schedule)
chrome.alarms.onAlarm.addListener(a=>{if(a.name==='monitor')run(async()=>{if((await config()).watch)await scan()})})
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 run(async()=>{
 if(m.op==='scan')await scan()
 if(m.op==='save'){
 const {rows=[]}=await db.get('rows')
 await db.set({cfg:m.cfg,rows:rows.slice(0,m.cfg.limit)})
 await schedule()
 }
 if(m.op==='clear'){await db.remove(['last','rows','quality','watch']);await chrome.action.setBadgeText({text:''})}
 }).then(()=>reply(true),()=>reply(false))
 return true
})
