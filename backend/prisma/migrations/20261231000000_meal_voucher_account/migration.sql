-- Type de compte « Titres-restaurant » : un actif qui ne paie que des repas et des courses.
ALTER TYPE "AccountType" ADD VALUE IF NOT EXISTS 'meal_voucher';
