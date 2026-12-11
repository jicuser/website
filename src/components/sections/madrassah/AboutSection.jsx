import React from 'react';
import { BookOpen, GraduationCap, Users } from 'lucide-react';

const features = [
  {
    icon: <BookOpen size={20} aria-hidden="true" />,
    title: 'Qur’an & Islamic studies',
    description: 'Qur’an recitation, memorisation, Islamic studies and Arabic.',
  },
  {
    icon: <GraduationCap size={20} aria-hidden="true" />,
    title: 'Class placement',
    description: 'Classes are matched to your child’s age and previous learning.',
  },
  {
    icon: <Users size={20} aria-hidden="true" />,
    title: 'Support for families',
    description:
      'Discuss any learning, access or communication needs with the team before enrolment.',
  },
];

const AboutSection = () => (
  <details className="jic-details-section">
    <summary>About our Madrassah</summary>
    <div>
      <p>Qur’an, Arabic and Islamic studies for children and young people.</p>
      <ul className="jic-information-list">
        {features.map((feature) => (
          <li key={feature.title}>
            {feature.icon}
            <div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  </details>
);

export default AboutSection;
