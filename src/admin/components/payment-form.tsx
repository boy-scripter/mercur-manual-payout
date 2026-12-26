import { Button, Checkbox, Copy, Heading, InlineTip, Input, Table, Text, toast } from "@medusajs/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { BANK_TRANSFER_METHODS, type BankDetailsDto, type SellerBalanceDto } from "../../lib/api-types"
import { DetailRow } from "../../ui/detail-row"
import { InfoRow } from "../../ui/info-row"
import { formatDate, formatDateTime, formatMoney, shortId, toMessage } from "../../ui/format"
import { ROOT_KEY, manualPayouts } from "../lib/client"
import { Field, TransferFields, createTransferValues } from "./transfer-fields"

// Only for the on-screen figure. The server calculates the real one and refuses a different amount.
const ROUNDING = 1000
const round = (amount: number): number => Math.round(amount * ROUNDING) / ROUNDING

const BankDetails = ({ details }: { readonly details: BankDetailsDto | null }) => {
  const rows = [
    ["Account holder", details?.holder_name],
    ["Bank", details?.bank_name],
    ["Account number", details?.account_number],
    ["IFSC", details?.ifsc],
  ] as const
  return (
    <div className="bg-ui-bg-subtle flex flex-col gap-y-1 rounded-lg p-4" data-testid="manual-payout-bank-details">
      <Heading level="h3">Pay to</Heading>
      {rows.map(([label, value]) => (
        <InfoRow key={label} label={label}>
          {value ? <span className="flex items-center gap-x-2">{value}<Copy content={value} /></span> : "Missing"}
        </InfoRow>
      ))}
      {details?.updated_at ? (
        <Text size="xsmall" className="text-ui-fg-muted">
          {`Last changed ${formatDateTime(details.updated_at)}. If this is recent, confirm it with the vendor before you pay.`}
        </Text>
      ) : null}
    </div>
  )
}

interface PaymentFormProps {
  readonly balance: SellerBalanceDto
  readonly bankDetails: BankDetailsDto | null
  readonly onDone: () => void
}

