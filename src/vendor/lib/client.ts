import { createClient, vendorAuth } from "@mercurjs/client"
import type { SettlementResponse, SettlementsResponse, VendorBalancesResponse } from "../../lib/api-types"

// Provided by the host dashboard build.
declare const __BACKEND_URL__: string

interface ManualPayoutVendorClient {
  readonly vendor: {
    readonly manualPayouts: {
      readonly balance: { query(): Promise<VendorBalancesResponse> }
      readonly settlements: {
        query(input: { readonly limit: number; readonly offset: number }): Promise<SettlementsResponse>
        readonly $id: { query(input: { readonly $id: string }): Promise<SettlementResponse> }
      }
    }
  }
}

const client: ManualPayoutVendorClient = createClient({
  baseUrl: typeof __BACKEND_URL__ === "undefined" ? "" : __BACKEND_URL__,
  auth: vendorAuth(),
})

export const manualPayouts = client.vendor.manualPayouts
