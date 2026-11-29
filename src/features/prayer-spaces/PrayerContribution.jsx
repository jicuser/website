import React from 'react';
import { Link } from 'react-router-dom';
import { BankDetails } from '@/features/operations/Donations';
import { CAMPAIGN_PURPOSE } from '@/features/operations/model';
import PrayerSpaceDialog from './PrayerSpaceDialog';
import { formatPrayerMoney } from './giving';

export default function PrayerContribution({ amountPence, giving, onClose }) {
  return (
    <PrayerSpaceDialog title="Your contribution" onClose={onClose}>
      <p className="ps-dialog-amount">{formatPrayerMoney(amountPence)}</p>
      <p className="ps-contribution-purpose">
        {giving.campaign ? giving.campaign.title : 'Supporting JIC’s charitable work'}
      </p>
      <p>Make your transfer through your banking app using the details below.</p>
      <BankDetails reference={giving.reference} />
      <p className="ps-payment-note">{CAMPAIGN_PURPOSE}</p>
      {giving.campaign && (
        <p className="ps-payment-note">
          Campaign progress updates after your donation is received and confirmed.
        </p>
      )}
      <Link className="ps-button ps-button-navy ps-full" to={giving.href} onClick={onClose}>
        {giving.campaign ? 'Open the campaign' : 'More ways to give'}
      </Link>
    </PrayerSpaceDialog>
  );
}
