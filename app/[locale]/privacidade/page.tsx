import LegalNotice from '../../components/accounts/LegalNotice'
import {notFound} from 'next/navigation'
import {isLocale} from '../../../lib/i18n/config'
export default async function Page({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(!isLocale(locale))notFound();return <LegalNotice locale={locale} kind="privacy"/>}
