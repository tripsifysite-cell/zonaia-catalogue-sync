import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,resolve,basename} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
const here=fileURLToPath(new URL('.',import.meta.url))
for(const scenario of ['inventory-only','bootstrap','changed','ci-driver','transition-driver','transition-replay','editorial-status','unchanged','metadata-migration','metadata-missing','untrusted','source-failure','corrupt-roundtrip','upload-failure','storage-full']){
  test('bounded end-to-end simulation: '+scenario,()=>{
    const temp=mkdtempSync(join(tmpdir(),'catalogue-sync-test-')),traceFile=join(temp,'trace.json')
    try{
      const run=spawnSync(process.execPath,['--import',pathToFileURL(join(here,'integration-fixture.mjs')).href,'sync.mjs'],{cwd:here,encoding:'utf8',env:{...process.env,TEST_SCENARIO:scenario==='ci-driver'?'changed':scenario,CATALOGUE_PUBLICATION_DRIVER:scenario==='ci-driver'?'github-pages-ci':'',TEST_TRACE:traceFile},timeout:20000})
      assert.equal(run.error,undefined)
      const trace=JSON.parse(readFileSync(traceFile,'utf8'))
      const success=['inventory-only','bootstrap','changed','ci-driver','transition-driver','editorial-status','unchanged','metadata-migration'].includes(scenario)
      assert.equal(run.status,success?0:1,run.stderr)
      const puts=trace.filter(r=>r.host==='api.github.com'&&r.method==='PUT')
      const hooks=trace.filter(r=>r.host==='api.cloudflare.com')
      assert.equal(puts.length,scenario==='transition-driver'?2:['bootstrap','changed','ci-driver','editorial-status','metadata-migration'].includes(scenario)?1:0)
      assert.equal(hooks.length,['ci-driver','transition-driver'].includes(scenario)?0:puts.length)
      if(scenario==='transition-driver'){assert.equal(puts[0].historyCount,1);assert.equal(puts[1].historyCount,2);assert.ok(trace.indexOf(puts[0])<trace.findIndex(r=>r.path==='/auth/v1/token'))}
      if(scenario==='transition-replay')assert.equal(trace.filter(r=>r.path.includes('/storage/')).length,0)
      if(scenario==='ci-driver')assert.match(run.stdout,/snapshot-published-awaiting-pages-ci/)
      if(scenario==='unchanged')assert.equal(trace.filter(r=>r.path.includes('/storage/')).length,0)
      if(scenario==='changed'){
        const bodies=trace.filter(r=>r.path.startsWith('/rest/')&&!['id,updated_at','id,updated_at,status'].includes(r.select))
        assert.equal(bodies.length,1)
        assert.equal(bodies[0].path,'/rest/v1/ias')
      }
      if(scenario==='editorial-status'){
        const bodies=trace.filter(r=>r.path.startsWith('/rest/')&&!['id,updated_at','id,updated_at,status'].includes(r.select))
        assert.equal(bodies.length,1)
        assert.equal(bodies[0].path,'/rest/v1/blog_posts')
        assert.ok(bodies[0].select.includes('status'))
        assert.match(run.stdout,/"blog":1/)
      }
      if(scenario==='metadata-migration'){const bodies=trace.filter(r=>r.path.startsWith('/rest/')&&!['id,updated_at','id,updated_at,status'].includes(r.select));assert.equal(bodies.length,2);assert.deepEqual(bodies.map(r=>r.select),['id,slug,updated_at,price,license','id,slug,updated_at,license'])}
      if(scenario==='untrusted')assert.equal(trace.length,0)
      if(scenario==='inventory-only'){
        assert.match(run.stdout,/inventory-verified/)
        assert.equal(trace.some(r=>r.path.includes('/storage/')||r.host==='www.zonaia.com.ar'),false)
        assert.ok(trace.filter(r=>r.path.startsWith('/rest/')).every(r=>['id,updated_at','id,updated_at,status'].includes(r.select)))
      }
      assert.equal((run.stderr+run.stdout).includes('must not appear in logs'),false)
      assert.equal((run.stderr+run.stdout).includes('test-only'),false)
    }finally{
      if(dirname(resolve(temp))!==resolve(tmpdir())||!basename(temp).startsWith('catalogue-sync-test-'))throw Error('Unsafe temporary cleanup target')
      rmSync(temp,{recursive:true,force:true})
    }
  })
}
