/** Each programme has its own inbox. The general class form is for finding a class. */
export const PROGRAMME_ENQUIRIES = [
  ['fundamentals-of-arabic', 'Fundamentals of Arabic', 'education'],
  ['seekers-gateway', 'The Seeker’s Gateway', 'education'],
  ['youth-islamic-studies', 'Youth Islamic Studies', 'youth'],
  ['open-quran-circle', 'Open Qur’an Circle', 'worship'],
  ['after-maghrib', 'After Maghrib', 'worship'],
  ['adhan-iqamah-course', 'Adhan & Iqamah Course', 'worship'],
].map(([programme, pageName, topic]) => ({
  slug: `${programme}-enquiry`,
  title: `${pageName} enquiry`,
  page: `/pages/${programme}`,
  pageName,
  topic,
  group: 'education',
  description: `Ask the team about ${pageName}, suitability or taking part.`,
  receiptNote:
    'The team will follow up about this programme. Your enquiry does not confirm a place or take a payment.',
}));
