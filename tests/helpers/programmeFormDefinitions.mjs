import { readFile, readdir } from 'node:fs/promises';

const directory = new URL('../../supabase/migrations/', import.meta.url);
const name = (await readdir(directory)).find((entry) =>
  entry.endsWith('_named_programme_forms.sql'),
);
if (!name) throw new Error('Missing named programme form migration.');

export const PROGRAMME_FORMS_MIGRATION = await readFile(new URL(name, directory), 'utf8');
const seed = PROGRAMME_FORMS_MIGRATION.match(/\$programmes\$([\s\S]*?)\$programmes\$/);
if (!seed) throw new Error('Missing canonical programme form definitions.');
export const PROGRAMME_FORM_DEFINITIONS = JSON.parse(seed[1]);
