import type { MedusaRequest } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"

/** Reads a path parameter and fails with a 400 instead of passing `undefined` along. */
export function requireParam(req: MedusaRequest, name: string): string {
  const value = req.params[name]
  if (!value) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, `Missing path parameter "${name}"`)
  }
  return value
}
