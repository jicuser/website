import { readFile, readdir } from 'node:fs/promises';

const directory = new URL('../../supabase/migrations/', import.meta.url);
const name = (await readdir(directory)).find((entry) =>
  entry.endsWith('_donation_support_forms.sql'),
);
if (!name) throw new Error('Missing donation form seed migration.');

export const DONATION_FORMS_MIGRATION = await readFile(new URL(name, directory), 'utf8');
const seed = DONATION_FORMS_MIGRATION.match(/\$donations\$([\s\S]*?)\$donations\$/);
if (!seed) throw new Error('Missing canonical donation form definitions.');
export const DONATION_FORM_DEFINITIONS = JSON.parse(seed[1]);
