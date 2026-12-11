import React from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, GraduationCap, Mail } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import ManagedPageContent from '@/components/ManagedPageContent';
import { serviceEnquiryForPath } from '@/lib/serviceEnquiries';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { pageTopic } from '@/lib/pageTopics';
import { PageAtmosphere } from '@/components/HeroAtmosphere';

const PAGE_DESCRIPTIONS = {
  '/services/daily-prayers': 'Salah start and Jama’ah times.',
  '/services/jummah': 'Friday Jama’ah and khutbah times.',
  '/services/quran-classes': 'Qur’an classes for children and adults.',
  '/madrassah/contact': 'Classes, admissions and support for current pupils.',
  '/madrassah/policies': 'Request the current policies and parent information from the Madrassah.',
  '/madrassah/student-portal': 'Class information and support for pupils and parents.',
  '/youth/projects': 'Ask about current projects and how to take part.',
  '/youth/activities': 'Ask about current activities, ages and available places.',
  '/youth/trips-events': 'Ask about upcoming trips, dates and parental consent.',
  '/youth/volunteering': 'Tell us how you would like to help and when you are available.',
  '/youth/classes-skills': 'Classes and learning opportunities for young people.',
};

const PAGE_ACTIONS = {
  '/services/daily-prayers': [
    { label: 'Today’s prayer times', to: '/prayer-times', icon: CalendarDays },
  ],
  '/services/jummah': [{ label: 'Jummah times', to: '/prayer-times/jummah', icon: CalendarDays }],
  '/services/quran-classes': [
    { label: 'Find classes', to: '/education', icon: GraduationCap },
    { label: 'Register class interest', to: '/forms/class-interest', icon: Mail },
  ],
  '/services/community-services': [
    { label: 'Community services', to: '/services/community', icon: ArrowRight },
  ],
  '/projects/community-hall': [
    { label: 'Book the hall', to: '/services/hall-booking', icon: CalendarDays },
    { label: 'Contact JIC', to: '/contact', icon: Mail },
  ],
  '/projects/madrassah-floor': [
    { label: 'Visit Madrassah', to: '/madrassah', icon: GraduationCap },
    { label: 'Classes & Courses', to: '/madrassah/classes-courses', icon: ArrowRight },
  ],
  '/projects/main-prayer-hall': [
    { label: 'Prayer times', to: '/prayer-times', icon: CalendarDays },
  ],
  '/funerals/what-to-do': [
    { label: 'Send a funeral support enquiry', to: '/forms/funeral-enquiry', icon: Mail },
  ],
  '/madrassah/student-portal': [
    { label: 'Contact Madrassah', to: '/madrassah/contact', icon: Mail },
    { label: 'Classes & courses', to: '/madrassah/classes-courses', icon: GraduationCap },
  ],
  '/madrassah/policies': [
    { label: 'Ask about Madrassah policies', to: '/madrassah/contact', icon: Mail },
  ],
  '/madrassah/contact': [
    { label: 'Send a Madrassah enquiry', to: '/forms/madrassah-enquiry', icon: Mail },
    { label: 'Pupil enrolment', to: '/madrassah/enrolment', icon: GraduationCap },
  ],
  '/youth/projects': [
    { label: 'Youth at JIC', to: '/youth', icon: ArrowRight },
    { label: 'Ask about youth projects', to: '/forms/youth-enquiry', icon: Mail },
  ],
  '/youth/activities': [
    { label: 'Explore youth activities', to: '/youth', icon: ArrowRight },
    { label: 'Ask about taking part', to: '/forms/youth-enquiry', icon: Mail },
  ],
  '/youth/trips-events': [
    { label: 'Ask about trips & events', to: '/forms/youth-enquiry', icon: Mail },
  ],
  '/youth/volunteering': [
    { label: 'Ask about volunteering', to: '/get-involved/volunteer', icon: ArrowRight },
  ],
  '/youth/classes-skills': [
    { label: 'Explore classes & programmes', to: '/education/programmes', icon: GraduationCap },
    { label: 'Ask about youth learning', to: '/forms/youth-enquiry', icon: Mail },
  ],
};

export default function SectionPage({ title, intro = '', backTo, backLabel = 'Back' }) {
  const { pathname } = useLocation();
  const enquiry = serviceEnquiryForPath(pathname);
  const actions = (enquiry
    ? [
        {
          label: `Send ${enquiry.title.toLowerCase()}${enquiry.slug === 'funeral-enquiry' ? ' enquiry' : ''}`,
          to: `/forms/${enquiry.slug}`,
          icon: Mail,
        },
      ]
    : PAGE_ACTIONS[pathname]) || [{ label: 'Contact the centre', to: '/contact', icon: Mail }];

  return (
    <section className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 sm:py-7 lg:px-8">
      <div className="max-w-3xl jic-atmosphere-host">
        <JicTopicIcon
          className="float-right ml-4 mb-2"
          topic={pageTopic(pathname) || 'community'}
          size={72}
          variant="arch"
        />
        <ManagedPageContent
          fallbackTitle={title}
          fallbackBody={PAGE_DESCRIPTIONS[pathname] || enquiry?.description || intro}
        />

        {(actions.length > 0 || backTo) && (
          <div className="mt-5 flex flex-wrap gap-2">
            {actions.map(({ label, to, href, icon: Icon }) =>
              href ? (
                <a
                  key={label}
                  href={href}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition hover:border-primary/40"
                >
                  <Icon size={16} />
                  {label}
                </a>
              ) : (
                <Link
                  key={label}
                  to={to}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition hover:border-primary/40"
                >
                  <Icon size={16} />
                  {label}
                </Link>
              ),
            )}

            {backTo && (
              <Link
                to={backTo}
                className="inline-flex min-h-[44px] items-center gap-2 px-2 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft size={15} />
                {backLabel}
              </Link>
            )}
          </div>
        )}
        <PageAtmosphere pagePath={pathname} />
      </div>
    </section>
  );
}
