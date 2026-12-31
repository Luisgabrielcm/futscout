import { internalHref } from '../internalNavigation'

export const ACCOUNT_DOCUMENT_VERSION = 1
export const MAX_PERSONAL_BYTES = 256_000
export const PRIVATE_HEADERS = {'Cache-Control':'private, no-store, max-age=0','Vary':'Cookie','X-Content-Type-Options':'nosniff'} as const
export const SESSION_DAYS = 30
export const PRIVACY_VERSION = 'accounts-draft-v1'

export function accountReturnTo(value: unknown, origin: string, locale: 'pt'|'en' = 'pt') {
  const valid=internalHref(value,origin)
  if(!valid)return `/${locale}`
  const url=new URL(valid,origin)
  for(const key of [...url.searchParams.keys()])if(/token|password|email|secret|^code$|^state$/i.test(key))url.searchParams.delete(key)
  if(/^\/(pt|en)\/conta\/(entrar|criar|recuperar|redefinir-senha)$/.test(url.pathname))return `/${locale}`
  return url.pathname+url.search+url.hash
}
export function requireSameOrigin(request: Request, origin: string) {
  if(request.headers.get('origin')!==origin || request.headers.get('sec-fetch-site')==='cross-site')throw new AccountError('ORIGIN_REJECTED',403)
}
export class AccountError extends Error {
  constructor(public code:string,public status:number=400){super(code)}
}
export function sanitizedAuthResult(value: unknown): unknown {
  if(Array.isArray(value))return value.map(sanitizedAuthResult)
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!['token','sessionToken','accessToken','refreshToken','idToken','ipAddress','password','clientSecret','authorization','jwt'].includes(key)).map(([key,item])=>[key,sanitizedAuthResult(item)]))
  return value
}
export function registrationReadiness(env: Record<string,string|undefined>) {
  const needed=['AUTH_DATABASE_URL','AUTH_DATABASE_FINGERPRINT','BETTER_AUTH_SECRET','BETTER_AUTH_URL','GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','SMTP_HOST','SMTP_USER','SMTP_PASS','AUTH_EMAIL_FROM','ACCOUNT_LEGAL_REVIEW_VERSION','ACCOUNT_CONTROLLER_NAME','ACCOUNT_PRIVACY_CONTACT']
  const missing=needed.filter(key=>!env[key]?.trim())
  if(env.BETTER_AUTH_SECRET&&env.BETTER_AUTH_SECRET.length<32)missing.push('BETTER_AUTH_SECRET_MINIMUM_LENGTH')
  if(env.ACCOUNT_LEGAL_REVIEW_VERSION!==PRIVACY_VERSION)missing.push('LEGAL_REVIEW_PENDING')
  try{const url=new URL(env.BETTER_AUTH_URL??'');if(url.protocol!=='https:'&&url.hostname!=='127.0.0.1'&&url.hostname!=='localhost')missing.push('HTTPS_ORIGIN_REQUIRED');if(url.username||url.password||url.pathname!=='/'||url.search||url.hash)missing.push('BASE_URL_MUST_BE_ORIGIN')}catch{missing.push('BASE_URL_INVALID')}
  if(env.AUTH_DATABASE_URL && [env.DATABASE_URL,env.DIRECT_URL].includes(env.AUTH_DATABASE_URL))missing.push('ACCOUNTS_DATABASE_MUST_BE_SEPARATE')
  return {ready:missing.length===0,missing:[...new Set(missing)]}
}
export function accountAvatar(value: unknown) {
  if(typeof value!=='string')return undefined
  try{const u=new URL(value);return u.protocol==='https:'&&/(^|\.)googleusercontent\.com$/.test(u.hostname)?u.href:undefined}catch{return undefined}
}
