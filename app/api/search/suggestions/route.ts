import {getGlobalSearchSuggestions} from '../../../../services/globalSearch.server'
import {publicReadVersion,currentPublicReadRevision} from '../../../../services/publicReadProjection.server'
export async function GET(request:Request){
 const q=new URL(request.url).searchParams,query=(q.get('q')??'').trim(),locale=q.get('locale'),context=q.get('context'),catalog=q.get('catalog')??'',purpose=q.get('purpose')??'global',page=Number(q.get('page')??'1'),version=q.get('version')
 const noCache={'Cache-Control':'private, no-store'}
 if(query.length>200||catalog.length>2000||!['pt','en'].includes(locale??'')||!['GAME','REAL'].includes(context??'')||!['global','players'].includes(purpose)||!Number.isSafeInteger(page)||page<1||page>5000||(version!==null&&!/^[a-f0-9]{64}$/.test(version)))return Response.json({error:'INVALID_SEARCH'},{status:400,headers:noCache})
 if(query.length<2)return Response.json({items:[],page:1,totalPages:1},{headers:noCache})
 const revision=await publicReadVersion()
 if(version&&version!==revision)return Response.json({error:'SOURCE_REVISION_CHANGED',revision},{status:409,headers:noCache})
 const result=await getGlobalSearchSuggestions(query,locale as 'pt'|'en',context as 'GAME'|'REAL',catalog,purpose as 'global'|'players',page)
 const after=(await currentPublicReadRevision())?.token??null
 if(after!==revision)return Response.json({error:'SOURCE_REVISION_CHANGED',revision:after},{status:409,headers:noCache})
 return Response.json({...result,query,revision},{headers:version&&revision?{'Cache-Control':'public, max-age=0, must-revalidate','Vercel-CDN-Cache-Control':'public, s-maxage=86400'}:noCache})
}
