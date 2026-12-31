import { personalDocument,type PersonalDocument } from './document'

export type PersonalHead={revision:number;document:PersonalDocument}
type Operation={id:string;expectedRevision:number;kind:'replace'|'import';document:PersonalDocument;localBefore?:string}
type ReceiptResult=PersonalHead&{receipt:{id:string;revision:number;status:'CONFIRMED'}}
export type SyncStatus='loading'|'saved'|'pending'|'uncertain'|'conflict'|'signed-out'
export type PersonalSyncPorts={
  actor:string
  read():PersonalDocument
  install(document:PersonalDocument):void
  request<T>(method:'GET'|'POST',path:string,body?:unknown):Promise<T>
  outbox:{read():string|null;write(value:string):void;clear():void}
  acknowledged:{read():string|null;write(value:string):void}
  status(value:SyncStatus):void
  uuid():string
}
export function createPersonalSync(p:PersonalSyncPorts){
  let revision=0,ack='',pending:Operation|undefined,busy=false,blocked=false
  const save=()=>{if(pending)p.outbox.write(JSON.stringify({owner:p.actor,operation:pending}))}
  function remember(){p.acknowledged.write(JSON.stringify({owner:p.actor,revision,serialized:ack}))}
  function apply(head:PersonalHead){p.install(personalDocument(head.document));revision=head.revision;ack=JSON.stringify(p.read());remember();p.status('saved')}
  async function confirm(result:ReceiptResult){
    if(!pending||result.receipt.id!==pending.id||result.receipt.status!=='CONFIRMED')throw Error('RECEIPT_MISMATCH')
    const changed=JSON.stringify(p.read())!==(pending.localBefore??JSON.stringify(pending.document))
    if(changed&&(pending.kind==='import'||result.revision!==result.receipt.revision)){blocked=true;p.status('conflict');return false}
    const sent=pending.document;pending=undefined;p.outbox.clear();revision=result.revision
    if(!changed)apply(result);else{ack=JSON.stringify(sent);remember();p.status('pending')}
    return true
  }
  async function observe(){
    if(!pending)return true
    const receipt=await p.request<{status:string;id?:string;revision?:number}>('GET',`/api/account/workspace/operations/${pending.id}`)
    if(receipt.status!=='CONFIRMED'){p.status('uncertain');return false}
    const head=await p.request<PersonalHead>('GET','/api/account/workspace')
    return confirm({...head,receipt:{id:receipt.id!,revision:receipt.revision!,status:'CONFIRMED'}})
  }
  async function flush(retryUnconfirmed=false){
    if(busy||blocked)return false
    busy=true
    try{
      if(pending){const confirmed=await observe();if(confirmed)return true;if(!retryUnconfirmed)return false}
      if(!pending){const document=personalDocument(p.read());if(JSON.stringify(document)===ack){p.status('saved');return true}pending={id:p.uuid(),expectedRevision:revision,kind:'replace',document,localBefore:JSON.stringify(document)};save()}
      p.status('pending')
      try{return await confirm(await p.request<ReceiptResult>('POST','/api/account/workspace',pending))}
      catch(error){if((error as {code?:string}).code==='REVISION_CONFLICT'){blocked=true;p.status('conflict');return false}try{return await observe()}catch{p.status('uncertain');return false}}
    }catch{p.status('uncertain');return false}finally{busy=false;if(!pending&&!blocked&&ack&&JSON.stringify(p.read())!==ack)queueMicrotask(()=>void flush())}
  }
  return {
    async start(){p.status('loading');const raw=p.outbox.read();if(raw){try{const old=JSON.parse(raw);if(old.owner!==p.actor)throw Error('OUTBOX_OWNER_MISMATCH');pending={...old.operation,document:personalDocument(old.operation.document)};revision=pending!.expectedRevision;return await observe()}catch{p.status('uncertain');return false}}
      const head=await p.request<PersonalHead>('GET','/api/account/workspace'),oldAck=p.acknowledged.read()
      if(oldAck){const prior=JSON.parse(oldAck);if(prior.owner!==p.actor)throw Error('ACK_OWNER_MISMATCH');revision=prior.revision;ack=prior.serialized
        if(JSON.stringify(p.read())!==ack){if(head.revision!==revision){blocked=true;p.status('conflict');return false}return flush()}}
      if(!oldAck){const local=p.read(),hasCollections=local.favorites.GAME.length+local.favorites.REAL.length+local.workspace.lists.length+local.workspace.squads.length+local.workspace.searches.length+local.comparisons.length>0;if(hasCollections&&JSON.stringify(local)!==JSON.stringify(head.document)){revision=head.revision;blocked=true;p.status('conflict');return false}}
      apply(head);return true},
    flush,
    async refresh(){if(busy||blocked||pending||JSON.stringify(p.read())!==ack)return false;apply(await p.request<PersonalHead>('GET','/api/account/workspace'));return true},
    async import(document:PersonalDocument){if(busy||pending||blocked)return false;busy=true;try{pending={id:p.uuid(),expectedRevision:revision,kind:'import',document:personalDocument(document),localBefore:JSON.stringify(p.read())};save();p.status('pending');try{return await confirm(await p.request<ReceiptResult>('POST','/api/account/workspace',pending))}catch{try{return await observe()}catch{p.status('uncertain');return false}}}finally{busy=false}},
    async resolveConflict(mode:'account'|'merge'){
      if(!blocked)return false
      const local=personalDocument(p.read()),head=await p.request<PersonalHead>('GET','/api/account/workspace')
      // A local conflict copy stays in the account-scoped outbox until an explicit choice.
      p.outbox.write(JSON.stringify({owner:p.actor,conflictBackup:local,previous:pending}))
      pending=undefined;blocked=false;apply(head)
      if(mode==='merge')return this.import(local)
      p.outbox.clear();return true
    },
    get revision(){return revision},get pending(){return !!pending},
  }
}
