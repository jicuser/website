import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { seasonDays } from '../src/lib/bookingCalendar.js';
import {
  readRamadanProgramme,
  validateRamadanProgramme,
  ramadanClockInstant,
  ramadanCountdown,
  ramadanCountdownParts,
} from '../src/features/ramadan/programme.js';

test('Ramadan countdown only uses confirmed dates and saved Fajr / Maghrib times', () => {
  const season = { id: 'season', start_date: '2027-02-08', day_count: 29 };
  const days = seasonDays(season);
  const rows = [
    { d_date: '2027-02-08', fajr_begins: '05:45', maghrib_begins: '17:05' },
    { d_date: '2027-02-09', fajr_begins: '05:43', maghrib_begins: '17:07' },
  ];
  const programme = readRamadanProgramme({ dates_confirmed: true });
  assert.equal(
    ramadanCountdown(
      season,
      readRamadanProgramme({}),
      days,
      rows,
      new Date('2027-02-08T10:00:00Z'),
    ),
    null,
  );
  assert.equal(
    ramadanCountdown(season, programme, days, [], new Date('2027-02-08T10:00:00Z')),
    null,
  );
  assert.deepEqual(
    ramadanCountdown(season, programme, days, rows, new Date('2027-02-07T05:45:00Z')),
    { label: 'Until the first fast', date: '2027-02-08', seconds: 86400 },
  );
  assert.deepEqual(
    ramadanCountdown(season, programme, days, rows, new Date('2027-02-08T05:44:00Z')),
    { label: 'Suhoor ends in', date: '2027-02-08', seconds: 60 },
  );
  assert.deepEqual(
    ramadanCountdown(season, programme, days, rows, new Date('2027-02-08T17:04:50Z')),
    { label: 'Iftar in', date: '2027-02-08', seconds: 10 },
  );
  assert.equal(
    ramadanCountdown(season, programme, days, rows, new Date('2027-02-08T17:05:00Z')).label,
    'Next fast begins in',
  );
  assert.equal(
    ramadanCountdown(season, programme, days, rows, new Date('2027-03-30T12:00:00Z')),
    null,
  );
  assert.deepEqual(ramadanCountdownParts(90061), ['01', '01', '01', '01']);
});

test('Ramadan clocks use Europe/London across summer time and reject invalid rows', () => {
  assert.equal(
    new Date(ramadanClockInstant('2027-03-27', '06:00')).toISOString(),
    '2027-03-27T06:00:00.000Z',
  );
  assert.equal(
    new Date(ramadanClockInstant('2027-03-28', '06:00')).toISOString(),
    '2027-03-28T05:00:00.000Z',
  );
  assert.equal(
    new Date(ramadanClockInstant('2027-10-31', '06:00')).toISOString(),
    '2027-10-31T06:00:00.000Z',
  );
  assert.equal(ramadanClockInstant('2027-02-30', '06:00'), null);
  assert.equal(ramadanClockInstant('2027-02-08', '25:00'), null);
  assert.equal(ramadanClockInstant('2027-02-08', null), null);
});

test('Ramadan programme validates bounded fields and defaults to unconfirmed dates', () => {
  const base = readRamadanProgramme({});
  assert.equal(base.dates_confirmed, false);
  assert.equal(base.iftar_location, '');
  assert.equal(base.iftar_arrival_minutes, null);
  assert.equal(base.reading_plan_enabled, true);
  assert.deepEqual(validateRamadanProgramme(base), base);
  assert.throws(() => validateRamadanProgramme({ ...base, iftar_arrival_minutes: 121 }));
  assert.throws(() => validateRamadanProgramme({ ...base, dates_confirmed: 'true' }));
  assert.throws(() => validateRamadanProgramme({ ...base, announcement: 'x'.repeat(601) }));
});

