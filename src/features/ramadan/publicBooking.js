import { toPence } from '../operations/model.js';

export function sponsorshipRequestProblem({ name = '', contact = '', amount = '', kind }) {
  if (name.trim().length < 2 || name.length > 120)
    return { field: 'sponsor-name', message: 'Enter your name using 2–120 characters.' };
  const value = contact.trim();
  const validContact = value.includes('@')
    ? value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    : value.length <= 80 && /^[+\d\s().-]+$/.test(value) && value.replace(/\D/g, '').length >= 6;
  if (!validContact)
    return { field: 'sponsor-contact', message: 'Enter a valid phone number or email address.' };
  try {
    if (amount !== '') toPence(amount);
    else if (kind === 'daily') throw new Error('Enter your amount per day.');
  } catch (failure) {
    return { field: 'sponsor-amount', message: failure.message };
  }
  return null;
}

/** Totals use integer pennies. A missing amount remains unconfirmed. */
export function sponsorshipPledge(amount, days) {
  if (amount === '' || !Number.isInteger(days) || days < 1 || days > 30) return null;
  try {
    return toPence(amount) * days;
  } catch {
    return null;
  }
}
