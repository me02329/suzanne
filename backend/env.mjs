import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

// Même priorité depuis la racine, le workspace et le conteneur.
// Les variables injectées par le processus restent prioritaires.
config({ path: ['../.env', './.env'].map(path => fileURLToPath(new URL(path, import.meta.url))) });