test('programme RPC protects permissions, concurrent edits and confirmation after date changes', async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role;
    create schema auth;create schema private;
    grant usage on schema auth,private,public to anon,authenticated;
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function private.has_permission(required text) returns boolean language sql stable as $$select required=current_setting('test.permission',true)$$;
    create table public.ramadan_seasons(id uuid primary key,title text,start_date date,day_count integer,published boolean,updated_at timestamptz default now());
    create function private.calendar_audit(text,uuid,text) returns void language sql as $$select$$;
    grant select on public.ramadan_seasons to authenticated;
    create function public.ramadan_calendar_public() returns jsonb language sql stable security definer set search_path='' as $$select jsonb_build_object('season',to_jsonb(s)) from public.ramadan_seasons s where published limit 1$$;
    grant execute on function public.ramadan_calendar_public() to anon,authenticated;
    insert into public.ramadan_seasons values('00000000-0000-0000-0000-000000000001','Ramadan','2027-02-08',29,true,now());`);
  await db.exec(
    await readFile(
      new URL(
        '../supabase/migrations/20261130035527_ramadan_public_programme.sql',
        import.meta.url,
      ),
      'utf8',
    ),
  );
  const base = {
    ...readRamadanProgramme({}),
    dates_confirmed: true,
    iftar_location: 'Main hall',
    iftar_arrival_minutes: 15,
    private_note: 'must not be published',
  };
  const save = async (permission, revision, programme = base, role = 'authenticated') => {
    await db.query(
      "select set_config('test.permission',$1,false),set_config('request.jwt.claim.sub',$2,false)",
      [permission, '00000000-0000-0000-0000-000000000002'],
    );
    await db.exec(`set role ${role}`);
    try {
      return (
        await db.query(
          "select public.save_ramadan_programme('00000000-0000-0000-0000-000000000001',$1::jsonb,$2) result",
          [JSON.stringify(programme), revision],
        )
      ).rows[0].result;
    } finally {
      await db.exec('reset role');
    }
  };
  await assert.rejects(save('content', 0), /access required/);
  await assert.rejects(save('fundraising', 0, base, 'anon'), /permission denied/);
  const result = await save('fundraising', 0);
  assert.equal(result.programme_revision, 1);
  assert.equal(result.programme.dates_confirmed, true);
  assert.equal(result.programme.iftar_location, 'Main hall');
  assert.equal(Object.hasOwn(result.programme, 'private_note'), false);
  await assert.rejects(save('finance', 0), /another editor/);
  await assert.rejects(
    save('finance', 1, { ...base, iftar_arrival_minutes: 15.5 }),
    /whole minutes/,
  );
  await assert.rejects(
    save('finance', 1, { ...base, reading_plan_enabled: 'true' }),
    /valid programme option/,
  );
  await db.exec(
    "update public.ramadan_seasons set start_date='2027-02-09' where id='00000000-0000-0000-0000-000000000001'",
  );
  const row = (await db.query('select programme,programme_revision from public.ramadan_seasons'))
    .rows[0];
  assert.equal(row.programme.dates_confirmed, false);
  assert.equal(row.programme_revision, 2);
  assert.equal(row.programme.iftar_location, 'Main hall');
  await assert.rejects(save('finance', 1), /another editor/);
  const publicData = (await db.query('select public.ramadan_calendar_public() result')).rows[0]
    .result;
  assert.deepEqual(publicData.season.programme, row.programme);
  await db.exec('set role authenticated');
  await assert.rejects(
    db.query("update public.ramadan_seasons set programme='{}'"),
    /permission denied/,
  );
  await db.exec('reset role');
  await db.exec(
    await readFile(
      new URL('../supabase/migrations/20261215190000_ramadan_iftar_meals.sql', import.meta.url),
      'utf8',
    ),
  );
  const day = { menu: 'Dates and rice', people: 120, cost_pence: 24000 };
  const dates = { '2027-02-09': { ...day, private_note: 'never public' } };
  await assert.rejects(save('content', 3, { ...base, iftar_days: dates }), /access required/);
  await assert.rejects(
    save('finance', 3, { ...base, iftar_days: { '2027-02-08': day } }),
    /within this Ramadan/,
  );
  await assert.rejects(
    save('finance', 3, { ...base, iftar_days: { '2027-02-09': { ...day, people: -1 } } }),
    /people served/,
  );
  const saved = await save('fundraising', 3, { ...base, iftar_days: dates });
  assert.deepEqual(saved.programme.iftar_days, { '2027-02-09': day });
  const { iftar_days: _, ...legacy } = base;
  const resaved = await save('finance', 4, legacy);
  assert.deepEqual(resaved.programme.iftar_days, saved.programme.iftar_days);
  await db.exec('set role anon');
  const published = (await db.query('select public.ramadan_calendar_public() result')).rows[0]
    .result;
  assert.deepEqual(published.season.programme.iftar_days, saved.programme.iftar_days);
  await db.exec('reset role');
  await db.exec("update public.ramadan_seasons set start_date='2027-02-10',published=false");
  const outOfRange = (await db.query('select programme from public.ramadan_seasons')).rows[0]
    .programme;
  assert.deepEqual(outOfRange.iftar_days, {});
  assert.equal(
    (await db.query('select public.ramadan_calendar_public() result')).rows[0].result,
    null,
  );
});

test('public programme preserves only bounded Iftar details keyed to valid dates', () => {
  const date = '2027-02-09';
  const day = { menu: '  Dates and rice  ', people: 120, cost_pence: 24000 };
  const programme = readRamadanProgramme({
    iftar_days: { [date]: { ...day, staff_note: 'not public' }, '2027-02-30': day },
  });
  assert.deepEqual(programme.iftar_days, {
    [date]: { ...day, menu: 'Dates and rice' },
  });
  assert.throws(() =>
    validateRamadanProgramme({ ...programme, iftar_days: { [date]: { ...day, people: -1 } } }),
  );
  assert.deepEqual(readRamadanProgramme({}).iftar_days, {});
});
