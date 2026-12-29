export const MANUAL_PAYOUT_MODULE = "manualPayout"

/** Returned by the provider's webhook handler so the plugin can prove that Mercur really uses it. */
export const PROVIDER_PROBE_KEY = "manual_payout_probe"
export const PROVIDER_PROBE_ID = "manual-payout-provider"

export const SETTINGS_ID = "mpset_default"
export const DEFAULT_HOLD_DAYS = 7
export const MAX_HOLD_DAYS = 90

/** How often the scheduled pass looks for due orders and refunds. Set in the settings, in minutes. */
export const DEFAULT_CHECK_MINUTES = 15
export const MIN_CHECK_MINUTES = 1
export const MAX_CHECK_MINUTES = 1440

/** An order is due only when every ordered unit has been delivered. */
export const REQUIRED_FULFILLMENT_STATUS = "delivered"

export const ManualPayoutEvents = {
  SETTLEMENT_RECORDED: "manual_payout.settlement_recorded",
  SETTLEMENT_VOIDED: "manual_payout.settlement_voided",
} as const
