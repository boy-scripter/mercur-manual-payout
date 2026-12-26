import type { MedusaContainer } from "@medusajs/framework/types"
import { PayoutStatus } from "@mercurjs/types"
import { z } from "zod"
import type { ManualPayoutModuleService } from "../modules/manual-payout"
import { type BalanceDto, type BankDetailsDto, type DuePayoutDto, IFSC_PATTERN, type OpenDebitDto, type SellerBalanceDto } from "./api-types"
import { MANUAL_PAYOUT_MODULE } from "./constants"
import { fromMinor, toMinor } from "./money"
import { amountValue, dateValue, fetchAll, fetchByIds, unique } from "./query"

const payoutRow = z.object({
  id: z.string(),
  display_id: z.number().nullish(),
  order_id: z.string().nullable(),
  account_id: z.string(),
  amount: amountValue,
  currency_code: z.string(),
  created_at: dateValue,
})

const reversalRow = z.object({
  id: z.string(),
  amount: amountValue,
  created_at: dateValue,
  payout: z.object({ id: z.string(), order_id: z.string().nullable(), account_id: z.string(), currency_code: z.string() }),
})

const nullableText = z.string().nullish().transform((value) => value?.trim() || null)

const accountRow = z.object({
  id: z.string(),
  seller: z
    .object({
      id: z.string(),
      name: nullableText,
      payment_details: z
        .object({
          holder_name: nullableText,
          bank_name: nullableText,
          account_number: nullableText,
          routing_number: nullableText,
          updated_at: dateValue.nullish(),
        })
        .nullish(),
    })
    .nullish(),
})

export type PayoutRow = z.infer<typeof payoutRow>
export type ReversalRow = z.infer<typeof reversalRow>

export interface PayoutAccountOwner {
  readonly accountId: string
  readonly sellerId: string
  readonly sellerName: string
  readonly bankDetails: BankDetailsDto | null
}

export const canReceiveBankTransfer = (details: BankDetailsDto | null): boolean =>
  !!details?.account_number && !!details.holder_name && IFSC_PATTERN.test(details.ifsc ?? "")

const ACCOUNT_FIELDS = [
  "id",
  "seller.id",
  "seller.name",
  "seller.payment_details.holder_name",
  "seller.payment_details.bank_name",
  "seller.payment_details.account_number",
  "seller.payment_details.routing_number",
  "seller.payment_details.updated_at",
]

function toOwner(row: z.infer<typeof accountRow>): PayoutAccountOwner | null {
  if (!row.seller) return null
  const details = row.seller.payment_details
  return {
    accountId: row.id,
    sellerId: row.seller.id,
    sellerName: row.seller.name ?? row.seller.id,
    bankDetails: details
      ? {
          holder_name: details.holder_name,
          bank_name: details.bank_name,
          account_number: details.account_number,
          ifsc: details.routing_number,
          updated_at: details.updated_at?.toISOString() ?? null,
        }
      : null,
  }
}

async function getOwners(container: MedusaContainer, accountIds: readonly string[]): Promise<readonly PayoutAccountOwner[]> {
  const rows = await fetchByIds(container, { entity: "payout_account", fields: ACCOUNT_FIELDS, ids: accountIds, row: accountRow })
  return rows.flatMap((row) => toOwner(row) ?? [])
}

export async function getSellerAccount(container: MedusaContainer, sellerId: string): Promise<PayoutAccountOwner | null> {
  const [seller] = await fetchByIds(container, {
    entity: "seller",
    fields: ["id", "payout_account.id"],
    ids: [sellerId],
    row: z.object({ id: z.string(), payout_account: z.object({ id: z.string() }).nullish() }),
  })
  if (!seller?.payout_account) return null
  const [owner] = await getOwners(container, [seller.payout_account.id])
  return owner ?? null
}

interface BalanceInput {
  readonly payouts: readonly PayoutRow[]
  readonly reversals: readonly ReversalRow[]
  readonly recovered: ReadonlyMap<string, number>
  readonly owners: readonly PayoutAccountOwner[]
}

const byDate = (a: { readonly created_at: string }, b: { readonly created_at: string }): number =>
  a.created_at.localeCompare(b.created_at)

