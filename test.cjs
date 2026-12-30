const fs=require('fs'),vm=require('vm'),assert=require('assert')
let store={},alarm=0,msg,count=0,ip='192.0.2.1',failed=false
const event={addListener(){}}
const chrome={storage:{local:{get:async()=>({...store}),set:async x=>Object.assign(store,x),remove:async keys=>keys.forEach(k=>delete store[k])}},runtime:{onStartup:event,onInstalled:event,onMessage:{addListener:f=>msg=f}},alarms:{onAlarm:event,create:async(k,v)=>alarm=v.periodInMinutes,clear:async()=>alarm=0},notifications:{create:async()=>count++},action:{setBadgeText:async()=>{},setBadgeBackgroundColor:async()=>{}}}
const ctx=vm.createContext({chrome,AbortSignal,importScripts(){},fetch:async(url,opts)=>{
 assert.equal(opts.credentials,'omit')
 if(failed)throw Error()
 return {ok:true,json:async()=>({success:true,ip:url.includes('api6')?'2001:db8::1':ip,country_code:'US'}),text:async()=>'ip='+ip+'\ncolo=LAX'}
}})
for(const f of ['core.js','worker.js'])vm.runInContext(fs.readFileSync(f,'utf8'),ctx)
const send=(op,cfg)=>new Promise(r=>msg({op,cfg},null,r)).then(x=>assert(x))
;(async()=>{
 assert.equal(ctx.normalize({geo:'US · LA'}).country,'US')
 assert.equal(ctx.stats([null,null]).avg,null)
 assert.equal(ctx.stats([1,3,null,5]).jitter,2)
 await send('save',{watch:true,minutes:15,limit:30,region:'US'})
 assert.equal(alarm,15)
 await send('scan');assert.equal(count,0)
 ip='192.0.2.2';await send('scan');assert.equal(count,1)
 failed=true;await send('scan');await send('scan');assert.equal(count,2)
 assert.equal(store.last.ip,ip)
 failed=false;await send('scan');assert.equal(count,2)
 await send('save',{watch:false,limit:30});assert.equal(alarm,0)
 await Promise.all(Array.from({length:32},()=>send('scan')))
 assert.equal(store.rows.length,30)
 await send('clear');assert(!store.rows&&!store.last)
 console.log('passed')
})()
