'use client'
import Link from 'next/link'
import {useAccount} from './AccountBoundary'
import UiButton from '../UiButton'
import {accountAvatar} from '../../../lib/accounts/policy'
import styles from './accounts.module.css'
import Image from 'next/image'

export default function AccountMenu({locale}:{locale:'pt'|'en'}){
 const {enabled,user,open,logout}=useAccount(),en=locale==='en'
 if(!enabled)return null
 if(!user)return <div className={styles.menu}><UiButton onClick={()=>open('sign-in')}>{en?'Sign in':'Entrar'}</UiButton><UiButton onClick={()=>open('sign-up')}>{en?'Create account':'Criar conta'}</UiButton></div>
 const avatar=accountAvatar(user.image)
 return <div className={styles.menu}><details><summary>{avatar&&<Image src={avatar} alt="" width={24} height={24} unoptimized referrerPolicy="no-referrer"/>}<span>{user.name}</span></summary><nav aria-label={en?'Account':'Conta'}>
  <Link href={`/${locale}/conta`}>{en?'My account':'Minha conta'}</Link><Link href={`/${locale}/favoritos`}>{en?'Favorites and lists':'Favoritos e listas'}</Link><Link href={`/${locale}/elencos`}>{en?'Squads':'Elencos'}</Link><Link href={`/${locale}/conta#comparisons`}>{en?'Saved comparisons':'Comparações salvas'}</Link>
  {user.role==='ADMIN'&&<Link href={`/${locale}/admin/analytics`}>{en?'Analytics':'Métricas'}</Link>}
  <UiButton onClick={()=>void logout()}>{en?'Sign out':'Sair'}</UiButton>
 </nav></details></div>
}
