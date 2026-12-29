import { PayoutStatus } from "@mercurjs/types"
import { describe, expect, it } from "vitest"
import { buildBalances } from "../src/lib/balances"
import { bankFieldsSchema, isErasingIfsc, toBankColumns } from "../src/lib/bank-fields"
import { isCheckDue } from "../src/lib/check-interval"
import { toCsv } from "../src/lib/csv"
import { type OrderDelivery, getOrderReadiness, getScanWindow } from "../src/lib/due-window"
import { hasValidPrecision, toMinor } from "../src/lib/money"
import { needsRecalculation } from "../src/lib/refund-rules"
import { parseInput, paymentSchema, settingsSchema } from "../src/lib/schemas"
import { planSettlement } from "../src/lib/settlement-plan"

const day = (value: number): Date => new Date(Date.UTC(2026, 11, value))

describe("planSettlement", () => {
  const credits = [{ payoutId: "a", amount: 10_000 }, { payoutId: "b", amount: 5_000 }]

  it("subtracts the deduction and the debits", () => {
    const plan = planSettlement(credits, [{ reversalId: "r", remaining: 2_000 }], 1_000)
    expect(plan).toMatchObject({ gross: 15_000, debitTotal: 2_000, deduction: 1_000, net: 12_000 })
    expect(plan.appliedDebits).toEqual([{ reversalId: "r", amount: 2_000, isCleared: true }])
  })

  it("never goes below zero and carries the rest of a debit forward", () => {
    const debits = [{ reversalId: "old", remaining: 14_000 }, { reversalId: "new", remaining: 9_000 }]
    const plan = planSettlement(credits, debits, 0)
    expect(plan.net).toBe(0)
    expect(plan.appliedDebits).toEqual([
      { reversalId: "old", amount: 14_000, isCleared: true },
      { reversalId: "new", amount: 1_000, isCleared: false },
    ])
  })

  it("rejects an empty selection and a deduction above the total", () => {
    expect(() => planSettlement([], [], 0)).toThrow("Select at least one")
    expect(() => planSettlement(credits, [], 15_001)).toThrow("cannot be more")
    expect(() => planSettlement(credits, [], -1)).toThrow("negative")
  })
})

describe("getOrderReadiness", () => {
  const order = (delivered: readonly (Date | null)[], quantity = delivered.length): OrderDelivery => ({
    status: "pending",
    canceled_at: null,
    items: [{ quantity }],
    fulfillments: delivered.map((delivered_at) => ({ canceled_at: null, delivered_at, items: [{ quantity: 1 }] })),
  })
  const check = (value: OrderDelivery) => getOrderReadiness(value, day(1), day(10))

  it("is due only when the last parcel completed the hold period", () => {
    expect(check(order([day(5)]))).toBe("due")
    expect(check(order([day(10)]))).toBe("due")
    expect(check(order([day(5), day(11)]))).toBe("in_hold")
  })

  it("is incomplete while a parcel or a unit is missing", () => {
    expect(check(order([day(5), null]))).toBe("incomplete")
    expect(check(order([day(5)], 2))).toBe("incomplete")
    expect(check(order([]))).toBe("incomplete")
  })

  it("skips old and canceled orders", () => {
    expect(getOrderReadiness(order([day(1)]), day(2), day(10))).toBe("before_start")
    expect(check({ ...order([day(5)]), canceled_at: day(6) })).toBe("canceled")
  })
})

describe("getScanWindow", () => {
  it("starts at the start date, then continues from the cursor with an overlap", () => {
    const base = { now: day(20), holdDays: 7, startDate: day(1) }
    expect(getScanWindow({ ...base, cursor: null })).toEqual({ from: day(1), cutoff: day(13) })
    expect(getScanWindow({ ...base, cursor: day(12) }).from).toEqual(day(10))
    expect(getScanWindow({ ...base, cursor: day(2) }).from).toEqual(day(1))
  })
})

describe("needsRecalculation", () => {
  it("is true only for an unpaid payout with a refund it does not include", () => {
    const data = { absorbed_refund_ids: ["r1"] }
    expect(needsRecalculation(PayoutStatus.PROCESSING, data, ["r1", "r2"])).toBe(true)
    expect(needsRecalculation(PayoutStatus.PROCESSING, data, ["r1"])).toBe(false)
    expect(needsRecalculation(PayoutStatus.PAID, data, ["r2"])).toBe(false)
    expect(needsRecalculation(PayoutStatus.PROCESSING, null, [])).toBe(false)
  })
})

