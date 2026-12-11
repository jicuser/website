import React from 'react';
import { BookOpen, GraduationCap } from 'lucide-react';
import PageChoices from '@/components/PageChoices';

const choices = [
  {
    path: '/madrassah',
    title: 'Madrassah',
    icon: GraduationCap,
  },
  {
    path: '/education/courses',
    title: 'Adult classes',
    icon: BookOpen,
  },
];
export default function EducationalProgramsTab() {
  return <PageChoices items={choices} label="Classes and education" />;
}
