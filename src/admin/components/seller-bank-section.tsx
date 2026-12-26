import { Button, Drawer, Input, Text, toast } from "@medusajs/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { IFSC_MESSAGE, INDIA } from "../../lib/api-types"
import { type SellerBankDetails, isIfscOrEmpty, readBankDetails } from "../../ui/bank-fields"
import { DetailRow } from "../../ui/detail-row"
import { toMessage } from "../../ui/format"
import { MERCUR_SELLERS_KEY, ROOT_KEY, sellerPaymentDetails } from "../lib/client"
import { Field } from "./transfer-fields"

interface BankFormProps {
  readonly details: SellerBankDetails
  readonly onDone: () => void
}

const BankForm = ({ details, onDone }: BankFormProps) => {
  const queryClient = useQueryClient()
  const [bankName, setBankName] = useState(details.bankName)
  const [ifsc, setIfsc] = useState(details.ifsc)
  const isIfscValid = isIfscOrEmpty(ifsc)
  const save = useMutation({
    mutationFn: () =>
      sellerPaymentDetails.mutate({
        $id: details.sellerId,
        country_code: INDIA,
        additional_data: { bank_name: bankName, ifsc },
      }),
    onSuccess: async () => {
      toast.success("Bank details saved")
      onDone()
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: MERCUR_SELLERS_KEY }),
        queryClient.invalidateQueries({ queryKey: ROOT_KEY }),
      ])
    },
    onError: (error) => toast.error(toMessage(error)),
  })

  return (
    <>
      <Drawer.Body className="flex flex-col gap-y-4">
        <Field id="seller-bank-name" label="Bank name">
          <Input id="seller-bank-name" value={bankName} onChange={(event) => setBankName(event.target.value)} data-testid="seller-bank-name" />
        </Field>
        <Field id="seller-ifsc" label="IFSC code">
          <Input
            id="seller-ifsc"
            placeholder="HDFC0001234"
            value={ifsc}
            onChange={(event) => setIfsc(event.target.value)}
            aria-invalid={!isIfscValid}
            data-testid="seller-ifsc"
          />
        </Field>
        {!isIfscValid ? <Text size="small" className="text-ui-fg-error">{IFSC_MESSAGE}</Text> : null}
      </Drawer.Body>
      <Drawer.Footer>
        <Button size="small" disabled={!isIfscValid} isLoading={save.isPending} onClick={() => save.mutate()} data-testid="seller-bank-save">
          Save
        </Button>
      </Drawer.Footer>
    </>
  )
}

/** Adds the Indian bank fields to the Payment Details card on Mercur's store page. */
export const SellerBankSection = ({ data }: { readonly data?: unknown }) => {
  const [isOpen, setIsOpen] = useState(false)
  const details = readBankDetails(data)
  if (!details?.isIndia) return null

  return (
    <div className="flex flex-col gap-y-2 px-6 py-4" data-testid="seller-bank-section">
      <DetailRow label="Bank">{details.bankName || "-"}</DetailRow>
      <DetailRow label="Account number">{details.accountNumber || "-"}</DetailRow>
      <DetailRow label="IFSC">{details.ifsc || "-"}</DetailRow>
      <Drawer open={isOpen} onOpenChange={setIsOpen}>
        <Drawer.Trigger asChild>
          <Button size="small" variant="secondary" className="self-start" data-testid="seller-bank-edit">Edit bank and IFSC</Button>
        </Drawer.Trigger>
        <Drawer.Content>
          <Drawer.Header>
            <Drawer.Title>Edit bank and IFSC</Drawer.Title>
          </Drawer.Header>
          <BankForm details={details} onDone={() => setIsOpen(false)} />
        </Drawer.Content>
      </Drawer>
    </div>
  )
}
