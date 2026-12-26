import { publicReadVersion } from '../../../../services/publicReadProjection.server'

export async function GET() {
  return Response.json({revision:await publicReadVersion()}, {headers:{'Cache-Control':'private, no-store'}})
}
