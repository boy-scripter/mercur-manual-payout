import { Module } from "@medusajs/framework/utils"
import { MANUAL_PAYOUT_MODULE } from "../../lib/constants"
import ManualPayoutModuleService from "./service"

export default Module(MANUAL_PAYOUT_MODULE, { service: ManualPayoutModuleService })
export { ManualPayoutModuleService }
