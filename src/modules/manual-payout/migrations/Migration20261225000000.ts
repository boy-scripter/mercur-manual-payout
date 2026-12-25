import { Migration } from "@medusajs/framework/mikro-orm/migrations"

const TIMESTAMPS = `"created_at" timestamptz not null default now(),
  "updated_at" timestamptz not null default now(),
  "deleted_at" timestamptz null`

const METHODS = `'neft', 'rtgs', 'imps', 'upi', 'cheque', 'cash', 'other'`

export class Migration20261225000000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "manual_payout_setting" (
  "id" text not null,
  "enabled" boolean not null default true,
  "hold_days" integer not null default 7,
  "start_date" timestamptz not null,
  "delivery_cursor" timestamptz null,
  "refund_cursor" timestamptz null,
  "last_run_at" timestamptz null,
  "last_error" text null,
  ${TIMESTAMPS},
  constraint "manual_payout_setting_pkey" primary key ("id")
);`)
    this.addSql(`create index if not exists "IDX_manual_payout_setting_deleted_at" on "manual_payout_setting" ("deleted_at") where deleted_at is null;`)

    this.addSql(`create table if not exists "manual_settlement" (
  "id" text not null,
  "seller_id" text not null,
  "seller_name" text not null,
  "kind" text check ("kind" in ('payment', 'repayment')) not null,
  "status" text check ("status" in ('recorded', 'voided')) not null default 'recorded',
  "currency_code" text not null,
  "gross" numeric not null,
  "debits" numeric not null,
  "deduction" numeric not null,
  "deduction_reason" text null,
  "net" numeric not null,
  "method" text check ("method" in (${METHODS})) not null,
  "reference" text null,
  "paid_on" text not null,
  "note" text null,
  "bank_name" text null,
  "account_last4" text null,
  "created_by" text null,
  "voided_at" timestamptz null,
  "voided_by" text null,
  "void_reason" text null,
  "raw_gross" jsonb not null,
  "raw_debits" jsonb not null,
  "raw_deduction" jsonb not null,
  "raw_net" jsonb not null,
  ${TIMESTAMPS},
  constraint "manual_settlement_pkey" primary key ("id")
);`)
    this.addSql(`create index if not exists "IDX_manual_settlement_deleted_at" on "manual_settlement" ("deleted_at") where deleted_at is null;`)
    this.addSql(`create index if not exists "IDX_manual_settlement_seller" on "manual_settlement" ("seller_id", "created_at") where deleted_at is null;`)
    this.addSql(`create unique index if not exists "IDX_manual_settlement_reference" on "manual_settlement" ("reference") where deleted_at is null and reference is not null and status = 'recorded';`)

    this.addSql(`create table if not exists "manual_settlement_line" (
  "id" text not null,
  "payout_id" text null,
  "reversal_id" text null,
  "order_id" text null,
  "amount" numeric not null,
  "active" boolean not null default true,
  "settlement_id" text not null,
  "raw_amount" jsonb not null,
  ${TIMESTAMPS},
  constraint "manual_settlement_line_pkey" primary key ("id"),
  constraint "manual_settlement_line_settlement_id_foreign" foreign key ("settlement_id") references "manual_settlement" ("id") on update cascade on delete cascade
);`)
    this.addSql(`create index if not exists "IDX_manual_settlement_line_settlement_id" on "manual_settlement_line" ("settlement_id") where deleted_at is null;`)
    this.addSql(`create index if not exists "IDX_manual_settlement_line_deleted_at" on "manual_settlement_line" ("deleted_at") where deleted_at is null;`)
    this.addSql(`create unique index if not exists "IDX_manual_settlement_line_payout" on "manual_settlement_line" ("payout_id") where deleted_at is null and payout_id is not null and active;`)
    this.addSql(`create index if not exists "IDX_manual_settlement_line_reversal" on "manual_settlement_line" ("reversal_id") where deleted_at is null and reversal_id is not null;`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "manual_settlement_line" cascade;`)
    this.addSql(`drop table if exists "manual_settlement" cascade;`)
    this.addSql(`drop table if exists "manual_payout_setting" cascade;`)
  }
}
