#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3a9f398398cab392d2d7a7cdcf1d156058ca35be388f60b9f2a9d1ee6c2b47f6/contract';
import endContract from '../../snapshots/3a9f398398cab392d2d7a7cdcf1d156058ca35be388f60b9f2a9d1ee6c2b47f6/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/f27b447203d080bca6bf139651b0a7355255e10f4e6f62c925e45b205a468bcd/contract';
import startContract from '../../snapshots/f27b447203d080bca6bf139651b0a7355255e10f4e6f62c925e45b205a468bcd/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'AiReview',
        column: col('branch', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
