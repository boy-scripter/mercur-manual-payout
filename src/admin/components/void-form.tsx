import { Button, Input, Text, toast } from "@medusajs/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import type { AdminSettlementDto } from "../../lib/api-types"
import { DetailRow } from "../../ui/detail-row"
import { toMessage } from "../../ui/format"
import { ROOT_KEY, manualPayouts } from "../lib/client"
import { Field } from "./transfer-fields"

interface VoidFormProps {
  readonly settlement: AdminSettlementDto
  readonly onDone: () => void
}

/** Admin-only part of the payment details: who recorded it, the internal note, and voiding. */
export const VoidForm = ({ settlement, onDone }: VoidFormProps) => {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState("")
  const save = useMutation({
    mutationFn: () => manualPayouts.settlements.$id.void.mutate({ $id: settlement.id, reason }),
    onSuccess: async () => {
      toast.success("Payment voided. Its orders are due again.")
      onDone()
      await queryClient.invalidateQueries({ queryKey: ROOT_KEY })
    },
    onError: (error) => toast.error(toMessage(error)),
  })

  return (
    <div className="border-ui-border-base flex flex-col gap-y-3 border-t pt-4">
      <DetailRow label="Recorded by">{settlement.created_by ?? "-"}</DetailRow>
      {settlement.voided_by ? <DetailRow label="Voided by">{settlement.voided_by}</DetailRow> : null}
      {settlement.note ? <DetailRow label="Internal note">{settlement.note}</DetailRow> : null}
      {settlement.status === "recorded" ? (
        <>
          <Text size="small" className="text-ui-fg-subtle">
            Void this only if the transfer bounced or was recorded by mistake. The vendor can see the reason.
          </Text>
          <Field id="manual-payout-void-reason" label="Reason">
            <Input
              id="manual-payout-void-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              data-testid="manual-payout-void-reason"
            />
          </Field>
          <Button
            size="small"
            variant="danger"
            disabled={reason.trim() === ""}
            isLoading={save.isPending}
            onClick={() => save.mutate()}
            data-testid="manual-payout-void"
          >
            Void payment
          </Button>
        </>
      ) : null}
    </div>
  )
}
