import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261229000000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`alter table if exists "manual_payout_setting" add column if not exists "check_minutes" integer not null default 15;`)
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "manual_payout_setting" drop column if exists "check_minutes";`)
  }
}
