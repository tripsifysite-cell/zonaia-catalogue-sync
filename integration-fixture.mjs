// Test-only fake network: no real credentials, private records or external calls.
import {tables,encodeSnapshot,digest,fingerprint} from './core.mjs'
import {writeFileSync} from 'node:fs'
import {transitionTicket,transitionReservation} from './ci-budget.mjs'
const scenario=process.env.TEST_SCENARIO
if(!scenario)throw Error('Fixture requires TEST_SCENARIO')
const trace=[]
process.env.GITHUB_REPOSITORY='tripsifysite-cell/zonaia-catalogue-sync'
process.env.GITHUB_REF=scenario==='untrusted'?'refs/heads/other':'refs/heads/main'
process.env.GITHUB_EVENT_NAME='workflow_dispatch'
process.env.GH_TOKEN='test-only'
process.env.SUPABASE_URL='https://abcdefghijklmnopqrst.supabase.co'
process.env.SUPABASE_ANON_KEY='test-only'
process.env.CATALOGUE_PUBLISHER_EMAIL='test@example.invalid'
process.env.CATALOGUE_PUBLISHER_PASSWORD='test-only'
process.env.PAGES_DEPLOY_HOOK='https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/1234-abcd'
process.env.BOOTSTRAP=['bootstrap','source-failure','corrupt-roundtrip','upload-failure','storage-full'].includes(scenario)?'true':'false'
process.env.INVENTORY_ONLY=scenario==='inventory-only'?'true':'false'
if(scenario.startsWith('transition-')){
 const RealDate=Date;globalThis.Date=class extends RealDate{constructor(...args){super(...(args.length?args:['2026-12-01T23:40:00Z']))}static now(){return new RealDate('2026-12-01T23:40:00Z').getTime()}};
 process.env.TRANSITION_TICKET=transitionTicket;process.env.CATALOGUE_PUBLICATION_DRIVER='github-pages-ci';
}
const timestamp='2026-10-15T00:00:00Z'
const row=(n)=>({id:n,slug:'sample-'+n,created_at:timestamp,updated_at:timestamp,...(n===1?{price:'Gratis',license:'MIT'}:n===2?{license:null}:{})})
const data={ias:[row(1)],prompts:[row(2)],blog:[{...row(3),status:'Publicado'}]}
if(scenario==='editorial-status')data.blog.push({...row(4),status:'Publicado'})
const baselineData=structuredClone(data)
if(['metadata-migration','metadata-missing'].includes(scenario)){for(const r of baselineData.ias){delete r.price;delete r.license}for(const r of baselineData.prompts)delete r.license}
const {snapshot,bytes}=encodeSnapshot(baselineData,timestamp)
if(scenario==='changed'||scenario.startsWith('transition-'))data.ias=[{...row(1),updated_at:'2026-10-16T00:00:00Z'}]
if(scenario==='editorial-status')data.blog[0].status='Borrador'
const inventory=Object.fromEntries(Object.entries(data).map(([k,rows])=>[k,rows.map(r=>({id:r.id,updated_at:r.updated_at,...(k==='blog'?{status:r.status}:{})}))]))
const prefix='v1/20261015-1234567890abcdef'
const manifest={version:1,sha256:digest(bytes),compressedBytes:bytes.length,chunks:[{path:prefix+'/part-0.bin.gz',bytes:bytes.length,sha256:digest(bytes)}]}
const objects=new Map([[prefix+'/manifest.json',Buffer.from(JSON.stringify(manifest))],[prefix+'/part-0.bin.gz',bytes]])
let state={version:1,metadataSchemaVersion:2,baseline:process.env.BOOTSTRAP!=='true',manifestPath:prefix+'/manifest.json',manifestSha256:digest(Buffer.from(JSON.stringify(manifest))),sourceFingerprint:scenario==='unchanged'?fingerprint(inventory):'0'.repeat(64),history:[]},revision='initial'
if(scenario.startsWith('transition-'))state.history=[{at:'2026-12-01T13:00:00Z',egressBytes:170000000}]
if(scenario==='transition-replay')state.transitionAuthorization=transitionReservation(state,process.env,new Date())
if(['metadata-migration','metadata-missing'].includes(scenario)){delete state.metadataSchemaVersion;state.sourceFingerprint=fingerprint(inventory)}
globalThis.fetch=async(input,options={})=>{
  const u=new URL(input),method=options.method||'GET'
  trace.push({host:u.hostname,path:u.pathname,method,select:u.searchParams.get('select')})
  const result=(value,status=200)=>new Response(typeof value==='string'?value:JSON.stringify(value),{status})
  if(u.hostname==='api.github.com'){
    if(method==='PUT'){state=JSON.parse(Buffer.from(JSON.parse(options.body).content,'base64').toString('utf8'));revision='next';trace[trace.length-1].historyCount=state.history.length;return result({commit:{sha:'next'}})}
    return result({sha:revision,content:Buffer.from(JSON.stringify(state)).toString('base64')})
  }
  if(u.hostname==='api.cloudflare.com')return result({success:true})
  if(u.hostname==='www.zonaia.com.ar')return result({manifestSha256:state.manifestSha256})
  if(u.pathname==='/auth/v1/token')return result({access_token:'test-only',user:{app_metadata:{purpose:'zonaia_snapshot_publisher'}}})
  if(u.pathname.startsWith('/rest/v1/')){
    const config=Object.values(tables).find(t=>u.pathname.endsWith('/'+t.table)),name=Object.keys(tables).find(k=>tables[k]===config)
    if(!name)throw Error('Unexpected fixture table')
    if(['id,updated_at','id,updated_at,status'].includes(u.searchParams.get('select')))return result(u.searchParams.get('id')==='gt.0'?inventory[name]:[])
    if(scenario==='source-failure')return result({message:'must not appear in logs'},500)
    if(scenario==='metadata-missing'&&u.searchParams.get('select')==='id,slug,updated_at,price,license')return result(data[name].map(({license,...r})=>r))
    const requested=u.searchParams.get('id')
    return result(requested?.startsWith('in.(')?data[name].filter(r=>requested.slice(4,-1).split(',').includes(String(r.id))):data[name])
  }
  if(u.pathname.includes('/object/list/')){
    const body=JSON.parse(options.body)
    return result(body.prefix==='v1'?[{name:'access-check.txt',id:'test',metadata:{size:scenario==='storage-full'?500000000:10}}]:[])
  }
  if(u.pathname.includes('/object/authenticated/')){
    const path=u.pathname.split('/zonaia-build-snapshots/')[1],value=objects.get(path)
    if(!value)return result('not found',404)
    if(scenario==='corrupt-roundtrip'&&!path.startsWith(prefix))return new Response('corrupt')
    return new Response(value)
  }
  if(u.pathname.includes('/object/zonaia-build-snapshots/')){
    if(scenario==='upload-failure')return result('denied',403)
    const path=u.pathname.split('/zonaia-build-snapshots/')[1]
    if(objects.has(path))return result('duplicate',409)
    objects.set(path,Buffer.from(options.body));return result({Key:path})
  }
  throw Error('Unmocked network request')
}
process.on('exit',()=>writeFileSync(process.env.TEST_TRACE,JSON.stringify(trace)))
