import PasswordReset from '../../../components/accounts/PasswordReset'
import {isLocale} from '../../../../lib/i18n/config'
import {notFound} from 'next/navigation'
export const metadata={title:'Redefinir senha / Reset password',robots:{index:false,follow:false},referrer:'no-referrer' as const}
export default async function Page({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(!isLocale(locale))notFound();return <PasswordReset locale={locale}/>}
