import { CurrencyDollar } from "@medusajs/icons"
import { Container, Heading, InlineTip, Skeleton, Text } from "@medusajs/ui"
import type { RouteConfig } from "@mercurjs/dashboard-sdk"
import { useQuery } from "@tanstack/react-query"
import type { SellerBalanceDto } from "../../../lib/api-types"
import { DetailRow } from "../../../ui/detail-row"
import { formatMoney, toMessage } from "../../../ui/format"
import { SettlementHistory } from "../../../ui/settlement-history"
import { manualPayouts } from "../../lib/client"

export const config: RouteConfig = {
  label: "Payments",
  icon: CurrencyDollar,
  rank: 21,
}

const BALANCE_KEY = ["manual-payouts", "balance"]
const HISTORY_KEY = ["manual-payouts", "history"]

const BalanceSummary = ({ balance }: { readonly balance: SellerBalanceDto }) => {
  const money = (amount: number): string => formatMoney(amount, balance.currency_code)
  return (
    <div className="flex flex-col gap-y-2 px-6 py-4" data-testid="manual-payout-balance">
      <DetailRow label={`Orders waiting for payment (${balance.payout_count})`}>{money(balance.due)}</DetailRow>
      {balance.debits > 0 ? <DetailRow label="Refunds to be deducted">{`- ${money(balance.debits)}`}</DetailRow> : null}
      <DetailRow label="Expected payment" strong>{money(balance.net)}</DetailRow>
      {!balance.has_bank_details ? (
        <InlineTip label="Add your bank details" variant="warning">
          Enter the account holder, account number and IFSC under Payment Details in your store settings to be paid.
        </InlineTip>
      ) : null}
    </div>
  )
}

export default function VendorPaymentsPage() {
  const balance = useQuery({ queryKey: BALANCE_KEY, queryFn: () => manualPayouts.balance.query() })
  const balances = balance.data?.balances ?? []

  return (
    <div className="flex flex-col gap-y-3" data-testid="vendor-manual-payouts-page">
      <Container className="divide-y p-0">
        <div className="px-6 py-4">
          <Heading level="h1">Payments</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Delivered orders are added after the hold period and paid to your bank account.
          </Text>
        </div>
        {balance.isLoading ? <Skeleton className="m-6 h-16" /> : null}
        {balance.error ? <Text size="small" className="text-ui-fg-error px-6 py-4">{toMessage(balance.error)}</Text> : null}
        {balance.isSuccess && balances.length === 0 ? (
          <Text size="small" className="text-ui-fg-subtle px-6 py-4">No orders are waiting for payment.</Text>
        ) : null}
        {balances.map((row) => <BalanceSummary key={row.currency_code} balance={row} />)}
      </Container>
      <Container className="divide-y p-0">
        <div className="px-6 py-4"><Heading level="h2">Payment history</Heading></div>
        <SettlementHistory
          queryKey={HISTORY_KEY}
          showVendor={false}
          fetchPage={(input) => manualPayouts.settlements.query(input)}
          fetchOne={(id) => manualPayouts.settlements.$id.query({ $id: id })}
        />
      </Container>
    </div>
  )
}
