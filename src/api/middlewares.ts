import { type MiddlewareRoute, defineMiddlewares } from "@medusajs/framework/http"
import { requirePermission } from "@mercurjs/core/api/utils/permissions-middleware"
import { keepIfsc, validateBankFields } from "./bank-fields-middleware"

const ADMIN_VIEW = [
  "/admin/manual-payouts/balances",
  "/admin/manual-payouts/balances/:sellerId",
  "/admin/manual-payouts/settlements",
  "/admin/manual-payouts/settlements/:id",
  "/admin/manual-payouts/settings",
]

const ADMIN_EDIT = [
  "/admin/manual-payouts/settlements",
  "/admin/manual-payouts/settlements/:id/void",
  "/admin/manual-payouts/repayments",
  "/admin/manual-payouts/settings",
  "/admin/manual-payouts/settings/run",
]

const VENDOR_VIEW = [
  "/vendor/manual-payouts/balance",
  "/vendor/manual-payouts/settlements",
  "/vendor/manual-payouts/settlements/:id",
]

const protect = (matcher: string, method: "GET" | "POST", right: "view" | "edit"): MiddlewareRoute => ({
  matcher,
  method: [method],
  middlewares: [requirePermission("payouts", right)],
})

export default defineMiddlewares({
  routes: [
    ...ADMIN_VIEW.map((matcher) => protect(matcher, "GET", "view")),
    ...ADMIN_EDIT.map((matcher) => protect(matcher, "POST", "edit")),
    // The export holds full bank account numbers, so it needs the right to pay.
    protect("/admin/manual-payouts/export", "GET", "edit"),
    ...VENDOR_VIEW.map((matcher) => protect(matcher, "GET", "view")),
    // Mercur's own routes, which also carry this plugin's bank name and IFSC fields.
    { matcher: "/vendor/sellers", method: ["POST"], middlewares: [validateBankFields] },
    { matcher: "/vendor/sellers/:id/payment-details", method: ["POST"], middlewares: [validateBankFields, keepIfsc] },
    { matcher: "/admin/sellers/:id/payment-details", method: ["POST"], middlewares: [validateBankFields, keepIfsc] },
  ],
})
