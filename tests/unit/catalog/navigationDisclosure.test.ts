import test from 'node:test'
import assert from 'node:assert/strict'
import {createElement,type ReactElement,type ReactNode} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {loadCatalogModule} from '../../helpers/loadCatalogModule'

test('calendar details are SSR-safe and closed on a fresh entry',()=>{
  const {default:Disclosure}=loadCatalogModule<typeof import('../../../app/components/NavigationDisclosure')>('app/components/NavigationDisclosure.tsx',{})
  const html=renderToStaticMarkup(createElement(Disclosure,{stateKey:'club-calendar-results',summary:'Past results'} as Parameters<typeof Disclosure>[0],'Published fixtures'))
  assert.match(html,/<details><summary>Past results<\/summary>Published fixtures<\/details>/)
})
test('summary activation saves the selected state; restoring it cannot enqueue an async write',()=>{
  let open=false,prevented=0
  const writes:boolean[]=[]
  type Props={stateKey:'club-calendar-results';summary:ReactNode;children:ReactNode}
  const {default:Disclosure}=loadCatalogModule<{default:(props:Props)=>ReactElement<{open:boolean;onToggle?:unknown;children:ReactElement[]}>}>('app/components/NavigationDisclosure.tsx',{
    react:{useState:()=>[false,()=>{}]},'./internalNavigationStore':{useNavigationDisclosure:()=>({value:open,save:(next:boolean)=>{open=next;writes.push(next)}})},
  })
  const render=()=>Disclosure({stateKey:'club-calendar-results',summary:'Results',children:'Rows'})
  const activate=()=>{const summary=render().props.children[0] as ReactElement<{onClick:(e:{preventDefault:()=>void})=>void}>;summary.props.onClick({preventDefault:()=>{prevented++}})}
  assert.equal(render().props.open,false);activate();assert.equal(render().props.open,true)
  assert.equal(render().props.onToggle,undefined);assert.deepEqual(writes,[true])
  activate();assert.equal(render().props.open,false);assert.deepEqual(writes,[true,false]);assert.equal(prevented,2)
})
