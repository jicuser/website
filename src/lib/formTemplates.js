/** Interest is a request for information, never an enrolment or a payment. */
export function interestQuestions() {
  return [
    {
      id: 'course_interest',
      label: 'Which class or subject interests you?',
      type: 'text',
      required: true,
    },
    {
      id: 'availability',
      label: 'When could you usually attend?',
      type: 'select',
      required: false,
      options: ['Weekday daytime', 'Weekday evening', 'Weekend', 'Flexible'],
    },
    {
      id: 'experience',
      label: 'What is your current level?',
      type: 'select',
      required: false,
      options: ['New to the subject', 'Some experience', 'More experienced', 'Not sure'],
    },
    { id: 'name', label: 'Your name (adult or parent/guardian)', type: 'text', required: true },
    { id: 'email', label: 'Email address', type: 'email', required: true },
  ];
}

export function classInterestDraft() {
  return {
    description:
      'Tell us which class interests you and when you could attend. This is an expression of interest, not a confirmed place or a payment request. JIC will contact you about availability.',
    schema: { fields: interestQuestions() },
  };
}

/** New programme forms start with the programme's own identity and questions. */
export function programmeFormDraft(page) {
  const enquiry = ['none', 'enquiry'].includes(page.registration);
  const youth = ['/youth', '/youth/classes-skills', '/madrassah'].includes(page.placement);
  const suffix = enquiry
    ? 'enquiry'
    : page.registration === 'interest'
      ? 'interest'
      : 'registration';
  return {
    title: `${page.title || 'Programme'} — ${suffix}`.slice(0, 160),
    slug: `${(page.slug || 'programme').slice(0, 80 - suffix.length - 1).replace(/-$/, '')}-${suffix}`,
    description: `Contact the team about ${page.title || 'this programme'}. ${enquiry ? 'You can ask a question without registering.' : 'The team will confirm availability and the next steps.'} Sending this form does not confirm a place or take a payment.`,
    schema: {
      fields: [
        { id: 'name', label: 'Your name (adult or parent/guardian)', type: 'text', required: true },
        { id: 'email', label: 'Email address', type: 'email', required: true },
        { id: 'phone', label: 'Telephone (optional)', type: 'phone', required: false },
        {
          id: 'enquiry_type',
          label: 'How can we help?',
          type: 'select',
          required: true,
          options: [
            'I would like to take part',
            'Ask about suitability',
            'Ask about dates or availability',
            'I have another question',
          ],
        },
        ...(youth
          ? [
              {
                id: 'contact_type',
                label: 'Who is this enquiry for?',
                type: 'select',
                required: true,
                options: ['Myself (18 or over)', 'Parent or guardian'],
              },
              {
                id: 'learner_age',
                label: 'Young person’s age',
                type: 'select',
                required: true,
                options: ['Under 5', '5–7', '8–10', '11–13', '14–17'],
                show_when: {
                  field: 'contact_type',
                  operator: 'equals',
                  value: 'Parent or guardian',
                },
              },
              {
                id: 'guardian_confirmation',
                label: 'I am an adult parent or guardian enquiring for this young person.',
                type: 'checkbox',
                required: true,
                show_when: {
                  field: 'contact_type',
                  operator: 'equals',
                  value: 'Parent or guardian',
                },
              },
            ]
          : [
              {
                id: 'experience',
                label: 'Experience with this subject (optional)',
                type: 'select',
                required: false,
                options: ['New to the subject', 'Some experience', 'More experienced', 'Not sure'],
              },
            ]),
        {
          id: 'availability',
          label: 'When could you attend? (optional)',
          type: 'select',
          required: false,
          options: ['Weekday daytime', 'Weekday evening', 'Weekend', 'Flexible'],
        },
        {
          id: 'message',
          label: 'Your question or learning goals (optional)',
          type: 'textarea',
          required: false,
        },
      ],
    },
  };
}
