import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { z } from "zod"

const PAGE_SIZE = 500
const ID_CHUNK_SIZE = 200

interface FetchInput<T> {
  readonly entity: string
  readonly fields: readonly string[]
  readonly filters: Record<string, unknown>
  /** Checks the rows, so a change in Mercur's data model fails loudly instead of paying a wrong amount. */
  readonly row: z.ZodType<T>
}

/** Reads every matching row, page by page. */
export async function fetchAll<T>(container: MedusaContainer, input: FetchInput<T>): Promise<readonly T[]> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const rows: T[] = []
  for (let skip = 0; ; skip += PAGE_SIZE) {
    const { data } = await query.graph({
      entity: input.entity,
      fields: [...input.fields],
      filters: input.filters,
      pagination: { skip, take: PAGE_SIZE, order: { id: "ASC" } },
    })
    rows.push(...z.array(input.row).parse(data))
    if (data.length < PAGE_SIZE) return rows
  }
}

/** Same as `fetchAll` for a list of ids that may be too long for one SQL statement. */
export async function fetchByIds<T>(
  container: MedusaContainer,
  input: Omit<FetchInput<T>, "filters"> & { readonly ids: readonly string[]; readonly idField?: string }
): Promise<readonly T[]> {
  const rows: T[] = []
  for (const ids of chunk(unique(input.ids), ID_CHUNK_SIZE)) {
    rows.push(...(await fetchAll(container, { ...input, filters: { [input.idField ?? "id"]: ids } })))
  }
  return rows
}

export function chunk<T>(items: readonly T[], size: number): readonly T[][] {
  const chunks: T[][] = []
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size))
  return chunks
}

export const unique = <T>(items: readonly T[]): T[] => [...new Set(items)]

export const dateValue = z.coerce.date()
export const amountValue = z.coerce.number()
