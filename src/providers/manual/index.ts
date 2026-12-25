import { ModuleProvider } from "@medusajs/framework/utils"
import { MercurModules } from "@mercurjs/types"
import ManualPayoutProvider from "./service"

export default ModuleProvider(MercurModules.PAYOUT, { services: [ManualPayoutProvider] })
