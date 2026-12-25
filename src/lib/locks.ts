import type { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"

const WAIT_SECONDS = 20

/**
 * One change to a vendor's payouts at a time, so a refund cannot change an amount while an admin is
 * recording its payment. With several server instances this needs a shared locking provider (Redis or Postgres).
 */
export async function withSellerLock<T>(container: MedusaContainer, sellerId: string, job: () => Promise<T>): Promise<T> {
  const locking = container.resolve(Modules.LOCKING)
  return await locking.execute(`manual-payout:seller:${sellerId}`, job, { timeout: WAIT_SECONDS })
}

export async function withPassLock<T>(container: MedusaContainer, job: () => Promise<T>): Promise<T> {
  const locking = container.resolve(Modules.LOCKING)
  return await locking.execute("manual-payout:pass", job, { timeout: WAIT_SECONDS })
}
