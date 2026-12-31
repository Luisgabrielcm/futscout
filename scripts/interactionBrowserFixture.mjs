import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {publicFixtureCss} from './publicFixtureCss.mjs'

export async function buildInteractionFixture(toolingModule){
 const tooling=createRequire(toolingModule),{build}=tooling('esbuild'),root=resolve(import.meta.dirname,'..')
 const framework={
  'next/navigation':`import{useSyncExternalStore,useMemo}from'react';const subscribe=fn=>{addEventListener('popstate',fn);return()=>removeEventListener('popstate',fn)};const snapshot=()=>location.pathname+location.search;export function usePathname(){return useSyncExternalStore(subscribe,snapshot).split('?')[0]}export function useSearchParams(){const value=useSyncExternalStore(subscribe,snapshot);return useMemo(()=>new URLSearchParams(value.split('?')[1]||''),[value])}export function useRouter(){return{push(href){history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))}}}`,
  'next/link':`import React from'react';export default function Link({href,children,prefetch,onClick,...props}){return <a {...props} href={href} onClick={event=>{onClick?.(event);if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();history.pushState(null,'',href);dispatchEvent(new PopStateEvent('popstate'))}}>{children}</a>}`,
  'next/image':`import React from'react';export default function Image({unoptimized,priority,fill,...props}){return <img {...props}/>}`,
 }
 // Next replaces browser environment references at build time. The offline
 // fixture uses an empty environment, never runtime or provider credentials.
 const result=await build({absWorkingDir:root,bundle:true,write:false,outfile:'fixture.js',platform:'browser',format:'iife',target:'es2020',jsx:'automatic',logLevel:'silent',define:{'process.env.NODE_ENV':'"development"','process.env.NEXT_PUBLIC_ACCOUNTS_ENABLED':'"0"','process.env.NEXT_PUBLIC_ACCOUNT_ANALYTICS_ENABLED':'"0"','process.env':'{}'},plugins:[{name:'interaction-fixture',setup(builder){
  builder.onResolve({filter:/^(react|react-dom)(\/.*)?$/},args=>({path:tooling.resolve(args.path)}))
  builder.onResolve({filter:/^next\/(navigation|link|image)$/},args=>({path:args.path,namespace:'framework'}))
  builder.onLoad({filter:/.*/,namespace:'framework'},args=>({contents:framework[args.path],loader:'jsx',resolveDir:root}))
 }}],stdin:{resolveDir:root,loader:'tsx',contents:`
 import React,{useEffect,useState}from'react';import{createRoot}from'react-dom/client';import Link from'next/link';import{usePathname}from'next/navigation';
 import PlayerCard from'./app/components/PlayerCard';import SiteNav from'./app/components/SiteNav';import HomeRankings from'./app/components/HomeRankings';
 import PlayerActions from'./app/components/PlayerActions';
 import FcIqRoleLinks from'./app/components/FcIqRoleLinks';import PlayerPlayStyles from'./app/components/PlayerPlayStyles';import CountryFlag from'./app/components/CountryFlag';
 import{scoutWorkspace}from'./app/components/useScoutWorkspace';import{styles as playStyles}from'./lib/playStyleAssets';
 import{FC_IQ_CODES}from'./lib/fcIq';
 import ClubStars from'./app/components/ClubStars';
 import PlayerAttributes from'./app/components/PlayerAttributes';import PlayerGoalkeeperAttributes from'./app/components/PlayerGoalkeeperAttributes';import PlayerFcIq from'./app/components/PlayerFcIq';import ComparisonRadar from'./app/components/ComparisonRadar';import TacticalPitch from'./app/components/TacticalPitch';import competitionStyles from'./app/components/ClubRealCompetition.module.css';import'./app/components/squads.css';
 const context=new URLSearchParams(location.search).get('membershipContext')==='REAL'?'REAL':'GAME';
 const [roleCode,role]=Object.entries(FC_IQ_CODES).find(([,value])=>value.position==='LD'&&value.familiarity==='++');
 function Fixture(){const path=usePathname(),locale=path.startsWith('/en')?'en':'pt',[count,setCount]=useState(0);
 useEffect(()=>{scoutWorkspace.saveList('fixture-list','Fixture list')},[]);
 const player={id:'fixture-a',slug:'fixture-a',name:'Fixture A',age:22,position:'LD',secondaryPositions:['MD'],nationality:'France',club:'Fixture club',clubSlug:'fixture-club',clubImageUrl:'/fixture.svg',league:'Fixture league',leagueSlug:'fixture-league',leagueLogoUrl:'/fixture.svg',image:'/fixture.svg',baseOverall:80,potential:85,marketValue:1000000,transferContext:context,catalogContext:'membershipContext='+context};
 const ranking={...player,club:{name:'Fixture club',slug:'fixture-club'},image:'/fixture.svg'};
 return <div className="siteShell"><SiteNav locale={locale}/><main className="siteContent fixture" id="main-content"><h1>Interaction fixture · {locale} · {context}</h1>
 <nav className="fixtureNavigation" aria-label="Fixture areas">{['','jogadores','clubes','ligas','confederacoes','selecoes','comparar','favoritos','elencos','historico','rankings','desafios'].map(area=><Link key={area} href={'/'+locale+(area?'/'+area:'')+'?membershipContext='+context}>{area||'home'}</Link>)}</nav>
 <div className="playersGrid"><PlayerCard {...player} locale={locale}/></div>
 <section id="profile-action-fixture" className={context==='GAME'?'gameProfile':'playerRealLifePage'}><PlayerActions locale={locale} slug={player.slug} name={player.name} showDislike/></section>
 <section className="fixtureControls"><button id="state-probe" type="button" className="uiButton uiButtonSecondary" onClick={()=>setCount(count+1)}>Action {count}</button><button id="disabled-probe" type="button" className="uiButton" disabled>Disabled</button><span className="uiButton" aria-disabled="true">Unavailable</span><label htmlFor="check-probe">Check</label><input type="checkbox" id="check-probe"/><input id="text-probe" aria-label="Text" defaultValue="Text"/><details><summary>Details</summary><Link href={'/'+locale+'/favoritos?membershipContext='+context}>List</Link></details><div inert><button>Inert action</button></div></section>
 <section id="metric-probe" className="clubRatingPanel" aria-label="Synthetic interface metrics"><div><span>Fixture stars</span><ClubStars locale={locale} value={4.5}/></div><div><span>Fixture budget</span><strong>€ 100M</strong></div></section>
 <section id="static-probe"><div className="overviewCard">Static overview</div><div className="attributeItem">Static attribute</div><div className="playerHeaderStat">Static metric</div><CountryFlag country="France" locale={locale}/></section>
 <div id="roles-probe" data-role-code={roleCode}><FcIqRoleLinks locale={locale} context={context} role={{...role,code:Number(roleCode)}}/></div>
 <PlayerPlayStyles locale={locale} player={{...player,playStyles:[{id:playStyles[0].key,level:'plus'}]}}/>
 <section id="sports-fixture" className="gameProfile">
 <PlayerAttributes locale={locale} attributes={{pace:{overall:90,acceleration:80,sprintSpeed:60},shooting:{overall:70,finishing:50}}}/>
 <PlayerGoalkeeperAttributes locale={locale} attributes={{diving:90,handling:80,kicking:70,positioning:60,reflexes:50}}/>
 <PlayerFcIq locale={locale} context={context} roles={[{...role,code:Number(roleCode)}]}/>
 <ComparisonRadar locale={locale} labels={['PAC','SHO','PAS','DRI','DEF','PHY']} series={[{name:'A',values:[90,80,70,60,50,40],color:'var(--green)'},{name:'B',values:[80,70,60,50,40,30],color:'var(--beige-light)'}]}/>
 {['attack','midfield','defense','goalkeeper'].map(family=><span key={family} className="playerPosition" data-position-family={family}>{family}</span>)}
 <div className={competitionStyles.scroll}><table className={competitionStyles.table}><tbody>{['champions','europa','conference','relegation','promotion','promotion-playoff','relegation-playoff','libertadores','sudamericana','continental'].map(zone=><tr data-zone={zone} key={zone}><td className={competitionStyles.rank}>{zone}</td></tr>)}</tbody></table></div>
 <div className="realTableScroll"><table className="realDataTable"><tbody><tr><td className="comparisonHigher">90<span className="comparisonStatBar"/></td><td className="realTackles">8</td></tr></tbody></table></div>
 <TacticalPitch label="Tactical fixture" rows={[[{id:'rb',position:'LD'}],[{id:'gk',position:'GOL'}]]} renderSlot={slot=><button className="squadSlotButton"><span className="squadPosition" data-position-family={slot.position==='GOL'?'goalkeeper':'defense'}>{slot.position}</span></button>}/>
 </section>
 <HomeRankings locale={locale} players={{overall:[ranking],potential:[ranking],market:[ranking]}}/>
 </main></div>}
 createRoot(document.getElementById('fixture')).render(<Fixture/>);
 `}})
 const css=await publicFixtureCss(root,toolingModule)
 return{script:result.outputFiles.find(file=>file.path.endsWith('.js')).text,css:css+'\n'+(result.outputFiles.find(file=>file.path.endsWith('.css'))?.text??'')+'\n.fixture{padding:24px;min-width:0}.fixtureNavigation,.fixtureControls{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin-block:16px}.fixtureNavigation a{display:inline-flex;min-height:44px;align-items:center}.fixture .playersGrid{grid-template-columns:minmax(0,320px)}#static-probe{display:grid;gap:12px;margin-block:20px}.fixtureControls input{max-width:100%}',html:'<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"></head><body><div id="fixture"></div><script src="/fixture.js"></script></body></html>'}
}
