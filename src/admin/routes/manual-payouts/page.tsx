import { CurrencyDollar } from "@medusajs/icons"
import { Container, Heading, Tabs, Text } from "@medusajs/ui"
import type { RouteConfig } from "@mercurjs/dashboard-sdk"
import { SettlementHistory } from "../../../ui/settlement-history"
import { DueTab } from "../../components/due-tab"
import { SettingsTab } from "../../components/settings-tab"
import { VoidForm } from "../../components/void-form"
import { HISTORY_KEY, manualPayouts } from "../../lib/client"

export const config: RouteConfig = {
  label: "Vendor payments",
  icon: CurrencyDollar,
  rank: 21,
}

export default function VendorPaymentsPage() {
  return (
    <Container className="divide-y p-0" data-testid="manual-payouts-page">
      <div className="px-6 py-4">
        <Heading level="h1">Vendor payments</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Pay vendors by bank transfer, then record the payment here.
        </Text>
      </div>
      <Tabs defaultValue="due">
        <Tabs.List className="px-6 py-3">
          <Tabs.Trigger value="due" data-testid="manual-payout-tab-due">Due</Tabs.Trigger>
          <Tabs.Trigger value="history" data-testid="manual-payout-tab-history">History</Tabs.Trigger>
          <Tabs.Trigger value="settings" data-testid="manual-payout-tab-settings">Settings</Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="due"><DueTab /></Tabs.Content>
        <Tabs.Content value="history">
          <SettlementHistory
            queryKey={HISTORY_KEY}
            showVendor
            fetchPage={(input) => manualPayouts.settlements.query(input)}
            fetchOne={(id) => manualPayouts.settlements.$id.query({ $id: id })}
            renderExtra={(settlement, close) => <VoidForm settlement={settlement} onDone={close} />}
          />
        </Tabs.Content>
        <Tabs.Content value="settings"><SettingsTab /></Tabs.Content>
      </Tabs>
    </Container>
  )
}
