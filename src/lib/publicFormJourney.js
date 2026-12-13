import { money, toPence } from '../features/operations/model.js';
import { campaignDonationEnquiry } from './donationEnquiries.js';
import { visibleFields } from './customForms.js';

/** Shown as a preference only, never as a check of availability. */
export function bookingDate(slug, fields, answers) {
  if (!['hall-booking', 'nikah-enquiry'].includes(slug)) return '';
  const field = visibleFields(fields, answers).find(
    ({ id, type }) => type === 'date' && ['preferred_date', 'jic_booking_date'].includes(id),
  );
  const value = field && answers[field.id];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : '';
}

/** Use the published form identity, not a display name supplied in the URL. */
export function donationPurpose(service, formTitle) {
  if (service?.group !== 'donations') return '';
  return campaignDonationEnquiry(service.slug)
    ? formTitle?.replace(/ — support enquiry$/u, '').trim() || service.pageName
    : service.pageName;
}

export function donationReceiptDetails(slug, purpose, answers) {
  if (!purpose) return [];
  let forLabel = purpose;
  if (slug === 'donation-enquiry' && typeof answers.purpose === 'string')
    forLabel = answers.purpose.trim() || purpose;
  if (slug === 'prayer-space-support') {
    if (answers.support_for === 'The main prayer hall') forLabel = 'Main prayer hall';
    if (answers.support_for === 'A prayer space')
      forLabel = /^[A-Z0-9][A-Z0-9-]{0,29}$/i.test(answers.space_id || '')
        ? `Prayer space ${answers.space_id} (requested)`
        : 'A prayer space';
  }
  const transferReported = answers.intention === 'I have made a bank transfer';
  const amount = slug === 'fajr-breakfast-support' ? answers.donation_amount : answers.amount;
  const rows = [['For', forLabel]];
  if (slug !== 'fajr-breakfast-support' || answers.offer_kind === 'Money') {
    let displayAmount = 'Not provided';
    if (amount !== undefined) {
      try {
        displayAmount = money(toPence(amount));
      } catch {
        displayAmount = 'Not stated as a valid amount';
      }
    }
    rows.push([transferReported ? 'Reported amount' : 'Proposed amount', displayAmount]);
  }
  rows.push([
    'Payment status',
    transferReported
      ? 'Transfer reported, receipt not confirmed'
      : 'No payment was taken by this form',
  ]);
  return rows;
}

/** A same-key retry can return the original success even after the visitor edits the form. */
export function unchangedReceiptContext(previous, next) {
  return previous === undefined || JSON.stringify(previous) === JSON.stringify(next) ? next : null;
}
