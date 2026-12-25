import { Input, Label, Select } from "@medusajs/ui"
import type { ReactNode } from "react"
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS, type PaymentMethod } from "../../lib/api-types"
import { todayIso } from "../../ui/format"

export interface TransferValues {
  readonly method: PaymentMethod
  readonly reference: string
  readonly paidOn: string
  readonly note: string
}

export const createTransferValues = (): TransferValues => ({ method: "neft", reference: "", paidOn: todayIso(), note: "" })

interface FieldProps {
  readonly id: string
  readonly label: string
  readonly children: ReactNode
}

export const Field = ({ id, label, children }: FieldProps) => (
  <div className="flex flex-1 flex-col gap-y-1">
    <Label size="small" htmlFor={id}>{label}</Label>
    {children}
  </div>
)

interface TransferFieldsProps {
  readonly values: TransferValues
  readonly onChange: (values: TransferValues) => void
}

/** How and when the money moved. Shared by payments and repayments. */
export const TransferFields = ({ values, onChange }: TransferFieldsProps) => {
  const update = (change: Partial<TransferValues>) => onChange({ ...values, ...change })
  const selectMethod = (value: string) => {
    const method = PAYMENT_METHODS.find((candidate) => candidate === value)
    if (method) update({ method })
  }
  return (
    <div className="flex flex-col gap-y-4">
      <div className="flex gap-x-4">
        <Field id="manual-payout-method" label="Method">
          <Select value={values.method} onValueChange={selectMethod}>
            <Select.Trigger id="manual-payout-method" data-testid="manual-payout-method"><Select.Value /></Select.Trigger>
            <Select.Content>
              {PAYMENT_METHODS.map((method) => (
                <Select.Item key={method} value={method}>{PAYMENT_METHOD_LABELS[method]}</Select.Item>
              ))}
            </Select.Content>
          </Select>
        </Field>
        <Field id="manual-payout-date" label="Payment date">
          <Input
            id="manual-payout-date"
            type="date"
            max={todayIso()}
            value={values.paidOn}
            onChange={(event) => update({ paidOn: event.target.value })}
            data-testid="manual-payout-date"
          />
        </Field>
      </div>
      <Field id="manual-payout-reference" label="Bank reference (UTR)">
        <Input
          id="manual-payout-reference"
          autoComplete="off"
          value={values.reference}
          onChange={(event) => update({ reference: event.target.value })}
          data-testid="manual-payout-reference"
        />
      </Field>
      <Field id="manual-payout-note" label="Internal note (optional, vendors cannot see it)">
        <Input
          id="manual-payout-note"
          value={values.note}
          onChange={(event) => update({ note: event.target.value })}
          data-testid="manual-payout-note"
        />
      </Field>
    </div>
  )
}
