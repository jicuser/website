import React from 'react';
import PageChoices from '@/components/PageChoices';

const services = [
  { path: '/prayer-times', title: 'Daily prayers', featured: true },
  { path: '/prayer-times/jummah', title: 'Jummah' },
  { path: '/services/quran-classes', title: 'Qur’an classes' },
  { path: '/services/nikah', title: 'Nikah' },
  { path: '/funerals', title: 'Funeral services' },
  { path: '/ramadan', title: 'Ramadan' },
  { path: '/forms/imam-enquiry', title: 'Speak with the Imam' },
  { path: '/services/certificates', title: 'Certificates' },
];

export default function ReligiousServicesTab() {
  return <PageChoices items={services} label="Worship and religious services" />;
}