describe("buildBalances", () => {
  const owner = (id: string) => ({ accountId: `acc_${id}`, sellerId: `sel_${id}`, sellerName: id, bankDetails: null })
  const payout = (id: string, account: string, amount: number, currency = "inr") => ({
    id, account_id: `acc_${account}`, amount, currency_code: currency, order_id: `order_${id}`, created_at: day(1),
  })

  it("keeps vendors and currencies apart and counts only what is left of a debit", () => {
    const reversals = [{ id: "rev", amount: 50, created_at: day(2), payout: payout("p1", "a", 0) }]
    const balances = buildBalances({
      payouts: [payout("p1", "a", 0.1), payout("p2", "a", 0.2), payout("p3", "a", 9, "usd"), payout("p4", "b", 100)],
      reversals: reversals.map((row) => ({ ...row, payout: { ...row.payout, account_id: "acc_b" } })),
      recovered: new Map([["rev", 20]]),
      owners: [owner("a"), owner("b")],
    })
    expect(balances.map(({ seller_id, currency_code, due, debits, net }) => [seller_id, currency_code, due, debits, net])).toEqual([
      ["sel_a", "inr", 0.3, 0, 0.3],
      ["sel_a", "usd", 9, 0, 9],
      ["sel_b", "inr", 100, 30, 70],
    ])
  })
})

describe("money, csv and input", () => {
  it("handles minor units per currency", () => {
    expect(toMinor(19.99, "inr")).toBe(1999)
    expect(toMinor(500, "jpy")).toBe(500)
    expect(hasValidPrecision(10.005, "inr")).toBe(false)
    expect(hasValidPrecision(1234567.89, "inr")).toBe(true)
  })

  it("quotes cells and disarms formulas", () => {
    expect(toCsv(["Name", "Net"], [[`=HYPERLINK("x")`, 5], [`A "B"`, null]])).toBe(`"Name","Net"\r\n"'=HYPERLINK(""x"")",5\r\n"A ""B""",`)
  })

  it("requires a UTR, a deduction reason and a past date", () => {
    const body = { seller_id: "s", currency_code: "INR", payout_ids: ["p"], expected_net: 10, method: "neft", paid_on: "2026-01-01" }
    expect(parseInput(paymentSchema, { ...body, reference: " utr1 " })).toMatchObject({ reference: "UTR1", currency_code: "inr", deduction: 0 })
    expect(() => parseInput(paymentSchema, body)).toThrow("UTR")
    expect(() => parseInput(paymentSchema, { ...body, reference: "U", deduction: 1 })).toThrow("reason")
    expect(() => parseInput(paymentSchema, { ...body, reference: "U", paid_on: "2999-01-01" })).toThrow("future")
  })
})

describe("bank fields", () => {
  it("cleans the IFSC and stores it only for India", () => {
    const fields = parseInput(bankFieldsSchema, { bank_name: " HDFC Bank ", ifsc: " hdfc0001234 ", other_plugin: 1 })
    expect(toBankColumns(fields, "IN")).toEqual({ bank_name: "HDFC Bank", routing_number: "HDFC0001234" })
    expect(toBankColumns(fields, "us")).toEqual({ bank_name: "HDFC Bank" })
  })

  it("clears empty fields and leaves missing fields alone", () => {
    expect(toBankColumns(parseInput(bankFieldsSchema, { bank_name: "", ifsc: "" }), "in")).toEqual({ bank_name: null, routing_number: null })
    expect(toBankColumns(parseInput(bankFieldsSchema, {}), "in")).toEqual({})
  })

  it("refuses a wrong IFSC", () => {
    expect(() => parseInput(bankFieldsSchema, { ifsc: "HDFC1001234" })).toThrow("valid 11-character IFSC")
  })

  it("spots a form that would erase the IFSC", () => {
    expect(isErasingIfsc({ country_code: "in", routing_number: null })).toBe(true)
    expect(isErasingIfsc({ country_code: "gb", routing_number: null })).toBe(false)
    expect(isErasingIfsc({ country_code: "in" })).toBe(false)
  })
})

describe("isCheckDue", () => {
  const now = new Date(Date.UTC(2026, 11, 29, 10, 0, 0))
  const minutesAgo = (minutes: number): Date => new Date(now.getTime() - minutes * 60_000)

  it("is due when it never ran", () => {
    expect(isCheckDue(null, 15, now)).toBe(true)
  })

  it("waits until the saved interval has passed", () => {
    expect(isCheckDue(minutesAgo(14), 15, now)).toBe(false)
    expect(isCheckDue(minutesAgo(15), 15, now)).toBe(true)
    expect(isCheckDue(minutesAgo(90), 120, now)).toBe(false)
  })
})

describe("settingsSchema check_minutes", () => {
  const base = { enabled: true, hold_days: 7, start_date: "2026-12-01" }

  it("accepts 1 to 1440 whole minutes", () => {
    expect(settingsSchema.safeParse({ ...base, check_minutes: 1 }).success).toBe(true)
    expect(settingsSchema.safeParse({ ...base, check_minutes: 1440 }).success).toBe(true)
  })

  it("rejects 0, fractions, too large and missing values", () => {
    for (const check_minutes of [0, 1.5, 1441]) {
      expect(settingsSchema.safeParse({ ...base, check_minutes }).success).toBe(false)
    }
    expect(settingsSchema.safeParse(base).success).toBe(false)
  })
})
