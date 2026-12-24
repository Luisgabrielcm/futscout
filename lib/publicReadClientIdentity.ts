// Pure ownership registry: checking an explicitly supplied transaction/client
// must never instantiate the default database client or read credentials.
const state=globalThis as unknown as {futscoutPublicReadClients?:WeakSet<object>}
const clients=state.futscoutPublicReadClients??=new WeakSet()
export const registerPublicReadClient=(client:object)=>{clients.add(client)}
export const isPublicReadClient=(client:object)=>clients.has(client)
