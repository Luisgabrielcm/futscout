import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {createPersonalSync,type PersonalHead,type SyncStatus} from '../../../lib/accounts/clientSync'
import {emptyPersonalDocument,type PersonalDocument} from '../../../lib/accounts/document'

function harness(){
 let local=emptyPersonalDocument(),head:PersonalHead={revision:0,document:emptyPersonalDocument()},box:string|null=null,ack:string|null=null,status:SyncStatus='loading',post=0,lose=false
 const receipts=new Map<string,{id:string;revision:number;status:'CONFIRMED'}>()
 const sync=createPersonalSync({actor:'user-a',read:()=>structuredClone(local),install:doc=>{local=structuredClone(doc)},outbox:{read:()=>box,write:x=>{box=x},clear:()=>{box=null}},acknowledged:{read:()=>ack,write:x=>{ack=x}},status:x=>{status=x},uuid:randomUUID,
  request:async<T>(method:'GET'|'POST',path:string,body?:unknown):Promise<T>=>{
   if(method==='GET'){if(path.includes('/operations/'))return (receipts.get(path.split('/').at(-1)!)??{status:'NOT_FOUND'}) as T;return structuredClone(head) as T}
   post++;const op=body as {id:string;expectedRevision:number;document:PersonalDocument};if(op.expectedRevision!==head.revision)throw Object.assign(Error(),{code:'REVISION_CONFLICT'});head={revision:head.revision+1,document:structuredClone(op.document)};const receipt={id:op.id,revision:head.revision,status:'CONFIRMED' as const};receipts.set(op.id,receipt);if(lose){lose=false;throw Error('LOST_RESPONSE')}return {...structuredClone(head),receipt} as T
  }})
 return {sync,setLocal:(doc:PersonalDocument)=>{local=doc},get local(){return local},get head(){return head},get post(){return post},get status(){return status},get box(){return box},lose:()=>{lose=true},setHead:(x:PersonalHead)=>{head=x},setAck:(x:string)=>{ack=x}}
}
test('lost response is observed by receipt without a second POST',async()=>{const h=harness();await h.sync.start();const d=emptyPersonalDocument();d.favorites.GAME=['haaland'];h.setLocal(d);h.lose();assert.equal(await h.sync.flush(),true);assert.equal(h.post,1);assert.equal(h.head.revision,1);assert.equal(h.status,'saved');assert.equal(h.box,null)})
test('stale device keeps its local content until an explicit conflict decision',async()=>{const h=harness();await h.sync.start();const d=emptyPersonalDocument();d.favorites.GAME=['haaland'];h.setLocal(d);h.setHead({revision:1,document:emptyPersonalDocument()});assert.equal(await h.sync.flush(),false);assert.equal(h.status,'conflict');assert.deepEqual(h.local.favorites.GAME,['haaland']);assert.ok(h.box)})
test('an owner cache with no acknowledgement is not silently replaced',async()=>{const h=harness();const d=emptyPersonalDocument();d.favorites.GAME=['haaland'];h.setLocal(d);assert.equal(await h.sync.start(),false);assert.equal(h.status,'conflict');assert.deepEqual(h.local.favorites.GAME,['haaland'])})
test('a saved acknowledgement recovers edits left by a closed tab',async()=>{const h=harness();h.setAck(JSON.stringify({owner:'user-a',revision:0,serialized:JSON.stringify(emptyPersonalDocument())}));const d=emptyPersonalDocument();d.favorites.REAL=['haaland'];h.setLocal(d);assert.equal(await h.sync.start(),true);assert.equal(h.post,1);assert.deepEqual(h.head.document.favorites.REAL,['haaland'])})
test('foreign acknowledgement is rejected before installing another owner data',async()=>{const h=harness();h.setAck(JSON.stringify({owner:'user-b',revision:0,serialized:'{}'}));await assert.rejects(h.sync.start(),/ACK_OWNER_MISMATCH/);assert.equal(h.post,0)})
