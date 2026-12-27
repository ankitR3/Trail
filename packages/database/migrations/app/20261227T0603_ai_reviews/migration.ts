#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/9975a942271fdccc1f0a957c200254d152543af9cf142f2c12ca991ed41ac98f/contract';
import startContract from '../../snapshots/9975a942271fdccc1f0a957c200254d152543af9cf142f2c12ca991ed41ac98f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/f27b447203d080bca6bf139651b0a7355255e10f4e6f62c925e45b205a468bcd/contract';
import endContract from '../../snapshots/f27b447203d080bca6bf139651b0a7355255e10f4e6f62c925e45b205a468bcd/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'AiReview',
        columns: [
          col('aiModel', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('error', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('findings', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('headSha', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('notes', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('owner', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('repo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('requestedBy', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'AiReview_status_check_dd52f20f',
            sql`"status" IN ('running', 'ready', 'failed')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'AiReview',
        constraint: 'AiReview_owner_repo_number_key',
        columns: ['owner', 'repo', 'number'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
