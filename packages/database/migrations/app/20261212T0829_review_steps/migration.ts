#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3734f9809a25c0370d69bf54258d2a328b6473762187a6dce6539899050593a5/contract';
import startContract from '../../snapshots/3734f9809a25c0370d69bf54258d2a328b6473762187a6dce6539899050593a5/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/ff86a421174486e83c15219c8c1efb85ccd27437304b2422c2168c6711517437/contract';
import endContract from '../../snapshots/ff86a421174486e83c15219c8c1efb85ccd27437304b2422c2168c6711517437/contract.json' with { type: 'json' };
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
        table: 'PullRequest',
        columns: [
          col('aiModel', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('error', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('headSha', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('owner', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('repo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'PullRequest_status_check_acaa4eab',
            sql`"status" IN ('generating', 'ready', 'failed')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'Step',
        columns: [
          col('hunks', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('order', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('pullRequestId', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('summary', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'PullRequest',
        constraint: 'PullRequest_owner_repo_number_key',
        columns: ['owner', 'repo', 'number'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Step',
        constraint: 'Step_pullRequestId_order_key',
        columns: ['pullRequestId', 'order'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Step',
        index: 'Step_pullRequestId_idx_e5e971dd',
        columns: ['pullRequestId'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Step',
        foreignKey: {
          name: 'Step_pullRequestId_fkey',
          columns: ['pullRequestId'],
          references: { schema: 'public', table: 'PullRequest', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
