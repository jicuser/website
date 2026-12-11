import { readFile, readdir } from 'node:fs/promises';

const directory = new URL('../../supabase/migrations/', import.meta.url);
const name = (await readdir(directory)).find((entry) =>
  entry.endsWith('_campaign_support_form_lifecycle.sql'),
);
if (!name) throw new Error('Missing campaign enquiry lifecycle migration.');

export const CAMPAIGN_FORMS_MIGRATION = await readFile(new URL(name, directory), 'utf8');
const schema = CAMPAIGN_FORMS_MIGRATION.match(/\$campaign_schema\$([\s\S]*?)\$campaign_schema\$/);
if (!schema) throw new Error('Missing canonical campaign enquiry schema.');
export const CAMPAIGN_FORM_SCHEMA = JSON.parse(schema[1]);
