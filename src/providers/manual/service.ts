import { randomUUID } from "node:crypto"
import { PayoutAccountStatus, PayoutStatus } from "@mercurjs/types"
import type {
  AccountOutput,
  CreateAccountInput,
  CreateOnboardingInput,
  CreatePayoutInput,
  IPayoutProvider,
  LinkOutput,
  PayoutOutput,
  PayoutWebhookActionInput,
  PayoutWebhookResult,
  RetrieveAccountInput,
  ReversePayoutInput,
} from "@mercurjs/types"
import { PROVIDER_PROBE_ID, PROVIDER_PROBE_KEY } from "../../lib/constants"

const toActiveAccount = (id: string, data: Record<string, unknown>): AccountOutput => ({
  id,
  status: PayoutAccountStatus.ACTIVE,
  payouts_enabled: true,
  charges_enabled: true,
  details_submitted: true,
  disabled_reason: null,
  requirements: { currently_due: [], past_due: [], pending_verification: [] },
  data,
})

const awaitingAdmin = (idempotencyKey: string | undefined): PayoutOutput => ({
  id: `manual_${idempotencyKey ?? randomUUID()}`,
  status: PayoutStatus.PROCESSING,
  data: {},
})

/**
 * Moves no money. A payout stays `processing` ("waiting for our team to transfer it") until an admin
 * records the bank transfer, and a reversal stays `processing` until it is recovered from the vendor.
 */
class ManualPayoutProvider implements IPayoutProvider {
  static readonly identifier = "manual"

  async createAccount(input: CreateAccountInput): Promise<AccountOutput> {
    return toActiveAccount(`manual_${input.context?.idempotency_key ?? randomUUID()}`, {})
  }

  async retrieveAccount(input: RetrieveAccountInput): Promise<AccountOutput> {
    return toActiveAccount(input.account.id, input.account.data)
  }

  /** There is nothing to onboard: vendors enter bank details in their own store settings. */
  async createOnboarding(input: CreateOnboardingInput): Promise<LinkOutput> {
    return { url: input.return_url, data: {} }
  }

  async createPayout(input: CreatePayoutInput): Promise<PayoutOutput> {
    return awaitingAdmin(input.context?.idempotency_key)
  }

  async reversePayout(input: ReversePayoutInput): Promise<PayoutOutput> {
    return awaitingAdmin(input.context?.idempotency_key)
  }

  /** There are no webhooks. Mercur ignores `not_supported`; the plugin uses the id to check it is active. */
  async getWebhookActionAndData(payload: PayoutWebhookActionInput): Promise<PayoutWebhookResult> {
    if (payload.data?.[PROVIDER_PROBE_KEY] !== true) return { action: "not_supported" }
    return { action: "not_supported", data: { id: PROVIDER_PROBE_ID } }
  }
}

export default ManualPayoutProvider
