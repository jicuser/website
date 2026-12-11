import React from 'react';
import { BookOpen, GraduationCap, UserPlus } from 'lucide-react';
import PageHeading from '@/components/PageHeading';
import GuidancePanel from '@/features/guidance/GuidancePanel';
import PageChoices from '@/components/PageChoices';

const choices = [
  { path: '/education/courses', title: 'Adult classes', icon: BookOpen },
  { path: '/madrassah', title: 'Madrassah', icon: GraduationCap },
  { path: '/education/programmes', title: 'All programmes', icon: BookOpen },
  { path: '/education/enrolment', title: 'Enrolment', icon: UserPlus },
  { path: '/learning/arabic', title: 'Arabic playground', icon: BookOpen },
];
export default function EducationPage() {
  return (
    <div className="page-transition">
      <PageHeading title="Education" icon={GraduationCap} />
      <PageChoices items={choices} label="Education choices" />
      <details className="jic-details-section">
        <summary>Help choosing a class</summary>
        <div>
          <GuidancePanel journeyId="education" />
        </div>
      </details>
    </div>
  );
}
