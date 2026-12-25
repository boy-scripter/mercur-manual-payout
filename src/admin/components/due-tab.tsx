import { Badge, Button, Drawer, Skeleton, Table, Tabs, Text, toast } from "@medusajs/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import type { BalanceDto } from "../../lib/api-types"
import { formatMoney, toMessage } from "../../ui/format"
import { BALANCES_KEY, manualPayouts } from "../lib/client"
import { PaymentForm } from "./payment-form"
import { RepaymentForm } from "./repayment-form"

function downloadCsv(filename: string, csv: string): void {
  // The byte order mark makes Excel read vendor names as UTF-8.
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

const SellerDrawer = ({ target, onClose }: { readonly target: BalanceDto; readonly onClose: () => void }) => {
  const query = useQuery({
    queryKey: [...BALANCES_KEY, target.seller_id],
    queryFn: () => manualPayouts.balances.$sellerId.query({ $sellerId: target.seller_id }),
    // Money screen: never start from an old copy.
    gcTime: 0,
  })
  const balance = query.data?.balances.find((row) => row.currency_code === target.currency_code)
  const hasPayouts = !!balance && balance.payouts.length > 0
  const hasDebits = !!balance && balance.debits > 0
  // A new key resets the form when the open orders change, so an old selection is never submitted.
  const formKey = balance ? [...balance.payouts, ...balance.open_debits].map((row) => row.id).join() : ""

  return (
    <Drawer open onOpenChange={(open) => (open ? undefined : onClose())}>
      <Drawer.Content data-testid="manual-payout-seller-drawer">
        <Drawer.Header>
          <Drawer.Title>{target.seller_name}</Drawer.Title>
          <Drawer.Description>{`Vendor payment in ${target.currency_code.toUpperCase()}`}</Drawer.Description>
        </Drawer.Header>
        <Drawer.Body className="overflow-y-auto">
          {query.isLoading ? <Skeleton className="h-64" /> : null}
          {query.error ? <Text size="small" className="text-ui-fg-error">{toMessage(query.error)}</Text> : null}
          {balance ? (
            <Tabs key={formKey} defaultValue={hasPayouts ? "pay" : "repay"}>
              <Tabs.List>
                <Tabs.Trigger value="pay" disabled={!hasPayouts}>Pay vendor</Tabs.Trigger>
                <Tabs.Trigger value="repay" disabled={!hasDebits}>Repayment</Tabs.Trigger>
              </Tabs.List>
              <Tabs.Content value="pay" className="pt-4">
                <PaymentForm balance={balance} bankDetails={query.data?.bank_details ?? null} onDone={onClose} />
              </Tabs.Content>
              <Tabs.Content value="repay" className="pt-4">
                <RepaymentForm balance={balance} onDone={onClose} />
              </Tabs.Content>
            </Tabs>
          ) : null}
        </Drawer.Body>
      </Drawer.Content>
    </Drawer>
  )
}

export const DueTab = () => {
  const [target, setTarget] = useState<BalanceDto | null>(null)
  const query = useQuery({ queryKey: BALANCES_KEY, queryFn: () => manualPayouts.balances.query() })
  const exportCsv = useMutation({
    mutationFn: () => manualPayouts.export.query(),
    onSuccess: ({ filename, csv }) => downloadCsv(filename, csv),
    onError: (error) => toast.error(toMessage(error)),
  })

  if (query.isLoading) return <Skeleton className="m-6 h-32" />
  if (query.error) return <Text size="small" className="text-ui-fg-error px-6 py-4">{toMessage(query.error)}</Text>

  const balances = query.data?.balances ?? []
  if (balances.length === 0) {
    return (
      <Text size="small" className="text-ui-fg-subtle px-6 py-8 text-center">
        Nothing to pay. Orders appear here after delivery and the hold period.
      </Text>
    )
  }

  return (
    <>
      <div className="flex justify-end px-6 py-3">
        <Button
          size="small"
          variant="secondary"
          isLoading={exportCsv.isPending}
          onClick={() => exportCsv.mutate()}
          data-testid="manual-payout-export"
        >
          Export CSV
        </Button>
      </div>
      <Table data-testid="manual-payout-balances">
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell>Vendor</Table.HeaderCell>
            <Table.HeaderCell>Orders</Table.HeaderCell>
            <Table.HeaderCell>Bank details</Table.HeaderCell>
            <Table.HeaderCell className="text-right">Due</Table.HeaderCell>
            <Table.HeaderCell className="text-right">Refunds</Table.HeaderCell>
            <Table.HeaderCell className="text-right">To pay</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {balances.map((balance) => (
            <Table.Row
              key={`${balance.seller_id}-${balance.currency_code}`}
              className="cursor-pointer"
              onClick={() => setTarget(balance)}
              data-testid={`manual-payout-balance-${balance.seller_id}`}
            >
              <Table.Cell>{balance.seller_name}</Table.Cell>
              <Table.Cell>{balance.payout_count}</Table.Cell>
              <Table.Cell>
                <Badge size="2xsmall" color={balance.has_bank_details ? "green" : "orange"}>
                  {balance.has_bank_details ? "Ready" : "Missing"}
                </Badge>
              </Table.Cell>
              <Table.Cell className="text-right">{formatMoney(balance.due, balance.currency_code)}</Table.Cell>
              <Table.Cell className="text-right">{formatMoney(balance.debits, balance.currency_code)}</Table.Cell>
              <Table.Cell className="text-right font-medium">{formatMoney(balance.net, balance.currency_code)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
      {target ? <SellerDrawer target={target} onClose={() => setTarget(null)} /> : null}
    </>
  )
}
