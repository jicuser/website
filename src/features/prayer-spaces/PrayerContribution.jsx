import React from 'react';
import { Link } from 'react-router-dom';
import { BankDetails } from '@/features/operations/Donations';
import { CAMPAIGN_PURPOSE } from '@/features/operations/model';
import PrayerSpaceDialog from './PrayerSpaceDialog';
import { formatPrayerMoney } from './giving';
import { donationEnquiryPath } from '@/lib/donationEnquiries';

export default function PrayerContribution({
  amountPence,
  giving,
  spaceId,
  spaceUnavailable,
  onClose,
}) {
  return (
    <PrayerSpaceDialog title="Your contribution" onClose={onClose}>
      <p className="ps-dialog-amount">{formatPrayerMoney(amountPence)}</p>
      <p className="ps-contribution-purpose">
        {giving.campaign ? giving.campaign.title : 'Supporting JIC’s charitable work'}
      </p>
      <p>Make your transfer through your banking app using the details below.</p>
      <BankDetails reference={giving.reference} />
      {spaceId && giving.campaign && (
        <p className="ps-space-transfer-note">
          <strong>Your selected space: {spaceId}.</strong>{' '}
          {spaceUnavailable
            ? 'Matching to this space cannot be confirmed right now. You can still mention the number in your enquiry.'
            : 'Keep the bank reference shown above and mention this number when contacting JIC about the transfer.'}{' '}
          Choosing a space does not reserve it.
        </p>
      )}
      <p className="ps-payment-note">{CAMPAIGN_PURPOSE}</p>
      {giving.campaign && (
        <p className="ps-payment-note">
          Campaign progress updates after your donation is received and confirmed.
        </p>
      )}
      <p className="ps-payment-note">
        Tell the team which space interests you, or report your transfer for the treasurer to check.
      </p>
      <Link
        className="ps-button ps-button-gold ps-full"
        to={donationEnquiryPath('prayer-space-support', {
          amount: String(amountPence / 100),
          space: spaceId,
        })}
        onClick={onClose}
      >
        Send a prayer-space enquiry
      </Link>
      <Link className="ps-button ps-button-navy ps-full" to={giving.href} onClick={onClose}>
        {giving.campaign ? 'Open the campaign' : 'More ways to give'}
      </Link>
    </PrayerSpaceDialog>
  );
}
