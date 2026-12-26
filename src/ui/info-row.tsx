import { Text } from "@medusajs/ui"
import type { ReactNode } from "react"

interface InfoRowProps {
  readonly label: string
  readonly children: ReactNode
}

/** Label with its value right beside it. Use DetailRow for amounts, which line up on the right. */
export const InfoRow = ({ label, children }: InfoRowProps) => (
  <div className="flex items-start gap-x-2">
    <Text size="small" className="text-ui-fg-subtle w-32 shrink-0">
      {label}
    </Text>
    <Text as="div" size="small" className="min-w-0 break-all">
      {children}
    </Text>
  </div>
)
