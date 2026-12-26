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
    /** Mercur's own route. The extra fields are saved by this plugin. */
    readonly sellers: {
      readonly $id: {
        readonly paymentDetails: {
          mutate(input: {
            readonly $id: string
            readonly country_code: string
            readonly additional_data: { readonly bank_name: string; readonly ifsc: string }
          }): Promise<unknown>
        }
      }
    }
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
export const sellerPaymentDetails = client.admin.sellers.$id.paymentDetails

/** Query key of Mercur's own store pages. */
export const MERCUR_SELLERS_KEY = ["sellers"] as const

export const ROOT_KEY = ["manual-payouts"] as const
export const HISTORY_KEY = [...ROOT_KEY, "history"] as const
export const SETTINGS_KEY = [...ROOT_KEY, "settings"] as const
export const BALANCES_KEY = [...ROOT_KEY, "balances"] as const