export const PaymentForm = ({ balance, bankDetails, onDone }: PaymentFormProps) => {
  const queryClient = useQueryClient()
  const currency = balance.currency_code
  const money = (amount: number): string => formatMoney(amount, currency)

  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set(balance.payouts.map((payout) => payout.id)))
  const [deductionText, setDeductionText] = useState("")
  const [deductionReason, setDeductionReason] = useState("")
  const [transfer, setTransfer] = useState(createTransferValues)

  const selected = balance.payouts.filter((payout) => selectedIds.has(payout.id))
  const gross = round(selected.reduce((total, payout) => total + payout.amount, 0))
  const deduction = Number(deductionText || 0)
  const isDeductionValid = deduction >= 0 && deduction <= gross
  const debits = isDeductionValid ? round(Math.min(balance.debits, gross - deduction)) : 0
  const net = round(gross - deduction - debits)
  const carriedForward = round(balance.debits - debits)

  const save = useMutation({
    mutationFn: () =>
      manualPayouts.settlements.mutate({
        seller_id: balance.seller_id,
        currency_code: currency,
        payout_ids: selected.map((payout) => payout.id),
        deduction,
        expected_net: net,
        method: transfer.method,
        paid_on: transfer.paidOn,
        ...(deduction > 0 ? { deduction_reason: deductionReason } : {}),
        ...(transfer.reference.trim() ? { reference: transfer.reference } : {}),
        ...(transfer.note.trim() ? { note: transfer.note } : {}),
      }),
    onSuccess: async () => {
      toast.success(`Payment of ${money(net)} recorded`)
      onDone()
      await queryClient.invalidateQueries({ queryKey: ROOT_KEY })
    },
    onError: (error) => toast.error(toMessage(error)),
  })

  const toggle = (id: string) => {
    const next = new Set(selectedIds)
    if (!next.delete(id)) next.add(id)
    setSelectedIds(next)
  }
  const isAllSelected = selected.length === balance.payouts.length
  const toggleAll = () => setSelectedIds(new Set(isAllSelected ? [] : balance.payouts.map((payout) => payout.id)))

  const isBlockedByBank = net > 0 && BANK_TRANSFER_METHODS.includes(transfer.method) && !balance.has_bank_details
  const hasReference = net === 0 || transfer.reference.trim() !== ""
  const hasReason = deduction === 0 || deductionReason.trim() !== ""
  const canSave = selected.length > 0 && isDeductionValid && hasReference && hasReason && transfer.paidOn !== "" && !isBlockedByBank

  return (
    <div className="flex flex-col gap-y-6">
      <BankDetails details={bankDetails} />
      {isBlockedByBank ? (
        <InlineTip label="Bank details missing or not valid" variant="warning">
          An account holder, account number and valid IFSC are needed. The vendor can add them in their store settings, or you can on the vendor's store page.
        </InlineTip>
      ) : null}

      <Table data-testid="manual-payout-due-orders">
        <Table.Header>
          <Table.Row>
            <Table.HeaderCell>
              <Checkbox checked={isAllSelected} onCheckedChange={toggleAll} aria-label="Select all" data-testid="manual-payout-select-all" />
            </Table.HeaderCell>
            <Table.HeaderCell>Payout</Table.HeaderCell>
            <Table.HeaderCell>Order</Table.HeaderCell>
            <Table.HeaderCell>Due since</Table.HeaderCell>
            <Table.HeaderCell className="text-right">Amount</Table.HeaderCell>
          </Table.Row>
        </Table.Header>
        <Table.Body>
          {balance.payouts.map((payout) => (
            <Table.Row key={payout.id}>
              <Table.Cell>
                <Checkbox
                  checked={selectedIds.has(payout.id)}
                  onCheckedChange={() => toggle(payout.id)}
                  aria-label={`Select payout ${payout.display_id ?? payout.id}`}
                  data-testid={`manual-payout-select-${payout.id}`}
                />
              </Table.Cell>
              <Table.Cell>{payout.display_id ? `#${payout.display_id}` : shortId(payout.id)}</Table.Cell>
              <Table.Cell>{shortId(payout.order_id)}</Table.Cell>
              <Table.Cell>{formatDate(payout.created_at)}</Table.Cell>
              <Table.Cell className="text-right">{money(payout.amount)}</Table.Cell>
            </Table.Row>
          ))}
        </Table.Body>
      </Table>

      <div className="flex gap-x-4">
        <Field id="manual-payout-deduction" label="Deduction (optional)">
          <Input
            id="manual-payout-deduction"
            type="number"
            min={0}
            step="any"
            value={deductionText}
            onChange={(event) => setDeductionText(event.target.value)}
            data-testid="manual-payout-deduction"
          />
        </Field>
        <Field id="manual-payout-deduction-reason" label="Reason (shown to the vendor)">
          <Input
            id="manual-payout-deduction-reason"
            placeholder="For example: TDS"
            disabled={deduction === 0}
            value={deductionReason}
            onChange={(event) => setDeductionReason(event.target.value)}
            data-testid="manual-payout-deduction-reason"
          />
        </Field>
      </div>
      {!isDeductionValid ? (
        <Text size="small" className="text-ui-fg-error">The deduction must be between 0 and the selected total.</Text>
      ) : null}

      <div className="flex flex-col gap-y-2" data-testid="manual-payout-summary">
        <DetailRow label={`Selected orders (${selected.length})`}>{money(gross)}</DetailRow>
        {deduction > 0 ? <DetailRow label="Deduction">{`- ${money(deduction)}`}</DetailRow> : null}
        {debits > 0 ? <DetailRow label="Refunds to recover">{`- ${money(debits)}`}</DetailRow> : null}
        <DetailRow label="Amount to transfer" strong>{money(net)}</DetailRow>
        {carriedForward > 0 ? <DetailRow label="Refunds left for the next payment">{money(carriedForward)}</DetailRow> : null}
      </div>

      <TransferFields values={transfer} onChange={setTransfer} />
      <Text size="small" className="text-ui-fg-subtle">
        This only records the payment. Make the bank transfer first.
      </Text>
      <Button disabled={!canSave} isLoading={save.isPending} onClick={() => save.mutate()} data-testid="manual-payout-save">
        {`Record payment of ${money(net)}`}
      </Button>
    </div>
  )
}
