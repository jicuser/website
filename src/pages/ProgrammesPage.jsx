import React from 'react';
import PageHeading from '@/components/PageHeading';
import ProgrammePosters from '@/components/ProgrammePosters';

export default function ProgrammesPage() {
  return (
    <div className="page-transition">
      <PageHeading title="Programmes" topic="events" />
      <ProgrammePosters listing />
    </div>
  );
}
