/**
 * Applies pending schema migrations.
 *
 * Run:  npm run migrate
 *
 * Migrations are plain async functions with a stable `name`. Applied names are recorded in the
 * `migrations` collection so each one runs exactly once. Add new entries to the end of the array
 * — never edit or reorder an entry that has already shipped.
 */
import mongoose from 'mongoose';
import { bootPorts } from '@infra/boot';
import { disconnectMongo } from '@infra/mongo';
import type { Ports } from '@infra/unsafe';

interface Migration {
  name: string;
  up: (ports: Readonly<Ports>) => Promise<void>;
}

/**
 * None yet. An entry looks like:
 *   { name: '001-backfill-product-currency', async up(ports) { await ports.models.Product.updateMany(…); } }
 */
const migrations: Migration[] = [];

async function migrate() {
  const ports = await bootPorts();
  const applied = mongoose.connection.collection('migrations');

  for (const migration of migrations) {
    if (await applied.findOne({ name: migration.name })) {
      console.log(`• ${migration.name} — already applied`);
      continue;
    }

    console.log(`▸ ${migration.name}`);
    await migration.up(ports);
    await applied.insertOne({ name: migration.name, appliedAt: new Date() });
    console.log(`✔ ${migration.name}`);
  }
}

migrate()
  .then(() => disconnectMongo())
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
