import { model } from "@medusajs/framework/utils"

/** One row for the whole marketplace. The hold default matches DEFAULT_HOLD_DAYS. */
export const ManualPayoutSetting = model.define("manual_payout_setting", {
  id: model.id({ prefix: "mpset" }).primaryKey(),
  enabled: model.boolean().default(true),
  hold_days: model.number().default(7),
  /** Minutes between scheduled passes. Matches DEFAULT_CHECK_MINUTES. */
  check_minutes: model.number().default(15),
  /** Orders delivered before this are ignored: they were settled before the plugin was installed. */
  start_date: model.dateTime(),
  delivery_cursor: model.dateTime().nullable(),
  refund_cursor: model.dateTime().nullable(),
  last_run_at: model.dateTime().nullable(),
  last_error: model.text().nullable(),
})
