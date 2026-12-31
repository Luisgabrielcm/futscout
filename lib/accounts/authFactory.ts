import { betterAuth } from 'better-auth'
import { prismaAdapter } from '@better-auth/prisma-adapter'
import { twoFactor } from 'better-auth/plugins'
import { createAuthMiddleware,APIError } from 'better-auth/api'
import { consumeAccountRate } from './throttle.server'
import type { AccountDatabase } from './database.server'

export type AccountAuthConfig={origin:string;secret:string;google:{clientId:string;clientSecret:string};send:(to:string,subject:string,url:string,locale?:'pt'|'en')=>Promise<void>}
/** Also used unchanged by isolated integration tests. No application crypto protocol. */
export type AccountAuth={handler:(request:Request)=>Promise<Response>;api:Pick<ReturnType<typeof betterAuth>['api'],'getSession'|'resetPassword'|'revokeOtherSessions'|'revokeSession'>}
export function createAccountAuth(db:AccountDatabase,config:AccountAuthConfig):AccountAuth {
  const secure=new URL(config.origin).protocol==='https:'
  const auth=betterAuth({
    appName:'FutScout',baseURL:config.origin,secret:config.secret,
    database:prismaAdapter(db,{provider:'postgresql',transaction:true}),
    trustedOrigins:[config.origin],
    emailAndPassword:{enabled:true,requireEmailVerification:true,minPasswordLength:12,maxPasswordLength:128,
      revokeSessionsOnPasswordReset:true,resetPasswordTokenExpiresIn:15*60,
      sendResetPassword:async({user,token},request)=>config.send(user.email,'FutScout — redefinir senha / reset password',`${config.origin}/api/account/recovery?token=${encodeURIComponent(token)}`,mailLocale(user,request))},
    emailVerification:{sendOnSignUp:true,sendOnSignIn:true,autoSignInAfterVerification:false,expiresIn:60*60,
      sendVerificationEmail:async({user,url},request)=>config.send(user.email,'FutScout — verificar e-mail / verify email',url,mailLocale(user,request))},
    socialProviders:{google:{...config.google,scope:['openid','email','profile']}},
    account:{encryptOAuthTokens:true,accountLinking:{enabled:true,disableImplicitLinking:true,allowDifferentEmails:false,trustedProviders:[]}},
    user:{additionalFields:{role:{type:'string',defaultValue:'USER',input:false},plan:{type:'string',defaultValue:'FREE',input:false},locale:{type:'string',defaultValue:'pt',input:false}},
      deleteUser:{enabled:true,sendDeleteAccountVerification:async({user,url},request)=>config.send(user.email,'FutScout — confirmar exclusão / confirm deletion',url,mailLocale(user,request))},
      changeEmail:{enabled:true,sendChangeEmailConfirmation:async({user,url},request)=>config.send(user.email,'FutScout — confirmar alteração / confirm change',url,mailLocale(user,request))}},
    session:{expiresIn:30*24*60*60,disableSessionRefresh:true,freshAge:10*60,cookieCache:{enabled:false}},
    advanced:{useSecureCookies:secure,cookiePrefix:'futscout_auth',defaultCookieAttributes:{httpOnly:true,secure,sameSite:'lax',path:'/'},
      ipAddress:{ipAddressHeaders:['x-futscout-client-ip']}},
    rateLimit:{enabled:true,window:60,max:60,
      customRules:{'/sign-in/email':{window:60,max:5},'/sign-up/email':{window:60,max:3},'/request-password-reset':{window:60,max:3},'/two-factor/*':{window:60,max:5}},
      customStorage:{consume:(key,rule)=>consumeAccountRate(db,config.secret,key,rule)}},
    databaseHooks:{
      session:{create:{before:async data=>({data:{...data,ipAddress:null,userAgent:coarseAgent(data.userAgent)}})}},
      user:{
        create:{after:async user=>{await db.accountAudit.create({data:{userId:user.id,action:'ACCOUNT_CREATED'}})}},
        delete:{before:async user=>{await db.audienceEvent.deleteMany({where:{accountId:user.id}})}},
      },
    },
    hooks:{before:createAuthMiddleware(async ctx=>{
      if(['/sign-in/email','/request-password-reset'].includes(ctx.path)&&typeof ctx.body?.email==='string'){
        const result=await consumeAccountRate(db,config.secret,`account:${ctx.path}:${ctx.body.email.trim().toLowerCase()}`,{window:300,max:ctx.path==='/sign-in/email'?10:3})
        if(!result.allowed)throw new APIError('TOO_MANY_REQUESTS',{message:'Try again later',code:'ACCOUNT_RATE_LIMITED'})
      }
    }),after:createAuthMiddleware(async ctx=>{
      if(ctx.path==='/two-factor/verify-totp' || ctx.path==='/two-factor/verify-backup-code'){
      const result=ctx.context.returned as {token?:string;user?:{id:string}}|undefined
        const previous=ctx.context.session,created=ctx.context.newSession,active=created??previous
        const matched=!!result?.token&&[previous,created].some(value=>value&&value.user.id===result.user?.id&&value.session.token===result.token)
        // Enabling TOTP rotates the session; the library's successful response may
        // refer to the old token. Bind proof only to its same-user replacement.
        if(matched&&active&&active.user.id===result?.user?.id){
          const stored=await db.session.findUnique({where:{id:active.session.id}})
          if(stored?.userId===active.user.id&&stored.expiresAt>new Date())await db.adminMfaEvidence.upsert({where:{sessionId:stored.id},create:{sessionId:stored.id,userId:stored.userId},update:{verifiedAt:new Date()}})
        }
      }
    })},
    plugins:[twoFactor({issuer:'FutScout',skipVerificationOnEnable:false})],
    logger:{disabled:true},
  })
  return {handler:auth.handler,api:{getSession:auth.api.getSession,resetPassword:auth.api.resetPassword,revokeOtherSessions:auth.api.revokeOtherSessions,revokeSession:auth.api.revokeSession}}
}
function coarseAgent(value:unknown){if(typeof value!=='string')return null;const browser=/Edg\//.test(value)?'Edge':/Firefox\//.test(value)?'Firefox':/Chrome\//.test(value)?'Chrome':/Safari\//.test(value)?'Safari':'Browser';return `${/Mobile|Android|iPhone/i.test(value)?'Mobile':'Desktop'} · ${browser}`}

function mailLocale(user:object,request?:Request):'pt'|'en'{const language=request?.headers.get('accept-language')??'';if(/^en(?:-|,|;|$)/i.test(language))return 'en';if(/^pt(?:-|,|;|$)/i.test(language))return 'pt';return 'locale' in user&&user.locale==='en'?'en':'pt'}
