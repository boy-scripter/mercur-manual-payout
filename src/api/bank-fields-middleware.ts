import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { z } from "zod"
import { bankFieldsSchema, isErasingIfsc } from "../lib/bank-fields"
import { parseInput } from "../lib/schemas"

const bodySchema = z.object({ additional_data: bankFieldsSchema.nullish() })

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null

/** Refuses a wrong IFSC before Mercur saves anything. */
export function validateBankFields(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction): void {
  parseInput(bodySchema, req.body ?? {})
  next()
}

/** Leaves the stored IFSC alone when Mercur's own form sends an empty routing number. */
export function keepIfsc(req: MedusaRequest, _res: MedusaResponse, next: MedusaNextFunction): void {
  // Both, because this can run before or after Mercur's own validation.
  for (const body of [req.body, req.validatedBody]) {
    if (isRecord(body) && isErasingIfsc(body)) delete body.routing_number
  }
  next()
}
