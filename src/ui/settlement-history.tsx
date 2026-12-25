import { Badge, Button, Drawer, Skeleton, Table, Text } from "@medusajs/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import {
  PAYMENT_METHOD_LABELS,
  type SettlementDto,
  type SettlementResponse,
  type SettlementsResponse,
} from "../lib/api-types"
import { DetailRow } from "./detail-row"
import { formatDate, formatDateTime, formatMoney, shortId, toMessage } from "./format"

const PAGE_SIZE = 20

interface SettlementHistoryProps<T extends SettlementDto> {
  readonly queryKey: readonly string[]
  readonly showVendor: boolean
  readonly fetchPage: (input: { readonly limit: number; readonly offset: number }) => Promise<SettlementsResponse<T>>
  readonly fetchOne: (id: string) => Promise<SettlementResponse<T>>
  /** Extra content under the details, such as the admin's void form. */
  readonly renderExtra?: (settlement: T, close: () => void) => ReactNode
}

const SettlementBadge = ({ settlement }: { readonly settlement: SettlementDto }) => {
  if (settlement.status === "voided") return <Badge size="2xsmall" color="red">Voided</Badge>
  if (settlement.kind === "repayment") return <Badge size="2xsmall" color="blue">Repayment</Badge>
  return <Badge size="2xsmall" color="green">Paid</Badge>
}

const SettlementDetails = ({ settlement }: { readonly settlement: SettlementResponse["settlement"] }) => {
  const money = (amount: number): string => formatMoney(amount, settlement.currency_code)
  const isPayment = settlement.kind === "payment"
  return (
    <div className="flex flex-col gap-y-3">
      <DetailRow label="Status"><SettlementBadge settlement={settlement} /></DetailRow>
      <DetailRow label="Date">{formatDate(settlement.paid_on)}</DetailRow>
      <DetailRow label="Method">{PAYMENT_METHOD_LABELS[settlement.method]}</DetailRow>
      <DetailRow label="Reference (UTR)">{settlement.reference ?? "-"}</DetailRow>
      {settlement.account_last4 ? (
        <DetailRow label="Account">{`${settlement.bank_name ?? "Bank"} ••${settlement.account_last4}`}</DetailRow>
      ) : null}
      {isPayment ? <DetailRow label="Orders total">{money(settlement.gross)}</DetailRow> : null}
      {isPayment && settlement.debits > 0 ? <DetailRow label="Refunds recovered">{`- ${money(settlement.debits)}`}</DetailRow> : null}
      {settlement.deduction > 0 ? (
        <DetailRow label={`Deduction: ${settlement.deduction_reason ?? ""}`}>{`- ${money(settlement.deduction)}`}</DetailRow>
      ) : null}
      <DetailRow label={isPayment ? "Paid to vendor" : "Received from vendor"} strong>{money(settlement.net)}</DetailRow>
      {settlement.void_reason ? (
        <DetailRow label="Voided">
          {`${settlement.void_reason}${settlement.voided_at ? ` (${formatDateTime(settlement.voided_at)})` : ""}`}
        </DetailRow>
      ) : null}
      <Table>
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell>Order</Table.HeaderCell>
            <Table.HeaderCell>Type</Table.HeaderCell>
            <Table.HeaderCell className="text-right">Amount</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {settlement.lines.map((line) => (
            <Table.Row key={line.id}>
              <Table.Cell>{shortId(line.order_id)}</Table.Cell>
              <Table.Cell>{line.type === "payout" ? "Order payout" : "Refund"}</Table.Cell>
              <Table.Cell className="text-right">{`${line.type === "payout" ? "" : "- "}${money(line.amount)}`}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
    </div>
  )
}

/** The list of recorded payments, used by both panels. */
export function SettlementHistory<T extends SettlementDto>({
  queryKey,
  showVendor,
  fetchPage,
  fetchOne,
  renderExtra,
}: SettlementHistoryProps<T>) {
  const [page, setPage] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const close = () => setOpenId(null)

  const list = useQuery({
    queryKey: [...queryKey, "list", page],
    queryFn: () => fetchPage({ limit: PAGE_SIZE, offset: page * PAGE_SIZE }),
    placeholderData: keepPreviousData,
  })
  const detail = useQuery({
    queryKey: [...queryKey, "detail", openId],
    queryFn: () => fetchOne(openId ?? ""),
    enabled: openId !== null,
  })

  if (list.isLoading) return <Skeleton className="m-6 h-32" />
  if (list.error) return <Text size="small" className="text-ui-fg-error px-6 py-4">{toMessage(list.error)}</Text>

  const settlements = list.data?.settlements ?? []
  const count = list.data?.count ?? 0
  if (count === 0) {
    return <Text size="small" className="text-ui-fg-subtle px-6 py-8 text-center">No payments recorded yet.</Text>
  }

  const pageCount = Math.ceil(count / PAGE_SIZE)
  const settlement = detail.data?.settlement
  return (
    <>
      <Table data-testid="manual-payout-history">
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell>Date</Table.HeaderCell>
            {showVendor ? <Table.HeaderCell>Vendor</Table.HeaderCell> : null}
            <Table.HeaderCell>Reference</Table.HeaderCell>
            <Table.HeaderCell>Status</Table.HeaderCell>
            <Table.HeaderCell className="text-right">Amount</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {settlements.map((row) => (
            <Table.Row
              key={row.id}
              className="cursor-pointer"
              onClick={() => setOpenId(row.id)}
              data-testid={`manual-payout-settlement-${row.id}`}
            >
              <Table.Cell>{formatDate(row.paid_on)}</Table.Cell>
              {showVendor ? <Table.Cell>{row.seller_name}</Table.Cell> : null}
              <Table.Cell>{row.reference ?? "-"}</Table.Cell>
              <Table.Cell><SettlementBadge settlement={row} /></Table.Cell>
              <Table.Cell className="text-right">{formatMoney(row.net, row.currency_code)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>
      <Table.Pagination
        count={count}
        pageSize={PAGE_SIZE}
        pageIndex={page}
        pageCount={pageCount}
        canPreviousPage={page > 0}
        canNextPage={page < pageCount - 1}
        previousPage={() => setPage((current) => current - 1)}
        nextPage={() => setPage((current) => current + 1)}
      />
      <Drawer open={openId !== null} onOpenChange={(open) => (open ? undefined : close())}>
        <Drawer.Content data-testid="manual-payout-settlement-drawer">
          <Drawer.Header>
            <Drawer.Title>Payment details</Drawer.Title>
            <Drawer.Description>{settlement?.seller_name ?? ""}</Drawer.Description>
          </Drawer.Header>
          <Drawer.Body className="flex flex-col gap-y-6 overflow-y-auto">
            {detail.isLoading ? <Skeleton className="h-48" /> : null}
            {detail.error ? <Text size="small" className="text-ui-fg-error">{toMessage(detail.error)}</Text> : null}
            {settlement ? <SettlementDetails settlement={settlement} /> : null}
            {settlement && renderExtra ? renderExtra(settlement, close) : null}
          </Drawer.Body>
          <Drawer.Footer>
            <Button size="small" variant="secondary" onClick={close}>Close</Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer>
    </>
  )
}
