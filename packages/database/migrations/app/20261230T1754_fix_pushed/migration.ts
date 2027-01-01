#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/24645f20c78de25348df6461f9e6f9a4aa2cb25b6d6d6c06e24dfa336839c720/contract';
import startContract from '../../snapshots/24645f20c78de25348df6461f9e6f9a4aa2cb25b6d6d6c06e24dfa336839c720/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/c5e3d9e251f4fb108c8cadc8d9291843038241005dfc5e6dd1ea86e7df25e06e/contract';
import endContract from '../../snapshots/c5e3d9e251f4fb108c8cadc8d9291843038241005dfc5e6dd1ea86e7df25e06e/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'FixJob',
        column: col('pushedPr', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'FixJob',
        column: col('pushedSha', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
