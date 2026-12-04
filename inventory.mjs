import {id,validateInventory} from './core.mjs'

// Only metadata GETs are replayable. Share two extra attempts across ALL tables;
// the caller still accounts every request and every byte, including failed reads.
export async function collectInventory({tables,request,base,headers,onBytes=()=>{},onPage=()=>{},wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}) {
  const all={};let retries=0
  for(const [name,config] of Object.entries(tables)){
    const rows=[];let after='0',pageNumber=0
    while(true){
      pageNumber++;onPage({table:name,page:pageNumber,rows:rows.length})
      const params=new URLSearchParams({select:name==='blog'?'id,updated_at,status':'id,updated_at',order:'id.asc',limit:'1000',id:`gt.${after}`})
      let bytes
      while(true){
        try{bytes=await request(`${base}/rest/v1/${config.table}?${params}`,{headers},1000000);break}
        catch(error){
          const network=error instanceof TypeError&&['fetch failed','terminated'].includes(error.message)||['TimeoutError','AbortError'].includes(error.name)
          const code=network?'INVENTORY_NETWORK':error.message
          const transient=network||/^HTTP_(408|429|500|502|503|504)$/.test(code)
          if(!transient||retries>=2)throw Error(/^[A-Z0-9_]+$/.test(code)?code:'INVENTORY_READ_FAILURE')
          retries++;await wait(500*retries)
        }
      }
      onBytes(bytes.length)
      let page
      try{page=JSON.parse(bytes)}catch{throw Error('INVENTORY_INVALID_JSON')}
      if(!Array.isArray(page)||page.length>1000)throw Error('INVENTORY_RESPONSE')
      if(!page.length)break
      for(const row of page){
        let key;try{key=id(row?.id)}catch{throw Error('INVENTORY_INVALID_ID')}
        if(BigInt(key)<=BigInt(after))throw Error('INVENTORY_PROGRESS')
        after=key;rows.push(row)
      }
      if(rows.length>=config.max)throw Error('ROW_BUDGET')
    }
    try{all[name]=validateInventory(rows,config.max)}catch{throw Error('INVENTORY_INVALID_ORDER_DATE_OR_SIZE')}
  }
  return all
}
