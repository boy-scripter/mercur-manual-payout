import { Text } from "@medusajs/ui"
import type { ReactNode } from "react"

interface DetailRowProps {
  readonly label: string
  readonly children: ReactNode
  readonly strong?: boolean
}

export const DetailRow = ({ label, children, strong = false }: DetailRowProps) => (
  <div className="flex items-start justify-between gap-x-4">
    <Text size="small" className="text-ui-fg-subtle">
      {label}
    </Text>
    <Text as="div" size="small" weight={strong ? "plus" : "regular"} className="text-right">
      {children}
    </Text>
  </div>
)
