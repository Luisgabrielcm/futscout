/** Dependency-injected boundary: authenticate before filesystem/repository reads. */
export function createEaTrackingAdminRead(deps: { authorize(request: Request): Promise<unknown>; read(): Promise<unknown> }) {
  return async (request: Request) => {
    const headers = { 'Cache-Control': 'private, no-store' }
    try {
      if (!await deps.authorize(request)) return Response.json({ error: 'Autenticação necessária.' }, { status: 401, headers })
      return Response.json(await deps.read(), { headers })
    } catch { return Response.json({ error: 'Acompanhamento indisponível ou não ativado neste ambiente.' }, { status: 503, headers }) }
  }
}
