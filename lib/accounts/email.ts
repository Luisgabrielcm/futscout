type Locale='pt'|'en'
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
/** No tracking pixel, remote asset or personal information in template metadata. */
export function accountEmail(subject:string,link:string,locale:Locale,origin:string){
 const url=new URL(link)
 if(url.origin!==new URL(origin).origin||!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error('ACCOUNT_EMAIL_LINK_REJECTED')
 const kind=subject.includes('redefinir')?'reset':subject.includes('exclusão')?'delete':subject.includes('alteração')?'change':'verify'
 const labels={reset:['Redefinir senha','Reset password'],delete:['Confirmar exclusão da conta','Confirm account deletion'],change:['Confirmar alteração de e-mail','Confirm email change'],verify:['Verificar e-mail','Verify email']},title=labels[kind][locale==='en'?1:0]
 const note=locale==='en'?'If you did not request this action, ignore this email. Do not share this link.':'Se não solicitou esta ação, ignore este e-mail. Não compartilhe este link.'
 return{subject:`FutScout — ${title}`,text:`${title}\n\n${url.href}\n\n${note}`,html:`<!doctype html><html lang="${locale}"><body style="margin:0;background:#080d0a;color:#f4efdc;font-family:Arial,sans-serif"><main style="max-width:520px;margin:24px auto;padding:24px"><p style="color:#8ce7ae;font-weight:700">FutScout</p><h1 style="font-size:24px">${escape(title)}</h1><p><a style="display:inline-block;background:#153322;color:#c6f4d4;padding:14px 18px;border-radius:10px;text-decoration:none" href="${escape(url.href)}">${escape(title)}</a></p><p>${escape(note)}</p></main></body></html>`}
}
