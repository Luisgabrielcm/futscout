import nodemailer from 'nodemailer'
import { accountDatabase, verifyAccountDatabase } from './database.server'
import { createAccountAuth } from './authFactory'
import { AccountError, registrationReadiness, PRIVACY_VERSION } from './policy'

let instance:ReturnType<typeof createAccountAuth>|undefined
export function accountEnabled(){return process.env.ACCOUNTS_ENABLED==='1'}
export function accountAuth() {
  if(!accountEnabled()||!registrationReadiness(process.env).ready)throw new AccountError('ACCOUNT_CONFIGURATION_UNAVAILABLE',503)
  if(instance)return instance
  const transport=nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT??465),secure:process.env.SMTP_PORT!=='587',requireTLS:true,
    auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS},tls:{rejectUnauthorized:true},connectionTimeout:10000,socketTimeout:15000,logger:false,debug:false})
  instance=createAccountAuth(accountDatabase(),{origin:process.env.BETTER_AUTH_URL!,secret:process.env.BETTER_AUTH_SECRET!,
    google:{clientId:process.env.GOOGLE_CLIENT_ID!,clientSecret:process.env.GOOGLE_CLIENT_SECRET!},
    send:async(to,subject,url)=>{await transport.sendMail({from:process.env.AUTH_EMAIL_FROM,to,subject,text:`${subject}\n\n${url}\n\nSe não solicitou esta ação, ignore. / If you did not request this, ignore it.`})},
  })
  return instance
}
export async function requireAccount(request:Request) {
  await verifyAccountDatabase()
  const auth=accountAuth(),session=await auth.api.getSession({headers:request.headers})
  if(!session?.user.emailVerified)throw new AccountError('SIGN_IN_REQUIRED',401)
  const user=await accountDatabase().user.findUnique({where:{id:session.user.id}})
  if(!user||!user.emailVerified)throw new AccountError('SIGN_IN_REQUIRED',401)
  if(user.termsVersion!==PRIVACY_VERSION)throw new AccountError('TERMS_REVIEW_REQUIRED',403)
  return {...session,user}
}
export async function requireAccountAdmin(request:Request){
  const session=await requireAccount(request),db=accountDatabase(),user=await db.user.findUnique({where:{id:session.user.id}})
  const proof=await db.adminMfaEvidence.findUnique({where:{sessionId:session.session.id}})
  if(user?.role!=='ADMIN'||!user.twoFactorEnabled||!proof||Date.now()-proof.verifiedAt.getTime()>10*60*1000)throw new AccountError('ADMIN_FRESH_MFA_REQUIRED',403)
  return session
}
export async function requireWorkspaceAccount(request:Request){const session=await requireAccount(request);if(request.headers.get('x-futscout-account')!==session.user.id)throw new AccountError('ACCOUNT_IDENTITY_CHANGED',403);return session}
