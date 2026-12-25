import { adminAuth, createClient } from "@mercurjs/client"
import type {
  AdminSettlementDto,
  BalancesResponse,
  ExportResponse,
  PaymentBody,
  RepaymentBody,
  RunResponse,
  SellerBalancesResponse,
  SettingsBody,
  SettingsResponse,
  SettlementResponse,
  SettlementsResponse,
} from "../../lib/api-types"

// Provided by the host dashboard build.
declare const __BACKEND_URL__: string

type AdminSettlementResponse = SettlementResponse<AdminSettlementDto>

/** Hand-written because a plugin has no host app to run Mercur's codegen in. `mutate` is POST, `query` is GET. */
interface ManualPayoutAdminClient {
  readonly admin: {
    readonly manualPayouts: {
      readonly balances: {
        query(): Promise<BalancesResponse>
        readonly $sellerId: { query(input: { readonly $sellerId: string }): Promise<SellerBalancesResponse> }
      }
      readonly export: { query(): Promise<ExportResponse> }
      readonly settlements: {
        query(input: { readonly limit: number; readonly offset: number }): Promise<SettlementsResponse<AdminSettlementDto>>
        mutate(input: PaymentBody): Promise<AdminSettlementResponse>
        readonly $id: {
          query(input: { readonly $id: string }): Promise<AdminSettlementResponse>
          readonly void: { mutate(input: { readonly $id: string; readonly reason: string }): Promise<AdminSettlementResponse> }
        }
      }
      readonly repayments: { mutate(input: RepaymentBody): Promise<AdminSettlementResponse> }
      readonly settings: {
        query(): Promise<SettingsResponse>
        mutate(input: SettingsBody): Promise<SettingsResponse>
        readonly run: { mutate(): Promise<RunResponse> }
      }
    }
  }
}

const client: ManualPayoutAdminClient = createClient({
  baseUrl: typeof __BACKEND_URL__ === "undefined" ? "" : __BACKEND_URL__,
  auth: adminAuth(),
})

export const manualPayouts = client.admin.manualPayouts

export const ROOT_KEY = ["manual-payouts"] as const
export const HISTORY_KEY = [...ROOT_KEY, "history"] as const
export const SETTINGS_KEY = [...ROOT_KEY, "settings"] as const
export const BALANCES_KEY = [...ROOT_KEY, "balances"] as const
