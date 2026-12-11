import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DONATION_ENQUIRIES,
  campaignDonationEnquiry,
  donationEnquiryPath,
  donationFormPrefill,
  projectSupportForm,
} from '../src/lib/donationEnquiries.js';
import { serviceEnquiry } from '../src/lib/serviceEnquiries.js';
import { formGroups, filterFormLibrary } from '../src/lib/formLibrary.js';
import { pageTopic } from '../src/lib/pageTopics.js';

test('every existing giving area has its own named inbox and donations admin group', () => {
  for (const entry of DONATION_ENQUIRIES) {
    assert.equal(serviceEnquiry(entry.slug).group, 'donations');
    assert.deepEqual(formGroups({ slug: entry.slug }, true), ['donations']);
    assert.ok(pageTopic(`/forms/${entry.slug}`));
  }
  assert.equal(projectSupportForm('main-prayer-hall'), 'prayer-space-support');
  assert.equal(projectSupportForm('wudu-area'), 'wudu-area-support');
  assert.equal(projectSupportForm('community-hall'), 'community-hall-support');
  assert.equal(projectSupportForm('madrassah-floor'), 'madrassah-floor-support');
  assert.equal(projectSupportForm('unknown-area'), 'donation-enquiry');
  assert.deepEqual(formGroups({ slug: 'fajr-breakfast-support' }, true), ['donations']);
  assert.deepEqual(formGroups({ slug: 'fajr-club-registration' }, true), ['education']);
});

test('a valid selected amount, frequency and prayer space survive the link without confirming a payment', () => {
  const path = donationEnquiryPath('prayer-space-support', { amount: '20.50', space: 'R02-S03' });
  assert.deepEqual(donationFormPrefill('prayer-space-support', path.slice(path.indexOf('?'))), {
    amount: '20.50',
    space_id: 'R02-S03',
  });
  const general = donationEnquiryPath('donation-enquiry', { amount: '5', frequency: 'monthly' });
  assert.deepEqual(donationFormPrefill('donation-enquiry', general.slice(general.indexOf('?'))), {
    amount: '5',
    frequency: 'Monthly',
  });
  const injected = donationFormPrefill(
    'donation-enquiry',
    '?amount=20&intention=paid&status=confirmed&campaign_id=other&form_id=another&space=A1',
  );
  assert.deepEqual(injected, { amount: '20' });
  assert.equal(donationEnquiryPath('../admin'), '/forms/donation-enquiry');
});

test('ambiguous or malformed URL details are ignored and unrelated forms are never prefilled', () => {
  for (const amount of ['-1', '0', 'Infinity', '1e6', '1000001', '20.123', '<script>'])
    assert.deepEqual(
      donationFormPrefill('donation-enquiry', `?amount=${encodeURIComponent(amount)}`),
      {},
    );
  for (const search of [
    '?amount=5&amount=10',
    '?space=A1&space=B1',
    '?space=../admin',
    '?space=%3Cscript%3E',
    '?frequency=monthly&frequency=once',
  ])
    assert.deepEqual(donationFormPrefill('prayer-space-support', search), {});
  assert.deepEqual(donationFormPrefill('contact-us', '?amount=50'), {});
  assert.deepEqual(donationFormPrefill('donation-enquiry', '?frequency=ramadan'), {});
});

test('future campaign forms join the donations filter by their server-assigned identity', () => {
  const slug = 'campaign-123456781234423482341234567890ab-support';
  const entry = campaignDonationEnquiry(slug);
  assert.equal(entry.topic, 'giving');
  assert.equal(serviceEnquiry(slug).group, 'donations');
  const rows = [
    { slug, title: 'Family fundraiser' },
    { slug: 'class-interest', title: 'Classes' },
  ];
  assert.deepEqual(
    filterFormLibrary(rows, { group: 'donations' }, (form) => Boolean(serviceEnquiry(form.slug))),
    [rows[0]],
  );
  for (const invalid of [
    'campaign-new-support',
    '../campaign',
    'campaign-' + 'a'.repeat(33) + '-support',
  ])
    assert.equal(campaignDonationEnquiry(invalid), null);
});
