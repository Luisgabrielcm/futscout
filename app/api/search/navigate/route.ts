import {globalSearchHref} from '../../../../services/globalSearch.server'
export async function GET(request:Request){
 const q=new URL(request.url).searchParams,query=q.get('q')??q.get('search')??'',locale=q.get('locale')==='en'?'en':'pt',context=q.get('context')==='REAL'?'REAL':'GAME'
 if(query.length>200)return new Response(null,{status:400})
 const href=query.trim()?await globalSearchHref(query,locale,context):`/${locale}/jogadores?membershipContext=${context}`
 return Response.redirect(new URL(href,request.url),303)
}
