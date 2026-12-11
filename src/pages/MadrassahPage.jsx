import React from 'react';
import { BookOpen, FileText, Mail, Users, UserPlus } from 'lucide-react';
import PageHeading from '@/components/PageHeading';
import PageChoices from '@/components/PageChoices';
import AboutSection from '@/components/sections/madrassah/AboutSection';

const overviewTiles = [
  {
    path: '/madrassah/enrolment',
    title: 'Enrolment',
    icon: UserPlus,
    featured: true,
  },
  {
    path: '/madrassah/classes-courses',
    title: 'Classes',
    icon: BookOpen,
  },
  {
    path: '/madrassah/student-portal',
    title: 'Student information',
    icon: Users,
  },
  { path: '/madrassah/contact', title: 'Contact', icon: Mail },
  { path: '/madrassah/policies', title: 'Policies', icon: FileText },
];
export default function MadrassahPage() {
  return (
    <div className="page-transition jic-learning-page">
      <PageHeading title="Madrassah" icon={BookOpen} />
      <PageChoices items={overviewTiles} label="Madrassah choices" />
      <AboutSection />
    </div>
  );
}
