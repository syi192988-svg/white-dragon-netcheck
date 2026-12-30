const db=chrome.storage.local
const defaults={watch:false,minutes:5,region:'',limit:120,label:'',mask:true}
async function request(url,opts={},mode='json'){
 const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000),...opts})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r[mode]()
}
function classify(org){
 if(/amazon|cloudflare|digitalocean|hetzner|vultr|linode|ovh|hosting|datacenter|data center|google cloud|microsoft corporation|aliyun|alibaba cloud/i.test(org))return '疑似云服务或机房 · 中等置信'
 if(/mobile|wireless|cellular|vodafone/i.test(org))return '可能为移动运营商 · 低置信'
 if(/telecom|unicom|comcast|broadband|fiber|charter|at&t/i.test(org))return '可能为宽带运营商 · 低置信'
 return '网络类型未知'
}
function assess(x,old,region){
 const notes=[]
 if(x.ip&&old?.ip&&x.ip!==old.ip)notes.push('主出口变化')
 if(x.country&&old?.country&&x.country!==old.country)notes.push('地区变化')
 if(region&&x.country&&region!==x.country)notes.push('偏离预期地区')
 if(x.v4&&old?.v4&&x.v4!==old.v4)notes.push('IPv4 变化')
 if(x.v6&&old?.v6&&x.v6!==old.v6)notes.push('IPv6 变化')
 if(x.cf&&x.ip&&x.cf!==x.ip)notes.push(x.cf.includes(':')===x.ip.includes(':')?'同协议出口不一致':'不同站点使用不同协议')
 if(!x.ip)notes.push('主查询失败')
 return notes
}
function stats(a){
 const b=a.filter(Number.isFinite),s=b.slice().sort((x,y)=>x-y)
 const mean=v=>Math.round(v.reduce((x,y)=>x+y,0)/v.length)
 return {avg:b.length?mean(b):null,p95:s[Math.ceil(.95*s.length)-1]??null,jitter:b.length>1?mean(b.slice(1).map((x,i)=>Math.abs(x-b[i]))):null,fail:Math.round(100*(1-b.length/a.length))}
}
function normalize(x){
 return {label:'',city:'',org:'',tls:'',http:'',country:x.geo?.split(' · ')[0]||'',notes:x.change?['主出口变化']:[],...x}
}
