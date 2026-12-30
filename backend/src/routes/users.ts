import { Router } from 'express';
import { prisma } from '../prisma.js';
import { asyncHandler } from '../middleware/errors.js';
import { createUserSchema, idParam } from '../lib/validation.js';
import { defaultCategories } from '../lib/defaultProfile.js';

export const usersRouter = Router();

usersRouter.get('/users', asyncHandler(async (_req, res) => {
  res.json(await prisma.user.findMany({ orderBy: { name: 'asc' } }));
}));

usersRouter.post('/users', asyncHandler(async (req, res) => {
  const body = createUserSchema.parse(req.body);
  const user = await prisma.user.create({ data: body });
  await createDefaultsForUser(user.id);
  res.status(201).json(user);
}));

usersRouter.delete('/users/:id', asyncHandler(async (req, res) => {
  const id = idParam.parse(req.params.id);
  await prisma.user.delete({ where: { id } });
  // Réglages propres au profil (table clé-valeur sans lien) : allocation cible.
  await prisma.setting.deleteMany({ where: { key: { in: [`allocation_target.${id}`, `bank_sync.${id}`, `planning.${id}`, `automations.${id}`] } } });
  res.json({ deleted: true });
}));

async function createDefaultsForUser(user_id: number) {
  await prisma.account.create({
    data: {
      user_id,
      name: 'Compte courant',
      type: 'checking',
      currency: 'EUR',
      initial_balance: 0,
      // Solde initial daté du jour de création (et non une date codée en dur).
      initial_balance_date: new Date(new Date().toISOString().slice(0, 10)),
    },
  });

  await prisma.category.createMany({ data: defaultCategories(user_id), skipDuplicates: true });
}
