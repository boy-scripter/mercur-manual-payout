# @xross-dev/mercur-manual-payout

A Mercur payout provider for teams that pay vendors **offline** (NEFT, RTGS, IMPS, UPI, cheque, cash).
The plugin works out who is owed what. Your team makes the bank transfer, then records the UTR.
**The plugin never moves money.**

Needs Mercur `>=2.4.1` and Medusa `>=2.22.3 <2.24.0`.

## Install

```ts
// medusa-config.ts
export default defineConfig(withMercur({
  plugins: [{ resolve: "@xross-dev/mercur-manual-payout", options: {} }],
  modules: [
    {
      resolve: "@mercurjs/core/modules/payout",
      options: {
        providers: [{ resolve: "@xross-dev/mercur-manual-payout/providers/manual", id: "manual" }],
      },
    },
  ],
}))
```

Then run `npx medusa db:migrate`.

- **Do not skip the `modules` entry.** Without it Mercur uses its built-in `system` provider, which marks every
  payout as paid although nobody sent money. The plugin detects this, creates nothing, and shows the error under Settings.
- Mercur allows one payout provider at a time, so this cannot run next to Stripe Connect.
- With more than one server instance, use a shared locking module (Redis or Postgres). The default lock is per process.

## How it works

1. **Due.** Every 15 minutes the plugin looks for orders that are fully delivered, past the hold period (7 days by
   default, counted from the last parcel) and whose payment is captured. It creates a Mercur payout for each
   (order total minus commission). The payout stays `processing`, which here means "waiting for our transfer".
2. **Pay.** Admin > Vendor payments > Due. Pick a vendor, select orders, make the bank transfer, enter the UTR.
   One transfer can cover many orders. An optional deduction (for example TDS) needs a reason, which the vendor sees.
3. **Paid.** The payouts become `paid` and the vendor sees the payment under Payments.

| Case | What happens |
|---|---|
| Refund before you pay | The payout is lowered, or cancelled for a full refund |
| Refund after you paid | A debit is taken off the vendor's next payment. What does not fit is carried forward |
| Vendor sends the money back | Record it under Repayment |
| Transfer bounced or typing mistake | Void the payment with a reason. Its orders are due again; the record is kept |
| Payment not captured yet (such as COD) | The payout stays on hold and becomes due after capture |

### Protection against wrong payments
- A payout can be in one active payment only (lock plus a unique database index).
- A UTR can be used once.
- The server recalculates the amount and refuses the payment if it differs from what the admin saw.
- NEFT, RTGS and IMPS need the vendor's account holder, account number and IFSC.

## Things to know

- **Start date.** Orders delivered before the first run are ignored, because you probably paid them already. Moving the
  date back under Settings adds older orders: check that they are really unpaid.
- **Bank name and IFSC.** Mercur's forms lack both. This plugin adds them to the vendor's registration and Payment Details
  forms, and to the Payment Details card of a store in admin. They are saved in Mercur's own `bank_name` and
  `routing_number` columns. The IFSC is saved only when the country is India.
- **Workflow hooks.** The plugin uses the `paymentDetailsUpdated` hook of `updateSellerPaymentDetailsWorkflow` and the
  `sellerAccountCreated` hook of `createSellerAccountWorkflow`. Medusa allows one handler per hook, so your app cannot
  add its own handler to these two.
- **Taxes.** No TDS or GST TCS rate is built in. Finance decides and types the deduction.
- **Retry button.** Mercur's own Payouts page has a Retry button for payouts on hold. It only checks that the order is
  fulfilled, so it skips the delivery and hold checks of this plugin.
- **Excel** drops leading zeros of account numbers when it opens the CSV directly. Import that column as text.
- **Permissions.** Uses Mercur's `payouts` permission: `view` to read, `edit` to pay, void, export and change settings.

## API

| Route | Purpose |
|---|---|
| `GET /admin/manual-payouts/balances`, `/balances/:sellerId` | What is owed |
| `GET /admin/manual-payouts/export` | CSV with bank details |
| `GET, POST /admin/manual-payouts/settlements`, `GET /settlements/:id` | History, record a payment |
| `POST /admin/manual-payouts/settlements/:id/void` | Void |
| `POST /admin/manual-payouts/repayments` | Money received from a vendor |
| `GET, POST /admin/manual-payouts/settings`, `POST /settings/run` | Settings, check now |
| `GET /vendor/manual-payouts/balance`, `/settlements`, `/settlements/:id` | The vendor's own data |

Events for your own notifications: `manual_payout.settlement_recorded` and `manual_payout.settlement_voided`,
both with `{ id, seller_id }`. The plugin sends no emails itself.

## Development

```bash
bun install
bun run test
bun run typecheck
bun run build       # or: bun run dev:push, to build and yalc push
```
