'use client'
import { useEffect,useRef,useState,type FormEvent } from 'react'
import { accountFetch } from './AccountBoundary'
import { accountReturnTo } from '../../../lib/accounts/policy'
import UiButton from '../UiButton'
import styles from './accounts.module.css'

export default function AuthDialog({locale,mode,onMode,onClose,onAuthenticated}:{locale:'pt'|'en';mode:'sign-in'|'sign-up';onMode:(mode:'sign-in'|'sign-up')=>void;onClose:()=>void;onAuthenticated:()=>Promise<void>}){
  const ref=useRef<HTMLDialogElement>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[step,setStep]=useState<'credentials'|'totp'|'recovery'>('credentials'),en=locale==='en'
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;ref.current?.showModal();return()=>{previous?.focus()}},[])
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const fields=new FormData(event.currentTarget);setBusy(true);setMessage('')
    try{
      const callbackURL=location.origin+accountReturnTo(location.pathname+location.search,location.origin,locale)
      if(step==='recovery'){await accountFetch('POST','/api/auth/request-password-reset',{email:fields.get('email'),redirectTo:location.origin+`/${locale}/conta/redefinir-senha`});setMessage(en?'If the address can receive a recovery message, it will arrive shortly.':'Se o endereço puder receber a recuperação, a mensagem chegará em breve.');return}
      if(step==='totp'){await accountFetch('POST','/api/auth/two-factor/verify-totp',{code:fields.get('code'),trustDevice:false});await onAuthenticated();return}
      const data=await accountFetch<{twoFactorRedirect?:boolean}>('POST',mode==='sign-up'?'/api/auth/sign-up/email':'/api/auth/sign-in/email',
        {email:fields.get('email'),password:fields.get('password'),...(mode==='sign-up'?{name:fields.get('name')}:{rememberMe:fields.get('remember')==='on'}),callbackURL})
      if(data.twoFactorRedirect){setStep('totp');return}
      if(mode==='sign-up'){setMessage(en?'Check your email to verify your account, then sign in. If it already exists, sign in or request recovery.':'Confira seu e-mail para verificar a conta e depois entre. Se ela já existir, entre ou solicite recuperação.');return}
      await onAuthenticated()
    }catch{setMessage(en?'Could not complete this request. Check your details or try again shortly.':'Não foi possível concluir. Confira os dados ou tente novamente em instantes.')}
    finally{setBusy(false)}
  }
  async function google(){setBusy(true);try{const returnTo=accountReturnTo(location.pathname+location.search,location.origin,locale),result=await accountFetch<{url?:string}>('POST','/api/auth/sign-in/social',{provider:'google',callbackURL:location.origin+returnTo});const url=new URL(result.url??'');if(url.protocol!=='https:'||url.hostname!=='accounts.google.com')throw Error('OAUTH_DESTINATION');location.assign(url.href)}catch{setMessage(en?'Google sign-in is unavailable.':'O login com Google está indisponível.');setBusy(false)}}
  return <dialog ref={ref} className={styles.dialog} onCancel={e=>{e.preventDefault();onClose()}} aria-labelledby="account-dialog-title">
    <div className={styles.dialogHeading}><h2 id="account-dialog-title">{step==='totp'?(en?'Two-factor verification':'Verificação em duas etapas'):step==='recovery'?(en?'Recover password':'Recuperar senha'):mode==='sign-up'?(en?'Create a free account':'Criar conta gratuita'):(en?'Sign in':'Entrar')}</h2><UiButton onClick={onClose} aria-label={en?'Close':'Fechar'}>×</UiButton></div>
    <p>{en?'Keep favorites, lists and squads together across your devices. Browsing stays free and public.':'Mantenha favoritos, listas e elencos juntos entre dispositivos. A navegação continua gratuita e pública.'}</p>
    <form onSubmit={submit} key={step+mode} className={styles.form}>
      {step==='totp'?<label>{en?'Authenticator code':'Código do autenticador'}<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6}/></label>:<>
        {mode==='sign-up'&&step==='credentials'&&<label>{en?'Name':'Nome'}<input name="name" autoComplete="name" required maxLength={64}/></label>}
        <label>E-mail<input type="email" name="email" autoComplete="email" required maxLength={254}/></label>
        {step==='credentials'&&<label>{en?'Password':'Senha'}<input type="password" name="password" autoComplete={mode==='sign-up'?'new-password':'current-password'} minLength={mode==='sign-up'?12:1} maxLength={128} required/></label>}
        {step==='credentials'&&mode==='sign-in'&&<label className={styles.check}><input type="checkbox" name="remember"/>{en?'Keep me signed in (up to 30 days)':'Manter conectado (até 30 dias)'}</label>}
      </>}
      <UiButton variant="primary" type="submit" loading={busy}>{step==='recovery'?(en?'Send recovery':'Enviar recuperação'):step==='totp'?(en?'Verify':'Verificar'):mode==='sign-up'?(en?'Create account':'Criar conta'):(en?'Sign in':'Entrar')}</UiButton>
    </form>
    {message&&<p role="status">{message}</p>}
    {step==='credentials'&&<><UiButton onClick={google} disabled={busy}>{en?'Continue with Google':'Continuar com Google'}</UiButton><UiButton onClick={()=>{setMessage('');onMode(mode==='sign-in'?'sign-up':'sign-in')}}>{mode==='sign-in'?(en?'Create a free account':'Criar conta gratuita'):(en?'I already have an account':'Já tenho conta')}</UiButton><UiButton onClick={()=>setStep('recovery')}>{en?'Forgot your password?':'Esqueceu a senha?'}</UiButton></>}
    {step!=='credentials'&&<UiButton onClick={()=>{setStep('credentials');setMessage('')}}>{en?'Back to sign in':'Voltar para entrar'}</UiButton>}
    <p><a href={`/${locale}/privacidade`}>{en?'Privacy':'Privacidade'}</a> · <a href={`/${locale}/termos`}>{en?'Terms':'Termos'}</a></p>
  </dialog>
}
