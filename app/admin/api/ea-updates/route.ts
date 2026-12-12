import { ownerSession } from '../../../../services/adminAuth.server'
import { createEaTrackingAdminRead } from '../../../../services/eaTrackingAdminRead'
import { readLocalEaTrackingAdminStatus } from '../../../../services/eaTrackingAdminStatus.server'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const GET = createEaTrackingAdminRead({ authorize: request => ownerSession(request), read: readLocalEaTrackingAdminStatus })
