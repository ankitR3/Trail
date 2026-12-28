#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/24645f20c78de25348df6461f9e6f9a4aa2cb25b6d6d6c06e24dfa336839c720/contract';
import endContract from '../../snapshots/24645f20c78de25348df6461f9e6f9a4aa2cb25b6d6d6c06e24dfa336839c720/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/3a9f398398cab392d2d7a7cdcf1d156058ca35be388f60b9f2a9d1ee6c2b47f6/contract';
import startContract from '../../snapshots/3a9f398398cab392d2d7a7cdcf1d156058ca35be388f60b9f2a9d1ee6c2b47f6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [this.dropConstraint({ schema: 'public', table: 'User', constraint: 'User_login_key' })];
  }
}

MigrationCLI.run(import.meta.url, M);
