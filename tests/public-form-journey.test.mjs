import assert from 'node:assert/strict';
import test from 'node:test';
import {
  bookingDate,
  donationPurpose,
  donationReceiptDetails,
  unchangedReceiptContext,
} from '../src/lib/publicFormJourney.js';

test('booking context exposes a visible, real calendar date only as a preference', () => {
  const fields = [{ id: 'preferred_date', type: 'date' }];
  assert.equal(bookingDate('hall-booking', fields, { preferred_date: '2027-03-20' }), '2027-03-20');
  assert.equal(bookingDate('hall-booking', fields, { preferred_date: '2027-02-29' }), '');
  assert.equal(bookingDate('contact-us', fields, { preferred_date: '2027-03-20' }), '');
});

test('displayed campaign purpose comes from the published donation form', () => {
  const service = {
    slug: 'campaign-51000000000040008000000000000001-support',
    pageName: 'Community fundraising',
    group: 'donations',
  };
  assert.equal(
    donationPurpose(service, 'Prayer hall appeal — support enquiry'),
    'Prayer hall appeal',
  );
  assert.equal(donationPurpose(service, null), 'Community fundraising');
  assert.equal(donationPurpose({ ...service, group: 'education' }, 'Class enquiry'), '');
});

test('donation summary does not treat malformed amounts, reported transfers or caller flags as payment', () => {
  assert.deepEqual(
    donationReceiptDetails('donation-enquiry', 'JIC', {
      purpose: 'General support for JIC',
      intention: 'I have made a bank transfer',
      amount: '£five',
      payment_status: 'received',
    }),
    [
      ['For', 'General support for JIC'],
      ['Reported amount', 'Not stated as a valid amount'],
      ['Payment status', 'Transfer reported, receipt not confirmed'],
    ],
  );
  assert.deepEqual(
    donationReceiptDetails('prayer-space-support', 'Prayer-space appeal', {
      support_for: 'A prayer space',
      space_id: 'B-006',
      amount: '125.5',
    }),
    [
      ['For', 'Prayer space B-006 (requested)'],
      ['Proposed amount', '£125.50'],
      ['Payment status', 'No payment was taken by this form'],
    ],
  );
});

test('if details change across retries, an idempotent response cannot confirm either version', () => {
  const original = [['Proposed amount', '£20']];
  const edited = [['Proposed amount', '£30']];
  assert.deepEqual(unchangedReceiptContext(undefined, original), original);
  assert.deepEqual(unchangedReceiptContext(original, [...original]), original);
  assert.equal(unchangedReceiptContext(original, edited), null);
  assert.equal(unchangedReceiptContext(null, original), null);
});
