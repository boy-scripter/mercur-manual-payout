import { Button, InlineTip, Input, Label, Skeleton, Switch, Text, toast } from "@medusajs/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import type { SettingsDto } from "../../lib/api-types"
import { formatDateTime, toMessage } from "../../ui/format"
import { ROOT_KEY, SETTINGS_KEY, manualPayouts } from "../lib/client"
import { Field } from "./transfer-fields"

const MAX_HOLD_DAYS = 90
const MIN_CHECK_MINUTES = 1
const MAX_CHECK_MINUTES = 1440

const SettingsForm = ({ settings }: { readonly settings: SettingsDto }) => {
  const queryClient = useQueryClient()
  const [enabled, setEnabled] = useState(settings.enabled)
  const [holdText, setHoldText] = useState(String(settings.hold_days))
  const [checkText, setCheckText] = useState(String(settings.check_minutes))
  const [startDate, setStartDate] = useState(settings.start_date)

  const holdDays = Number(holdText)
  const isHoldValid = holdText !== "" && Number.isInteger(holdDays) && holdDays >= 0 && holdDays <= MAX_HOLD_DAYS
  const checkMinutes = Number(checkText)
  const isCheckValid =
    checkText !== "" && Number.isInteger(checkMinutes) && checkMinutes >= MIN_CHECK_MINUTES && checkMinutes <= MAX_CHECK_MINUTES
  const isStartEarlier = startDate !== "" && startDate < settings.start_date

  const save = useMutation({
    mutationFn: () => manualPayouts.settings.mutate({ enabled, hold_days: holdDays, check_minutes: checkMinutes, start_date: startDate }),
    onSuccess: (data) => {
      queryClient.setQueryData(SETTINGS_KEY, data)
      toast.success("Settings saved")
    },
    onError: (error) => toast.error(toMessage(error)),
  })

  return (
    <div className="flex flex-col gap-y-4">
      <div className="flex items-center gap-x-3">
        <Switch id="manual-payout-enabled" checked={enabled} onCheckedChange={setEnabled} data-testid="manual-payout-enabled" />
        <Label htmlFor="manual-payout-enabled">Add delivered orders to the due list automatically</Label>
      </div>
      <div className="flex gap-x-4">
        <Field id="manual-payout-hold" label="Hold days after delivery">
          <Input
            id="manual-payout-hold"
            type="number"
            min={0}
            max={MAX_HOLD_DAYS}
            value={holdText}
            onChange={(event) => setHoldText(event.target.value)}
            data-testid="manual-payout-hold"
          />
        </Field>
        <Field id="manual-payout-check" label="Check every (minutes)">
          <Input
            id="manual-payout-check"
            type="number"
            min={MIN_CHECK_MINUTES}
            max={MAX_CHECK_MINUTES}
            value={checkText}
            onChange={(event) => setCheckText(event.target.value)}
            data-testid="manual-payout-check"
          />
        </Field>
        <Field id="manual-payout-start" label="Only orders delivered from">
          <Input
            id="manual-payout-start"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            data-testid="manual-payout-start"
          />
        </Field>
      </div>
      {isStartEarlier ? (
        <InlineTip label="Check before saving" variant="warning">
          Older orders will be added to the due list. If you already paid them outside this system, they could be paid twice.
        </InlineTip>
      ) : null}
      <Text size="small" className="text-ui-fg-subtle">
        A new hold period applies to orders that are not on the due list yet. A new check interval applies from the next
        check (1 to 1440 minutes).
      </Text>
      <div>
        <Button
          size="small"
          disabled={!isHoldValid || !isCheckValid || startDate === ""}
          isLoading={save.isPending}
          onClick={() => save.mutate()}
          data-testid="manual-payout-settings-save"
        >
          Save
        </Button>
      </div>
    </div>
  )
}

export const SettingsTab = () => {
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: SETTINGS_KEY, queryFn: () => manualPayouts.settings.query() })
  const run = useMutation({
    mutationFn: () => manualPayouts.settings.run.mutate(),
    onSuccess: ({ ran }) => {
      if (ran) toast.success("Due list updated")
      else toast.info("Automatic payouts are switched off")
    },
    onError: (error) => toast.error(toMessage(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ROOT_KEY }),
  })

  if (query.isLoading) return <Skeleton className="m-6 h-32" />
  if (query.error) return <Text size="small" className="text-ui-fg-error px-6 py-4">{toMessage(query.error)}</Text>
  const settings = query.data?.settings
  if (!settings) return null

  return (
    <div className="flex flex-col gap-y-6 px-6 py-4">
      <SettingsForm settings={settings} />
      <div className="border-ui-border-base flex items-center justify-between gap-x-4 border-t pt-4">
        <Text size="small" className="text-ui-fg-subtle">
          {settings.last_run_at
            ? `Last checked ${formatDateTime(settings.last_run_at)}. Runs every ${settings.check_minutes} minutes.`
            : `Not checked yet. Runs every ${settings.check_minutes} minutes.`}
        </Text>
        <Button size="small" variant="secondary" isLoading={run.isPending} onClick={() => run.mutate()} data-testid="manual-payout-run">
          Check now
        </Button>
      </div>
      {settings.last_error ? <InlineTip label="Last check failed" variant="error">{settings.last_error}</InlineTip> : null}
    </div>
  )
}
