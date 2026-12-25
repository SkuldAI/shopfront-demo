/**
 * Seeds the shop catalogue, the discount codes and a demo account.
 *
 * Run:  npm run seed
 *
 * This is the canonical shape for every maintenance script: `bootPorts()` connects Mongo and
 * builds the ports, then the script works against `ports.models`. No Flows instance is needed.
 */
import { bootPorts } from '@infra/boot';
import { disconnectMongo } from '@infra/mongo';
import { DISCOUNTS, PRODUCTS } from './shopData';

const DEMO_FIREBASE_UID = 'seed-demo-user';

async function seedDiscounts(models: Awaited<ReturnType<typeof bootPorts>>['models']) {
  const result = await models.Discount.bulkWrite(DISCOUNTS.map((discount) => ({
    updateOne: {
      filter: { code: discount.code },
      update: { $setOnInsert: { ...discount, active: true, redemptions: 0 } },
      upsert: true,
    },
  })));
  console.log(`✔ discounts: ${result.upsertedCount} inserted, ${DISCOUNTS.length - result.upsertedCount} already there`);
}

async function seedProducts(models: Awaited<ReturnType<typeof bootPorts>>['models']) {
  const result = await models.Product.bulkWrite(PRODUCTS.map((product) => ({
    updateOne: {
      filter: { sku: product.sku },
      update: { $setOnInsert: { ...product, currency: 'USD', active: true } },
      upsert: true,
    },
  })));
  console.log(`✔ products: ${result.upsertedCount} inserted, ${PRODUCTS.length - result.upsertedCount} already there`);
}

async function seed() {
  const ports = await bootPorts();
  const { Account } = ports.models;

  await seedProducts(ports.models);
  await seedDiscounts(ports.models);

  const account = await Account.findOneAndUpdate(
    { firebaseUid: DEMO_FIREBASE_UID },
    {
      $setOnInsert: {
        firebaseUid: DEMO_FIREBASE_UID,
        email: 'demo@example.com',
        name: 'Demo User',
        role: 'user',
      },
    },
    { new: true, upsert: true },
  );

  console.log(`✔ account ${account.email} (${account._id})`);
}

seed()
  .then(() => disconnectMongo())
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
