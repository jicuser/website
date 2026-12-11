import React from 'react';
import { BookOpen, GraduationCap } from 'lucide-react';
import PageHeading from '@/components/PageHeading';
import PageChoices from '@/components/PageChoices';

const choices = [
  {
    path: '/madrassah/enrolment',
    title: 'Madrassah enrolment',
    icon: GraduationCap,
  },
  {
    path: '/education/courses',
    title: 'Adult classes',
    icon: BookOpen,
  },
];
export default function EducationEnrolmentPage() {
  return (
    <section className="page-transition">
      <PageHeading title="Enrolment" icon={GraduationCap} />
      <PageChoices items={choices} label="Enrolment options" />
    </section>
  );
}
