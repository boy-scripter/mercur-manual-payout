import type { MedusaContainer } from "@medusajs/framework/types"
import type { ManualPayoutModuleService } from "../modules/manual-payout"
import type { AdminSettlementDto, SettlementResponse } from "./api-types"
import { MANUAL_PAYOUT_MODULE } from "./constants"
import { notFound } from "./errors"
import type { SettlementListInput } from "./schemas"
import { toAdminSettlementDto, toLineDto, toSettlementDto } from "./to-dto"

const getService = (container: MedusaContainer): ManualPayoutModuleService =>
  container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)

export async function listSettlements(container: MedusaContainer, input: SettlementListInput) {
  const filters = {
    ...(input.seller_id ? { seller_id: input.seller_id } : {}),
    ...(input.reference ? { reference: input.reference } : {}),
  }
  const [rows, count] = await getService(container).listAndCountManualSettlements(filters, {
    take: input.limit,
    skip: input.offset,
    order: { created_at: "DESC" },
  })
  return { rows, count }
}

export async function getAdminSettlement(
  container: MedusaContainer,
  id: string
): Promise<SettlementResponse<AdminSettlementDto>["settlement"]> {
  const row = await getService(container).retrieveManualSettlement(id, { relations: ["lines"] })
  return { ...toAdminSettlementDto(row), lines: row.lines.map(toLineDto) }
}

/** Answers "not found" for another vendor's payment, so its existence is not revealed. */
export async function getVendorSettlement(
  container: MedusaContainer,
  id: string,
  sellerId: string
): Promise<SettlementResponse["settlement"]> {
  const [row] = await getService(container).listManualSettlements({ id, seller_id: sellerId }, { relations: ["lines"] })
  if (!row) throw notFound(`Payment ${id} was not found`)
  return { ...toSettlementDto(row), lines: row.lines.map(toLineDto) }
}
