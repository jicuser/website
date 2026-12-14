import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { givingIntent } from '../src/features/operations/givingIntent.js';

test('recognised proposed monthly supporter amounts prefill an existing donation journey', () => {
  for (const value of ['5', '10', '20']) {
    assert.deepEqual(givingIntent('?supporter='+value), {
      amount: value,
      frequency: 'monthly',
      supporter: true,
    });
  }
});

test('invalid or malicious member suggestions do not change a donation', () => {
  for (const url of ['?supporter=500', '?supporter=-1', '?supporter=0010', '?supporter=evil', '?supporter=%3Cscript%3E', '?supporter=', '?supporter=5&supporter=20']) {
    assert.deepEqual(givingIntent(url), { amount: '20', frequency: 'once', supporter: false }, url);
  }
  assert.deepEqual(givingIntent(''), { amount: '20', frequency: 'once', supporter: false });
});

test('My JIC supporter tiers point at the real giving form without implying payments or permissions', () => {
  const member = readFileSync(new URL('../src/features/portal/MemberHome.jsx', import.meta.url), 'utf8');
  const donate = readFileSync(new URL('../src/features/operations/Donations.jsx', import.meta.url), 'utf8');
  assert.match(member, /\['5', '10', '20'\]\.map/);
  assert.match(member, /\/donate\?supporter=/);
  assert.match(donate, /readGiveIntent|givingIntent\(search\)/);
  assert.match(donate, /not an active paid membership|does not activate paid membership/i);
});
