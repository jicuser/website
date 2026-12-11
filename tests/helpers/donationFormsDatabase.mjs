import { readFile } from 'node:fs/promises';
import { formsDatabase, id } from './formsDatabase.mjs';

export const migration = (name) =>
  readFile(new URL(`../../supabase/migrations/${name}`, import.meta.url), 'utf8');

/** Actual versioned form and finance routines, inside an isolated database only. */
export async function donationFormsDatabase() {
  const state = await formsDatabase();
  await state.db.exec(`
    create table auth.users(
      id uuid primary key, email text, email_confirmed_at timestamptz
    );
    insert into auth.users(id,email,email_confirmed_at)
      select id, 'fixture-' || id::text || '@example.org', now() from profiles;
  `);
  await state.db.exec(await migration('20261017225316_community_operations.sql'));
  await state.db.exec(await migration('20261023193349_unified_form_workflow.sql'));
  await state.db.query(
    `insert into profiles(id,display_name,permissions)
      values($1,'Fundraising reviewer','{fundraising}'),($2,'Finance staff','{finance}')`,
    [id(7), id(8)],
  );
  return state;
}

export function donationAnswers(definition, overrides = {}) {
  const answers = {
    name: 'Example donor',
    phone: '07700 900123',
    intention: 'I would like to give',
  };
  for (const field of definition.schema.fields) {
    if (!field.required || field.id in answers || field.show_when) continue;
    answers[field.id] = field.type === 'select' ? field.options[0] : 'General support for JIC';
  }
  return { ...answers, ...overrides };
}
