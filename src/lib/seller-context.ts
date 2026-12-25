import type { MedusaRequest } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"

interface SellerContext {
  readonly seller_id?: string
}

interface RequestWithSellerContext extends MedusaRequest {
  readonly seller_context?: SellerContext
}

/**
 * Returns the verified acting seller id for a `/vendor/*` request.
 *
 * `@mercurjs/core` applies `authenticate("member")` and `ensureSellerMiddleware` to every `/vendor/*` route
 * (including plugin routes), populating `req.seller_context.seller_id` after verifying `SellerMember` membership.
 * Never trust a raw `x-seller-id` header directly.
 */
export function getSellerId(req: MedusaRequest): string {
  const sellerId = (req as RequestWithSellerContext).seller_context?.seller_id?.trim()
  if (!sellerId) {
    throw new MedusaError(MedusaError.Types.UNAUTHORIZED, "Missing verified seller context on request")
  }
  return sellerId
}
