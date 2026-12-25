import { Button, Heading, Input, Text, toast } from "@medusajs/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import type { SellerBalanceDto } from "../../lib/api-types"
import { formatMoney, toMessage } from "../../ui/format"
import { ROOT_KEY, manualPayouts } from "../lib/client"
import { Field, TransferFields, createTransferValues } from "./transfer-fields"

interface RepaymentFormProps {
  readonly balance: SellerBalanceDto
  readonly onDone: () => void
}

/** For a vendor who sends the refund share back instead of having it taken off the next payment. */
export const RepaymentForm = ({ balance, onDone }: RepaymentFormProps) => {
  const queryClient = useQueryClient()
  const [amountText, setAmountText] = useState(String(balance.debits))
  const [transfer, setTransfer] = useState(createTransferValues)
  const amount = Number(amountText)
  const canSave = amount > 0 && amount <= balance.debits && transfer.reference.trim() !== "" && transfer.paidOn !== ""

  const save = useMutation({
    mutationFn: () =>
      manualPayouts.repayments.mutate({
        seller_id: balance.seller_id,
        currency_code: balance.currency_code,
        amount,
        method: transfer.method,
        reference: transfer.reference,
        paid_on: transfer.paidOn,
        ...(transfer.note.trim() ? { note: transfer.note } : {}),
      }),
    onSuccess: async () => {
      toast.success("Repayment recorded")
      onDone()
      await queryClient.invalidateQueries({ queryKey: ROOT_KEY })
    },
    onError: (error) => toast.error(toMessage(error)),
  })

  return (
    <div className="flex flex-col gap-y-4">
      <div>
        <Heading level="h3">Vendor paid us back</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          {`Refunds still to recover: ${formatMoney(balance.debits, balance.currency_code)}. Without a repayment they are taken off the next payment.`}
        </Text>
      </div>
      <Field id="manual-payout-repayment-amount" label="Amount received">
        <Input
          id="manual-payout-repayment-amount"
          type="number"
          min={0}
          max={balance.debits}
          step="any"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          data-testid="manual-payout-repayment-amount"
        />
      </Field>
      <TransferFields values={transfer} onChange={setTransfer} />
      <Button
        variant="secondary"
        disabled={!canSave}
        isLoading={save.isPending}
        onClick={() => save.mutate()}
        data-testid="manual-payout-repayment-save"
      >
        Record repayment
      </Button>
    </div>
  )
}
