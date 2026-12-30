import {globalSearchHref} from '../../../../services/globalSearch.server'
export async function GET(request:Request){
 const q=new URL(request.url).searchParams,query=q.get('q')??'',locale=q.get('locale'),context=q.get('context'),catalog=q.get('catalog')??'',purpose=q.get('purpose')??'global'
 const headers={'Cache-Control':'private, no-store'}
 if(!query.trim()||query.length>200||catalog.length>2000||!['pt','en'].includes(locale??'')||!['GAME','REAL'].includes(context??'')||!['global','players'].includes(purpose))return Response.json({error:'INVALID_SEARCH'},{status:400,headers})
 const href=await globalSearchHref(query,locale as 'pt'|'en',context as 'GAME'|'REAL',catalog,purpose as 'global'|'players')
 return Response.json({href},{headers})
}
