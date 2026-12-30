const $=id=>document.getElementById(id)
const put=(id,s)=>$(id).textContent=s
const all=s=>Array.from(document.querySelectorAll(s))
const fmt=t=>new Date(t).toLocaleString()
let masked=true,rows=[],quality=[]
function address(ip){return ip?(masked?'•••• '+(ip.includes(':')?'IPv6':'IPv4'):ip):'未获取'}
function list(id,values){
 $(id).replaceChildren(...values.map(s=>{const d=document.createElement('div');d.textContent=s;return d}))
}
function action(id,fn){
 $(id).onclick=async()=>{
 const b=$(id),old=b.textContent
 b.disabled=true;b.textContent='处理中…';put('msg','')
 try{await fn()}catch(e){put('msg','未完成 · '+e.message)}
 finally{b.disabled=false;b.textContent=old}
 }
}
async function send(op,cfg){
 if(!await chrome.runtime.sendMessage({op,cfg}))throw Error('请检查插件权限')
}
all('nav button').forEach((b,i)=>b.onclick=()=>{
 all('main').forEach((m,j)=>m.hidden=i!==j)
 all('nav button').forEach(t=>t.classList.toggle('active',t===b))
 put('msg','')
})
all('nav button')[0].click()
$('wide').onclick=()=>chrome.runtime.openOptionsPage()
function historyView(){
 const q=$('filter').value.trim().toLowerCase()
 const matches=rows.filter(x=>[x.label,x.country,x.city].join(' ').toLowerCase().includes(q))
 put('summary',matches.length+' 次 · 主查询失败 '+matches.filter(x=>!x.ip).length+' 次')
 list('history',matches.map(x=>[fmt(x.time),x.label,x.country,x.city,address(x.ip),x.notes.join(' / ')].join('  ')))
 const groups=new Map()
 for(const r of quality){
 const k=r.label||'未命名'
 if(!groups.has(k))groups.set(k,[])
 groups.get(k).push(r)
 }
 list('compare',groups.size?[...groups].map(([k,v])=>{
 const a=v.map(x=>x.avg).filter(Number.isFinite)
 return k+' · '+v.length+' 轮 · 轮均耗时 '+(a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length)+' ms':'未知')+' · 平均失败率 '+Math.round(v.reduce((s,x)=>s+x.fail,0)/v.length)+'%'
 }):['在线路页完成测试后显示'])
}
$('filter').oninput=historyView
function draw(){
 historyView()
 const x=rows[0]
 put('mask',masked?'显示地址':'隐藏地址')
 put('state',x?fmt(x.time)+' · '+(x.label||'未命名'):'等待检测')
 put('location',!x?'从当前线路开始':x.ip?[x.country,x.city].join(' '):'主出口查询失败')
 put('addr',x?address(x.ip):'后台监测默认关闭')
 put('notes',x?x.notes.join(' / '):'')
 list('details',x?['IPv4 · '+address(x.v4),'IPv6 · '+address(x.v6),'Cloudflare · '+address(x.cf),'边缘节点 · '+(x.edge||'—')+'   '+x.tls+'   '+x.http,'运营商 · '+(x.org||'未知'),'ASN · '+(x.asn||'未知'),classify(x.org),'出口时区 · '+(x.zone||'未知')]:['尚无出口记录'])
}
async function load(init=false){
 const data=await db.get(null)
 rows=(data.rows||[]).map(normalize);quality=data.quality||[]
 if(init){
 const c={...defaults,...data.cfg}
 $('watch').checked=c.watch
 for(const k of ['region','label','minutes','limit'])$(k).value=c[k]
 }
 draw()
}
chrome.storage.onChanged.addListener(()=>load())
load(true)
$('mask').onclick=()=>{masked=!masked;put('ice','');draw()}
action('scan',()=>send('scan'))
action('save',async()=>{
 const region=$('region').value.trim().toUpperCase()
 if(region&&!/^[A-Z]{2}$/.test(region))throw Error('请输入两位国家代码')
 await send('save',{region,label:$('label').value.trim(),watch:$('watch').checked,minutes:+$('minutes').value,limit:+$('limit').value})
 put('msg','设置已保存，下次检测生效')
})
action('clear',async()=>{if(confirm('清空出口和测速记录？')){await send('clear');put('ice','');put('result','')}})
action('export',async()=>{
 const data={history:rows.map(({time,country,notes})=>({time,country,notes})),quality:quality.map(({time,avg,p95,jitter,fail})=>({time,avg,p95,jitter,fail}))}
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='NetCheck-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
})
const hosts=['chatgpt.com','claude.ai','gemini.google.com','github.com','www.google.com','www.youtube.com','x.com','chat.deepseek.com']
hosts.forEach((h,i)=>{
 const label=document.createElement('label'),box=document.createElement('input')
 box.type='checkbox';box.value=h;box.checked=i<4;label.append(box,h);$('sites').append(label)
})
const link=navigator.connection
list('local',['浏览器报告 · '+(navigator.onLine?'在线':'离线'),'本机时区 · '+Intl.DateTimeFormat().resolvedOptions().timeZone,'浏览器估算 · '+(link?.effectiveType||'未知')+' / '+(link?.downlink??'—')+' Mbps'])
async function probe(h){
 const t=performance.now()
 try{
 if(h)await fetch('https://'+h+'/',{mode:'no-cors',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)})
 else await request('https://www.cloudflare.com/cdn-cgi/trace',{},'text')
 return Math.round(performance.now()-t)
 }catch{return null}
}
action('test',async()=>{
 const label=(await db.get('cfg')).cfg?.label||''
 const sites=all('#sites input:checked').map(b=>b.value)
 const responses=Promise.all(sites.map(async h=>h+'   '+((await probe(h))??'失败') ))
 const a=[]
 for(let i=0;i<8;i++){put('result','Cloudflare  '+(i+1)+'/8');a.push(await probe())}
 const s=stats(a)
 const lines=await responses
 put('result',['站点响应（ms）',...lines,'Cloudflare · '+a.map(x=>x??'×').join(' / '),'平均 '+(s.avg??'—')+' ms · P95 '+(s.p95??'—')+' ms','波动 '+(s.jitter??'—')+' ms · 失败 '+s.fail+'%'].join('\n'))
 await db.set({quality:[{time:Date.now(),label,...s},...(await db.get('quality')).quality||[]].slice(0,30)})
})
action('speed',async()=>{
 const t=performance.now(),b=await request('https://speed.cloudflare.com/__down?bytes=5000000',{},'arrayBuffer')
 if(b.byteLength!==5000000)throw Error('响应大小异常')
 put('mb',(b.byteLength*8/(performance.now()-t)/1000).toFixed(2)+' Mbps · 单次下载')
})
action('dns',async()=>{
 const domain=$('domain').value.trim()
 if(!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain))throw Error('请输入英文域名，不含协议和路径')
 const type=$('type').value
 put('answers','查询中…')
 put('answers',(await Promise.all(['dns.google/resolve','cloudflare-dns.com/dns-query'].map(async h=>{
 try{
 const r=await request('https://'+h+'?name='+domain+'&type='+type,{headers:{accept:'application/dns-json'}})
 return h.split('/')[0]+' · '+(r.Answer?.filter(x=>x.type===(type==='A'?1:28)).map(x=>x.data).join(', ')||'无记录，状态 '+r.Status)
 }catch{return h+' 查询失败'}
 }))).join('\n'))
})
action('rtc',async()=>{
 const pc=new RTCPeerConnection({iceServers:[{urls:'stun:stun.l.google.com:19302'}]})
 const candidates=new Set(),x=rows[0]
 put('ice','采集中…')
 try{
 const done=new Promise(resolve=>{
 setTimeout(resolve,6500)
 pc.onicecandidate=({candidate:c})=>{
 if(!c)return resolve()
 if(c.type==='srflx'&&c.address)candidates.add(c.address)
 }
 })
 pc.createDataChannel('probe')
 await pc.setLocalDescription(await pc.createOffer())
 await done
 put('ice',[...candidates].map(ip=>{
 const ips=[x?.ip,x?.cf,x?.v4,x?.v6].filter(y=>y&&y.includes(':')===ip.includes(':'))
 return address(ip)+' · '+(!ips.length?'没有同协议基线':ips.includes(ip)?'与已测出口一致':'与已测出口不同，请复核分流')
 }).join('\n')||'未获得公网映射候选')
 }finally{pc.close()}
})
