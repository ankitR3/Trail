#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/9975a942271fdccc1f0a957c200254d152543af9cf142f2c12ca991ed41ac98f/contract';
import endContract from '../../snapshots/9975a942271fdccc1f0a957c200254d152543af9cf142f2c12ca991ed41ac98f/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/ff86a421174486e83c15219c8c1efb85ccd27437304b2422c2168c6711517437/contract';
import startContract from '../../snapshots/ff86a421174486e83c15219c8c1efb85ccd27437304b2422c2168c6711517437/contract.json' with { type: 'json' };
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
        table: 'FixJob',
        columns: [
          col('aiModel', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('commentId', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('createdAt', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('diff', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('error', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('headSha', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('number', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('owner', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('repo', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('requestedBy', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('summary', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('updatedAt', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'FixJob_status_check_dd52f20f',
            sql`"status" IN ('running', 'ready', 'failed')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'FixJob',
        constraint: 'FixJob_owner_repo_number_commentId_key',
        columns: ['owner', 'repo', 'number', 'commentId'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
