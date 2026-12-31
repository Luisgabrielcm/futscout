import {headers} from 'next/headers'
import {notFound} from 'next/navigation'
import {isLocale} from '../../../../lib/i18n/config'
import {requireAccountAdmin,accountEnabled} from '../../../../lib/accounts/auth.server'
import AccountAnalytics from '../../../components/accounts/AccountAnalytics'
export const metadata={title:'Métricas / Analytics',robots:{index:false,follow:false}}
export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(!isLocale(locale)||!accountEnabled())notFound()
 try{await requireAccountAdmin(new Request(process.env.BETTER_AUTH_URL!+'/api/account/admin/analytics',{headers:await headers()}))}catch{notFound()}
 return <AccountAnalytics locale={locale}/>
}
