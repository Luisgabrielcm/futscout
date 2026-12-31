/** Commercial preparation only. No paid products, AI calls or new limits enabled. */
export function accountEntitlements(user:{role:string;plan:string}){
 return {plan:'FREE' as const,isAdmin:user.role==='ADMIN',canPersistWorkspace:true,canUsePaidAi:false,canSubscribe:false}
}
