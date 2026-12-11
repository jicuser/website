import { readFile, readdir } from 'node:fs/promises';

const directory = new URL('../../supabase/migrations/', import.meta.url);
const name = (await readdir(directory)).find((entry) =>
  entry.endsWith('_missing_service_forms.sql'),
);
if (!name) throw new Error('Missing service form seed migration.');

export const SERVICE_FORMS_MIGRATION = await readFile(new URL(name, directory), 'utf8');
const seed = SERVICE_FORMS_MIGRATION.match(/\$forms\$([\s\S]*?)\$forms\$/);
if (!seed) throw new Error('Missing canonical service form definitions.');
export const SERVICE_FORM_DEFINITIONS = JSON.parse(seed[1]);
