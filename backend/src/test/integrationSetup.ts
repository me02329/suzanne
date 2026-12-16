import { afterAll, beforeAll, beforeEach } from 'vitest';
import { prisma } from '../prisma';

// Tables in an order that doesn't matter thanks to CASCADE; RESTART IDENTITY
// keeps auto-increment ids predictable across tests.
const TABLES = [
  'transaction_lines',
  'transaction_tags',
  'transactions',
  'account_snapshots',
  'budgets',
  'recurring_transactions',
  'savings_goals',
  'category_rules',
  'categories',
  'tags',
  'accounts',
  'institutions',
  'settings',
  'users',
];

beforeAll(async () => {
  if (process.env.DATABASE_URL === 'pglite://mode-local') return;
  const url = process.env.TEST_DATABASE_URL;
  if (!url || url !== process.env.DATABASE_URL) throw new Error('Base de test non configurée.');
  const [row] = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
  if (!row || !row.name.endsWith('_test') || '/' + row.name !== new URL(url).pathname) {
    throw new Error('La base connectée ne correspond pas à la base de test.');
  }
});

beforeEach(async () => {
  // Test de migration : on compare une base restaurée, il ne faut pas la vider.
  if (process.env.GOLDEN === 'skip-seed') return;
  await prisma.$executeRawUnsafe(
    `TRUNCATE ${TABLES.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});
