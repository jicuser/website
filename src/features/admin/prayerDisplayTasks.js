import { canUseAdminSection } from '../../content/adminNavigation.js';

const GROUPS = [
  {
    id: 'times',
    title: 'Prayer times & downloads',
    icon: 'clock',
    description:
      'Save the times once. The website, timetable downloads and TV prayer boards use the same timetable.',
    tasks: [
      {
        id: 'month',
        title: 'Create or edit a month',
        detail: 'Set the month, check each day and save.',
        section: 'prayer',
        view: 'month',
        permission: 'prayer_times',
      },
      {
        id: 'daily',
        title: 'Change a day',
        detail: 'Adjust begins and jamaah times for a specific date.',
        section: 'prayer',
        view: 'daily',
        permission: 'prayer_times',
      },
      {
        id: 'jummah',
        title: 'Jummah times',
        detail: 'Manage the weekly schedule and Friday exceptions.',
        section: 'prayer',
        view: 'jummah',
        permission: 'prayer_times',
      },
      {
        id: 'design',
        title: 'Timetable design & downloads',
        detail: 'Choose colours and layout, then download or print the month.',
        section: 'prayer',
        view: 'design',
        permission: 'prayer_times',
      },
      {
        id: 'additional',
        title: 'Sunset & Zawal',
        detail: 'Review the additional times shown with the timetable.',
        section: 'prayer',
        view: 'additional',
        permission: 'prayer_times',
      },
      {
        id: 'csv',
        title: 'Import a timetable',
        detail: 'Upload a CSV and check the changes before saving.',
        section: 'prayer',
        view: 'csv',
        permission: 'prayer_times',
      },
    ],
  },
  {
    id: 'screens',
    title: 'TV screens',
    icon: 'monitor',
    description:
      'Open a screen to choose its everyday board, colours, layout and rotation. Prayer-time displays take priority over everyday content.',
    tasks: [
      {
        id: 'tv',
        title: 'Layouts, colours & rotation',
        detail:
          'Show prayer times, notices, Ramadan or the prayer-space appeal; preview before saving.',
        section: 'tv',
        permission: 'tv',
      },
    ],
  },
  {
    id: 'ramadan',
    title: 'Ramadan',
    icon: 'moon',
    description:
      'Keep the Ramadan programme and sponsorship boards together. Prayer times are still edited in the timetable.',
    tasks: [
      {
        id: 'programme',
        title: 'Ramadan page & programme',
        detail:
          'Confirm dates, Iftar location and arrival, Taraweeh details and reading-plan visibility.',
        section: 'ramadan',
        view: 'programme',
        permission: 'ramadan',
      },
      {
        id: 'ramadan',
        title: 'Ramadan plans & sponsorships',
        detail: 'Manage Iftar, Suhoor, Daily Giving and the public Ramadan display.',
        section: 'ramadan',
        permission: 'ramadan',
      },
    ],
  },
  {
    id: 'spaces',
    title: 'Prayer-space appeal',
    icon: 'building',
    description:
      'The landing page and TV appeal share the same published hall and confirmed space funding.',
    tasks: [
      {
        id: 'appeal',
        title: 'Landing page & hall layout',
        detail: 'Edit the page, short link, hall dimensions, pillars and available spaces.',
        section: 'prayer_space',
        permission: 'content',
      },
      {
        id: 'sponsors',
        title: 'Space funding & sponsors',
        detail: 'Record allocations and assignments; choose public names or Anonymous.',
        section: 'prayer_space',
        tab: 'sponsors',
        anyPermissions: ['finance', 'fundraising'],
      },
    ],
  },
];

export function prayerDisplayTaskGroups(can) {
  return GROUPS.map((group) => ({
    ...group,
    tasks: group.tasks.filter((task) => canUseAdminSection(task, can)),
  })).filter((group) => group.tasks.length);
}