const sumMinor = (amounts: readonly number[], currency: string): number =>
  amounts.reduce((total, amount) => total + toMinor(amount, currency), 0)

function toOpenDebit(reversal: ReversalRow, recovered: number): OpenDebitDto {
  const currency = reversal.payout.currency_code
  const remaining = toMinor(reversal.amount, currency) - toMinor(recovered, currency)
  return {
    id: reversal.id,
    payout_id: reversal.payout.id,
    order_id: reversal.payout.order_id,
    amount: reversal.amount,
    remaining: fromMinor(remaining, currency),
    created_at: reversal.created_at.toISOString(),
  }
}

const toDuePayout = (payout: PayoutRow): DuePayoutDto => ({
  id: payout.id,
  display_id: payout.display_id ?? null,
  order_id: payout.order_id,
  amount: payout.amount,
  created_at: payout.created_at.toISOString(),
})

/** Groups open payouts and debits into one balance per vendor and currency. */
export function buildBalances({ payouts, reversals, recovered, owners }: BalanceInput): readonly SellerBalanceDto[] {
  return owners.flatMap((owner) => {
    const ownPayouts = payouts.filter((payout) => payout.account_id === owner.accountId)
    const ownReversals = reversals.filter((reversal) => reversal.payout.account_id === owner.accountId)
    const currencies = unique([
      ...ownPayouts.map((payout) => payout.currency_code),
      ...ownReversals.map((reversal) => reversal.payout.currency_code),
    ])
    return currencies.map((currency): SellerBalanceDto => {
      const duePayouts = ownPayouts.filter((payout) => payout.currency_code === currency).map(toDuePayout).sort(byDate)
      const openDebits = ownReversals
        .filter((reversal) => reversal.payout.currency_code === currency)
        .map((reversal) => toOpenDebit(reversal, recovered.get(reversal.id) ?? 0))
        .filter((debit) => debit.remaining > 0)
        .sort(byDate)
      const due = sumMinor(duePayouts.map((payout) => payout.amount), currency)
      const debits = sumMinor(openDebits.map((debit) => debit.remaining), currency)
      return {
        seller_id: owner.sellerId,
        seller_name: owner.sellerName,
        currency_code: currency,
        payout_count: duePayouts.length,
        due: fromMinor(due, currency),
        debits: fromMinor(debits, currency),
        net: fromMinor(Math.max(0, due - debits), currency),
        has_bank_details: canReceiveBankTransfer(owner.bankDetails),
        payouts: duePayouts,
        open_debits: openDebits,
      }
    })
  })
}

interface LoadedBalances {
  readonly balances: readonly SellerBalanceDto[]
  readonly owners: readonly PayoutAccountOwner[]
}

/** Everything waiting to be paid or recovered. Pass an owner to read one vendor only. */
export async function loadBalances(container: MedusaContainer, owner?: PayoutAccountOwner): Promise<LoadedBalances> {
  const manual = container.resolve<ManualPayoutModuleService>(MANUAL_PAYOUT_MODULE)
  const [payouts, reversals] = await Promise.all([
    fetchAll(container, {
      entity: "payout",
      fields: ["id", "display_id", "order_id", "account_id", "amount", "currency_code", "created_at"],
      filters: { status: PayoutStatus.PROCESSING, ...(owner ? { account_id: owner.accountId } : {}) },
      row: payoutRow,
    }),
    fetchAll(container, {
      entity: "payout_reversal",
      fields: ["id", "amount", "created_at", "payout.id", "payout.order_id", "payout.account_id", "payout.currency_code"],
      filters: { status: PayoutStatus.PROCESSING, ...(owner ? { payout: { account_id: owner.accountId } } : {}) },
      row: reversalRow,
    }),
  ])
  const accountIds = [...payouts.map((payout) => payout.account_id), ...reversals.map((reversal) => reversal.payout.account_id)]
  const owners = owner ? [owner] : await getOwners(container, accountIds)
  const recovered = await manual.getRecoveredAmounts(reversals.map((reversal) => reversal.id))
  return { balances: buildBalances({ payouts, reversals, recovered, owners }), owners }
}

/** Drops the row details for the overview table. */
export function toBalanceSummary({ payouts: _payouts, open_debits: _debits, ...summary }: SellerBalanceDto): BalanceDto {
  return summary
}
