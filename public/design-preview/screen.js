import { screens } from './catalog.js?v=20261210-3';
const params = new URLSearchParams(location.search);
const screen = screens.find((item) => item.id === params.get('screen')) || screens[0];
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icons = {
  arrow: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  book: '<path d="M12 5v15M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-3-1-6-2-10 1Z"/>',
  people:
    '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5"/>',
  heart: '<path d="M20 5a5 5 0 0 0-8 1 5 5 0 0 0-8-1c-5 5 3 11 8 15 5-4 13-10 8-15Z"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18M7 15h2m4 0h2m2 0h1M7 18h2m4 0h2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  home: '<path d="m3 10 9-7 9 7v11h-7v-7h-4v7H3Z"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  check: '<path d="m5 12 4 4L20 5"/>',
  shield: '<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6Z"/><path d="m8 12 3 3 5-6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  screen: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 22h8m-4-5v5"/>',
  wallet:
    '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M18 6V3H5a2 2 0 0 0-2 3m13 6h5v4h-5Z"/>',
  edit: '<path d="m4 17-1 4 4-1L21 6l-3-3Z"/><path d="m15 6 3 3"/>',
  bell: '<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5Zm5 4h4"/>',
  pin: '<path d="M19 9c0 6-7 13-7 13S5 15 5 9a7 7 0 1 1 14 0Z"/><circle cx="12" cy="9" r="2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
  play: '<path d="m8 4 12 8L8 20Z"/>',
  mail: '<rect x="2" y="5" width="20" height="15" rx="2"/><path d="m2 6 10 7L22 6"/>',
  star: '<path d="m12 2 3 6 7 1-5 5 1 8-6-4-6 4 1-8-5-5 7-1Z"/>',
  folder: '<path d="M3 5h6l2 3h10v13H3Z"/>',
  link: '<path d="m10 14 4-4M7 16l-1 1a4 4 0 0 1-5-5l5-5a4 4 0 0 1 5 0m2 1 1-1a4 4 0 0 1 5 5l-5 5a4 4 0 0 1-5 0"/>',
};
const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.grid}</svg>`;
const button = (label, target, style = '') =>
  `<button type="button" class="button ${style}" data-screen="${target}">${label}${icon('arrow')}</button>`;
const textButton = (label, target) =>
  `<button type="button" class="text-button" data-screen="${target}">${label}${icon('arrow')}</button>`;
const localButton = (label, action, style = '') =>
  `<button type="button" class="button ${style}" data-action="${action}">${label}${icon('arrow')}</button>`;
const chip = (text, style = '') => `<span class="chip ${style}">${text}</span>`;
const avatar = (name, style = '') =>
  `<span class="avatar ${style}" aria-hidden="true">${escape(name.slice(0, 1))}</span>`;
const iconTile = (name, style = '') => `<span class="icon-tile ${style}">${icon(name)}</span>`;
const field = (label, placeholder = '', type = 'text') =>
  `<label class="form-field">${label}<input type="${type}" placeholder="${placeholder}" autocomplete="off"></label>`;
const textarea = (label, value = '') =>
  `<label class="form-field">${label}<textarea rows="3">${value}</textarea></label>`;
const select = (label, values, id = '') =>
  `<label class="filter-field">${label}<select ${id ? `id="${id}"` : ''}>${values.map((v) => (Array.isArray(v) ? `<option value="${v[0]}">${v[1]}</option>` : `<option>${v}</option>`)).join('')}</select></label>`;
const sectionHeading = (title, action = '') =>
  `<div class="section-heading"><h2>${title}</h2>${action}</div>`;
const row = (name, description, target, kind = 'book') =>
  `<div class="row">${iconTile(kind)}<div class="grow"><strong>${name}</strong><p>${description}</p></div>${target ? `<button type="button" aria-label="Open ${name}" data-screen="${target}">${icon('chevron')}</button>` : ''}</div>`;
const card = (name, description, target, kind = 'book', style = '') =>
  `<article class="card ${style}">${iconTile(kind)}<h3>${name}</h3><p>${description}</p>${target ? textButton('Explore', target) : ''}</article>`;
const intro = (
  title = screen.title,
  description = screen.description,
  eyebrow = screen.group,
  extra = '',
) =>
  `<div class="intro"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p>${description}</p></div>${extra}</div>`;
let artId = 0;
function dawnArt() {
  const id = `dawn-${++artId}`;
  return `<svg class="hero-art" viewBox="0 0 350 340" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b78b58" stop-opacity=".14"/><stop offset="1" stop-color="#e9bd7f" stop-opacity=".28"/></linearGradient><clipPath id="clip-${id}"><path d="M64 298V148Q64 91 175 26Q286 91 286 148V298Z"/></clipPath></defs><circle cx="175" cy="175" r="150" fill="none" stroke="#9dbca1" opacity=".08"/><circle cx="175" cy="175" r="137" fill="none" stroke="#9dbca1" opacity=".07"/><path d="M54 308V146Q54 83 175 15Q296 83 296 146V308Z" stroke="#d5b27c" stroke-width="1.4" fill="none" opacity=".8"/><path d="M64 298V148Q64 91 175 26Q286 91 286 148V298Z" fill="url(#${id})" stroke="#bd9a65" stroke-width="1"/><g clip-path="url(#clip-${id})"><circle cx="175" cy="191" r="47" fill="#f1cf97"/><path d="M40 245Q115 185 180 245T310 242V310H40Z" fill="#769394"/><path d="M35 266Q125 219 187 257T320 255V310H35Z" fill="#3d6873"/><path d="M40 286Q148 244 215 279T312 275V312H40Z" fill="#204d5b"/><path d="M135 298V250Q135 227 175 211Q215 227 215 250V298Z" fill="#143d48"/><path d="M165 298V271Q175 254 185 271V298Z" fill="#efc991"/><path d="M111 298V219l5-12 5 12v79m108 0v-79l5-12 5 12v79" fill="#173f48"/></g><path d="m310 84 5 9 9 5-9 5-5 9-5-9-9-5 9-5Z" fill="none" stroke="#dbbd87"/><path d="m39 241 4 7 7 4-7 4-4 7-4-7-7-4 7-4Z" fill="none" stroke="#dbbd87"/><circle cx="149" cy="114" r="1.4" fill="#f2dfb9"/><circle cx="218" cy="146" r="1.3" fill="#f2dfb9"/><circle cx="179" cy="91" r="1.2" fill="#f2dfb9"/></svg>`;
}
function header() {
  return `<header class="site-header"><button type="button" data-screen="home" aria-label="JIC home"><img class="site-logo" src="logo.svg" alt="Jamatia Islamic Centre"></button><nav class="site-nav" aria-label="Website navigation">${[
    ['home', 'Home'],
    ['prayer', 'Prayer times'],
    ['worship', 'Read & learn'],
    ['hub', 'Community'],
    ['about', 'About'],
  ]
    .map(
      ([id, label]) =>
        `<button type="button" data-screen="${id}" class="${screen.id === id ? 'active' : ''}">${label}</button>`,
    )
    .join(
      '',
    )}</nav><div class="site-tools"><button type="button" class="icon-button" data-screen="search" aria-label="Search">${icon('search')}</button><button type="button" class="icon-button" data-action="theme" aria-label="Change appearance">◐</button><button type="button" class="icon-button mobile-menu" data-action="mobile-menu" aria-label="Open menu">${icon('menu')}</button></div></header><div class="sample-strip">Design preview · example content · no live requests or payments</div>`;
}
const footer = () =>
  `<footer class="footer"><span>Jamatia Islamic Centre · Birmingham</span><nav aria-label="Footer">${[
    ['contact', 'Visit & contact'],
    ['volunteer', 'Get involved'],
    ['privacy', 'Privacy'],
  ]
    .map(([id, label]) => `<button type="button" data-screen="${id}">${label}</button>`)
    .join('')}</nav></footer>`;
const publicPage = (html, wide = false) =>
  `${header()}<main class="page ${wide ? 'page-wide' : ''}" data-screen-id="${screen.id}">${html}</main>${footer()}`;
function prayerStrip() {
  return `<div class="prayer-strip"><div class="prayer-label">Today’s prayers<small>Example timetable</small></div>${[
    ['Fajr', '7:15'],
    ['Dhuhr', '1:00'],
    ['Asr', '2:30'],
    ['Maghrib', '4:00'],
    ['Isha', '7:00'],
  ]
    .map(
      ([name, time], i) =>
        `<div class="prayer-cell ${i === 0 ? 'current' : ''}"><small>${name}</small><strong>${time} <span style="font-size:8px">${i === 0 ? 'AM' : 'PM'}</span></strong></div>`,
    )
    .join(
      '',
    )}</div><div class="prayer-caption"><span>Jummah · 1st 12:35 PM · 2nd 1:30 PM</span><div class="mini-radio"><button type="button" class="play" data-action="play" aria-label="Preview radio control">${icon('play')}</button><span>JIC radio</span><span class="radio-line" aria-hidden="true">${'<i></i>'.repeat(10)}</span></div></div>`;
}
function calendar(prefix = 'Choose a day', mini = false) {
  return `<div class="calendar-header"><strong>Example month</strong><span class="subtle-label">Select available days</span></div><div class="calendar ${mini ? 'mini' : ''}" role="group" aria-label="${prefix}">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d) => `<span class="weekday" aria-hidden="true">${d}</span>`).join('')}${Array.from(
    { length: 30 },
    (_, i) => {
      const reserved = [2, 11, 18, 25].includes(i + 1);
      return `<button type="button" data-day="${i + 1}" class="${reserved ? 'reserved' : ''}" aria-label="Day ${i + 1}, ${reserved ? 'unavailable' : 'available'}" aria-pressed="false" ${reserved ? 'disabled' : ''}>${i + 1}</button>`;
    },
  ).join(
    '',
  )}</div><div class="legend"><span>Available</span><span>Unavailable</span><span>Your selection</span></div>`;
}
function bookingFlow(kind = 'hall') {
  const meal = kind === 'meal';
  const title = meal
    ? 'Choose your days'
    : kind === 'nikah'
      ? 'Your Nikah at JIC'
      : 'A space to come together.';
  return `${intro(title, meal ? 'Sponsor Iftar or Suhoor in a few simple steps.' : kind === 'nikah' ? 'Explore the facilities, choose a date and tell us what you need.' : 'Check availability and send your hall enquiry.', meal ? 'Ramadan at JIC' : kind === 'nikah' ? 'Nikah' : 'Hall booking')}${meal ? `<div class="section-tabs" role="group" aria-label="Meal"><button type="button" data-choice="meal" aria-pressed="true">Iftar</button><button type="button" data-choice="meal" aria-pressed="false">Suhoor</button>${textButton('Daily giving', 'giving')}</div>` : ''}<div id="booking-flow"><ol class="steps" aria-label="Request steps"><li class="active" data-step-label="1"><span>1</span>Dates</li><li data-step-label="2"><span>2</span>Your details</li><li data-step-label="3"><span>3</span>Review</li></ol><div class="step-panel" data-step="1"><div class="columns wide-left"><div class="card">${calendar()}</div><aside class="card soft"><p class="eyebrow">YOUR ${meal ? 'SPONSORSHIP' : 'ENQUIRY'}</p><h2 class="selected-summary" style="font-size:27px">Choose a day</h2><p class="hint">${meal ? 'Available dates stay separate for Iftar and Suhoor.' : 'The team will confirm availability and arrangements after your enquiry.'}</p>${meal ? `<label class="check-row"><input type="checkbox">Show my name on the sponsor board</label>` : `${select('Occasion', ['Choose an occasion', 'Family gathering', 'Community programme', 'Nikah'])}<div class="mt">${select('Approximate guests', ['Choose a group size', 'Up to 30', '30–60', '60–100', 'Ask the team'])}</div>`}<button type="button" class="button mt" data-action="booking-next" disabled>Continue${icon('arrow')}</button><p class="hint">This is an example calendar.</p></aside></div></div><div class="step-panel" data-step="2" hidden><div class="columns wide-left"><div class="card form-grid"><h2>Your details</h2>${field('Your name', 'Example name')}${field('Phone or email', 'Your preferred contact')}${textarea('Anything we should know? (optional)')}<div class="actions"><button type="button" class="button light" data-action="booking-back">Change dates</button>${localButton('Review request', 'booking-review')}</div></div><aside class="card soft"><h3 class="selected-summary">Your selection</h3><p>Your details stay together when you go back to change the dates.</p></aside></div></div><div class="step-panel" data-step="3" hidden><div class="card readable"><p class="eyebrow">BEFORE YOU SEND</p><h2>Check your request.</h2><div class="summary-row"><span>Dates</span><strong class="selected-summary">Your selection</strong></div><div class="summary-row"><span>Type</span><strong>${meal ? 'Meal sponsorship' : kind === 'nikah' ? 'Nikah enquiry' : 'Hall enquiry'}</strong></div><div class="summary-row"><span>Public name</span><strong>Anonymous</strong></div><p class="hint">In the live form, this is where you review your details before sending.</p><div class="actions">${localButton('Finish preview', 'finish-request')}<button type="button" class="button light" data-action="booking-back">Edit details</button></div></div></div></div>`;
}
function homepage() {
  return publicPage(
    `<section class="hero"><div><p class="eyebrow">WELCOME TO JAMATIA ISLAMIC CENTRE</p><h1>A place for prayer.<br><em>A home for us all.</em></h1><p>Faith, learning and community in the heart of Birmingham.</p><div class="actions">${button('Explore JIC', 'hub', 'gold')}${button('Your member account', 'member-home', 'ghost')}</div></div>${dawnArt()}</section><section class="section-padded">${prayerStrip()}</section><section class="section-padded">${sectionHeading('At the heart of your day.', textButton('All services', 'hub'))}<div class="cards four">${card('Read & learn', 'A moment with the Qur’an, Arabic and daily reminders.', 'worship', 'book')}${card('Rijal ul Fajir', 'Holiday mornings together, with breakfast for children.', 'rijal', 'sun')}${card('Book a space', 'Hall, Nikah and community arrangements.', 'hall', 'calendar')}${card('Help build JIC', 'Support a prayer space or give where it is needed.', 'space', 'heart')}</div></section><section class="section-padded">${sectionHeading('What’s happening.', textButton('All events', 'events'))}<div class="columns"><div class="card">${eventRows()}</div><div class="dawn-banner"><div><p class="eyebrow">OUR MASJID, TOGETHER</p><h2>Fund a<br>Prayer Space.</h2>${textButton('See the appeal', 'space')}</div>${dawnArt()}</div></div></section>`,
    true,
  );
}
const eventRows = () =>
  `<div class="row"><span class="event-date"><strong>—</strong><small>DATES TBC</small></span><div class="grow"><strong>Rijal ul Fajir</strong><p>Children, parents and a brighter start.</p></div><button type="button" data-screen="rijal" aria-label="Open Rijal ul Fajir">${icon('chevron')}</button></div><div class="row"><span class="event-date"><strong>—</strong><small>PROGRAMME</small></span><div class="grow"><strong>Learning at JIC</strong><p>Find a class or programme that suits you.</p></div><button type="button" data-screen="learning" aria-label="Open learning">${icon('chevron')}</button></div>`;
function prayerPage() {
  return publicPage(
    `${intro('A little clarity for every day.', 'Prayer times, Jummah and your monthly timetable.', 'Salah at JIC', button('Download timetable', 'prayer', 'light'))}<div class="section-tabs"><button type="button" data-choice="prayer-view" aria-pressed="true">Today</button><button type="button" data-choice="prayer-view" aria-pressed="false">Month</button><button type="button" data-choice="prayer-view" aria-pressed="false">Jummah</button></div>${prayerStrip()}<section class="section columns wide-left"><div class="card"><div class="toolbar"><h3>Prayer timetable</h3><span class="chip grey">Example times</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>Prayer</th><th>Begins</th><th>Jama’ah</th></tr></thead><tbody>${[
      ['Fajr', '6:25 AM', '7:15 AM'],
      ['Dhuhr', '12:10 PM', '1:00 PM'],
      ['Asr', '2:00 PM', '2:30 PM'],
      ['Maghrib', '4:00 PM', '4:00 PM'],
      ['Isha', '5:45 PM', '7:00 PM'],
    ]
      .map(
        (v) =>
          `<tr>${v.map((x, i) => `<td>${i === 0 ? `<strong>${x}</strong>` : x}</td>`).join('')}</tr>`,
      )
      .join(
        '',
      )}</tbody></table></div></div><aside class="form-grid"><div class="card gold"><p class="eyebrow">KEEP IT CLOSE</p><h2 style="font-size:28px">Your timetable,<br>where you need it.</h2><div class="mt">${localButton('Monthly timetable', 'demo-download', 'light')}</div>${localButton('Phone wallpaper', 'demo-download', 'light')}</div><div class="card soft"><h3>Prayer reminders</h3><p>Choose the reminders that work for you.</p>${textButton('Set reminders', 'reminders')}</div></aside></section>`,
  );
}
function reminders() {
  return publicPage(
    `${intro('A gentle reminder.', 'Choose what you would like to be reminded about.', 'Prayer reminders')}<div class="columns"><div class="card form-grid">${['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'].map((v, i) => `<label class="check-row"><input type="checkbox" ${i === 0 ? 'checked' : ''}>${v}</label>`).join('')}${select('Remind me', ['At the prayer time', '10 minutes before', '15 minutes before'])}${localButton('Save preview choices', 'save')}</div><aside class="card soft">${iconTile('bell')}<h2 style="font-size:29px">Make room for prayer.</h2><p>Simple choices, with the next prayer time always close by.</p><p class="hint">This preview does not ask for notification permission.</p>${textButton('See the timetable', 'prayer')}</aside></div>`,
  );
}
function worship() {
  return publicPage(
    `${intro('A little time to read.', 'Find something to read, learn or return to.', 'Read & learn')}<div class="columns wide-left"><div class="card teal"><p class="eyebrow" style="color:#d9ba86">READ QUR’AN</p><h2 style="font-size:38px">Open the Qur’an.<br>Find a quiet moment.</h2><p>Choose a surah or continue your own reading plan.</p><div class="actions mt">${button('Open the reader', 'quran', 'gold')}${button('My reading plan', 'member-quran', 'ghost')}</div></div><div class="card soft">${iconTile('book')}<h2>Learn Arabic</h2><p>Explore letters, words and meaning with small, visual steps.</p>${textButton('Start learning', 'arabic')}</div></div><section class="section"><div class="cards">${card('Adhkar & du‘as', 'Everyday reminders, arranged by occasion.', 'guides', 'heart')}${card('Prayer guides', 'Clear steps that are easy to follow.', 'guides', 'sun')}${card('Talks & recordings', 'Listen to something helpful today.', 'talks', 'play')}</div></section>`,
  );
}
function quran(member = false) {
  return (member ? memberPage : publicPage)(
    `${intro(member ? 'Your reading plan.' : 'Read Qur’an.', 'A calm reading space, with your place and controls together.', 'Read & learn')}<div class="reading-tools">${select('Surah', ['Al-Fatihah', 'Al-Baqarah', 'Al-Ikhlas'])}<div class="actions"><button type="button" class="icon-button" data-action="text-size" aria-label="Increase Arabic text size">A+</button><button type="button" class="icon-button" data-action="play" aria-label="Preview recitation control">${icon('play')}</button><button type="button" class="icon-button" data-action="save" aria-label="Bookmark this page">${icon('book')}</button></div></div><div class="reading-card"><p class="eyebrow" style="justify-content:center">AL-FATIHAH</p><p class="arabic">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p><p class="arabic arabic-line">الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ</p><p class="arabic arabic-line">الرَّحْمَٰنِ الرَّحِيمِ</p><p class="arabic arabic-line">مَالِكِ يَوْمِ الدِّينِ</p><p class="hint">Reader layout preview · the live reader supplies the complete verified text.</p></div>${member ? `<div class="card soft mt"><h3>Keep your place</h3><p>Record a reading step in your private account.</p>${localButton('Save today’s step', 'save')}</div>` : `<div class="callout mt">${icon('book')}<div>Keep a private reading plan in your account.<br>${textButton('Open my account', 'member-home')}</div></div>`}`,
  );
}
function arabic() {
  return publicPage(
    `${intro('Try it. See it. Learn it.', 'Small steps through Arabic letters, words and meaning.', 'Learn Arabic')}<div class="section-tabs"><button type="button" data-choice="arabic-mode" aria-pressed="true">Letters</button><button type="button" data-choice="arabic-mode" aria-pressed="false">Vowels</button><button type="button" data-choice="arabic-mode" aria-pressed="false">Build a word</button></div><div class="card center-text"><p class="eyebrow" style="justify-content:center">TOUCH A LETTER</p><div class="lesson-letters">${['ب', 'ت', 'ث', 'ج'].map((x, i) => `<button type="button" class="letter ${i === 0 ? 'selected' : ''}" data-letter="${x}" aria-pressed="${i === 0}">${x}</button>`).join('')}</div><div class="lesson-translation" id="letter-feedback">ب · Bā’<br><small>One dot below the letter.</small></div><div class="actions mt" style="justify-content:center">${localButton('Hear the letter', 'demo-audio', 'light')}${localButton('Try another step', 'next-letter')}</div></div><div class="cards section">${card('A little at a time', 'Keep the controls visible and the activity focused.', '', 'star')}${card('Meaning beside the word', 'Colour connects a change in the word with its meaning.', '', 'book')}${card('Your own pace', 'Repeat a step whenever you need it.', '', 'heart')}</div>`,
  );
}
function guides() {
  return publicPage(
    `${intro('One step at a time.', 'Choose a guide and open the part you need.', 'Worship guides')}<div class="section-tabs"><button type="button" data-choice="guide" aria-pressed="true">Prayer guide</button><button type="button" data-choice="guide" aria-pressed="false">Janazah guide</button><button type="button" data-choice="guide" aria-pressed="false">Adhkar & du‘as</button></div><div class="columns wide-left"><div class="card"><div class="accordion">${['Before you begin', 'The steps of the prayer', 'Words to learn', 'Questions & further help'].map((label, i) => `<details ${i === 0 ? 'open' : ''}><summary>${label}</summary><p>This is where the approved guide appears, with clear Arabic, transliteration where provided and a short explanation. The published teaching and source links remain together.</p></details>`).join('')}</div></div><aside class="card soft"><h2 style="font-size:29px">Keep learning.</h2><p>Ask the JIC team if you need help finding the right class or guidance.</p>${textButton('Learning at JIC', 'learning')}${textButton('Contact the centre', 'contact')}</aside></div>`,
  );
}
function talks() {
  return publicPage(
    `${intro('Something to listen to.', 'Talks and recordings, with clear titles and a simple player.', 'Listen at JIC')}<div class="toolbar">${field('Find a talk', 'Search by title or topic')}${select('Topic', ['All topics', 'Qur’an', 'Community', 'Prayer'])}</div><div class="radio-card"><button type="button" class="play" data-action="play" aria-label="Preview playback">${icon('play')}</button><div class="grow"><h3>JIC radio</h3><p>Live audio belongs here when a broadcast is available.</p></div>${chip('Player preview', 'grey')}</div><div class="section card">${['Finding time for the Qur’an', 'Our place in the community', 'Learning together'].map((title) => `<div class="row">${iconTile('play')}<div class="grow"><strong>${title}</strong><p>Example recording · title and speaker from the live archive</p></div><button type="button" data-action="play" aria-label="Play ${title}">${icon('play')}</button></div>`).join('')}</div>`,
  );
}
function hub() {
  return publicPage(
    `${intro('Find your place at JIC.', 'Worship, learning, support and the things we do together.', 'Community hub')}<label class="form-field mb">What can we help with?<input type="search" id="service-filter" placeholder="Try hall booking, classes or support"></label><div class="cards" id="service-cards">${[
      ['Prayer & worship', 'Times, reading and guidance.', 'worship', 'sun'],
      ['Learning & youth', 'Classes, madrasah and activities.', 'learning', 'book'],
      ['Family & support', 'Practical help and someone to speak to.', 'support', 'people'],
      ['Bookings & ceremonies', 'Hall, Nikah and funeral arrangements.', 'hall', 'calendar'],
      ['Rijal ul Fajir', 'Holiday Fajr with parents and children.', 'rijal', 'sun'],
      ['Give & get involved', 'Help with time, skills or a donation.', 'giving', 'heart'],
    ]
      .map(([title, desc, target, kind]) => card(title, desc, target, kind))
      .join('')}</div><p class="inline-status" id="service-status" role="status"></p>`,
  );
}
function funeral() {
  return publicPage(
    `${intro('We are here to help.', 'Contact the team for funeral arrangements and help with the next steps.', 'Funeral support')}<div class="columns wide-left"><div class="card teal"><p class="eyebrow" style="color:#d9bd90">SPEAK TO THE CENTRE</p><h2 style="font-size:35px">Support when you need it.</h2><p>The live page places the funeral contact details here, with the right number clearly labelled.</p><div class="actions mt">${button('Contact the team', 'contact', 'gold')}${button('Janazah guide', 'guides', 'ghost')}</div></div><div class="card soft"><h3>What do you need help with?</h3>${['Someone has passed away', 'Funeral arrangements', 'Facilities & transport'].map((x) => `<div class="row"><div class="grow"><strong>${x}</strong></div><button type="button" data-action="help-choice" aria-label="Choose ${x}">${icon('chevron')}</button></div>`).join('')}</div></div><section class="section">${sectionHeading('Facilities & arrangements')}<div class="cards">${card('Washing & preparation', 'Clear information about the facilities and arrangements.', 'contact', 'heart')}${card('Transport', 'Discuss collection and transport with the team.', 'contact', 'people')}${card('Prayer & guidance', 'The timetable and Janazah guide stay close by.', 'guides', 'book')}</div></section>`,
  );
}
function guidance() {
  const title =
    screen.id === 'careers'
      ? 'A practical next step.'
      : screen.id === 'marriage'
        ? 'Someone to speak to.'
        : 'Support starts with a conversation.';
  const choices =
    screen.id === 'careers'
      ? ['Finding work', 'Training & skills', 'CV or application help']
      : screen.id === 'marriage'
        ? ['Marriage guidance', 'Family support', 'Nikah arrangements']
        : ['Personal wellbeing', 'Practical support', 'Speak to someone'];
  return publicPage(
    `${intro(title, screen.description, screen.title)}<div class="columns wide-left"><div class="card"><h2 style="font-size:29px">What would help today?</h2><p>Choose the closest option. You can add more detail afterwards.</p><div class="mt">${choices.map((x, i) => `<div class="row">${iconTile(i === 0 ? 'heart' : i === 1 ? 'people' : 'book')}<div class="grow"><strong>${x}</strong></div><button type="button" data-action="help-choice" aria-label="Choose ${x}">${icon('chevron')}</button></div>`).join('')}</div><p id="guidance-choice" class="inline-status" role="status"></p></div><aside class="card soft">${iconTile('shield')}<h3>A private enquiry.</h3><p>A short, relevant question leads to the right contact or form. Your enquiry is not displayed publicly.</p>${textButton('Contact JIC', 'contact')}</aside></div>`,
  );
}
function rijal() {
  return publicPage(
    `<section class="hero"><div><p class="eyebrow">JIC · RIJAL UL FAJIR</p><h1>Fajr together<br><em>this holiday.</em></h1><p>Children come to Fajr with their parents, then stay for a simple breakfast for the children.</p><div class="actions">${localButton('See holiday mornings', 'scroll-dates', 'gold')}${button('My Rijal ul Fajir', 'journey', 'ghost')}</div><p class="fine">Parents stay throughout. No madrasah place is needed.</p></div>${dawnArt()}</section><div class="section-padded">${prayerStrip()}</div><section class="section-padded columns"><div><p class="eyebrow">A BRIGHTER START</p><h2>Come with your child.</h2>${row('Come together', 'A parent or guardian stays with their child.', '', 'people')}${row('Pray Fajr', 'Join the jama’ah at the published prayer time.', '', 'sun')}${row('Children’s breakfast', 'A simple breakfast on announced club mornings.', '', 'heart')}</div><aside class="card soft" id="holiday-dates"><p class="eyebrow">HOLIDAY MORNINGS</p><h2>Dates to be confirmed.</h2><p>Confirmed mornings appear here when the team announces them.</p><div class="section"><h3>A little help with breakfast</h3><p>A few small, voluntary donations help cover breakfast for the children.</p>${textButton('Speak to the JIC team', 'contact')}</div></aside></section><section class="section-padded"><div class="dawn-banner"><div><p class="eyebrow">YOUR OWN LITTLE STEPS</p><h2>Keep your progress.</h2><p>Children and adults can use Rijal ul Fajir in their member account, whether or not they attend madrasah.</p>${button('See a child’s account', 'child-home', 'gold')}</div>${dawnArt()}</div></section>`,
    true,
  );
}
function learning() {
  return publicPage(
    `${intro('A place to keep learning.', 'Find a class, programme or starting point that suits you.', 'Learning at JIC')}<div class="toolbar">${select('Who is it for?', ['Everyone', 'Children', 'Young people', 'Adults'])}${select('Subject', ['All subjects', 'Qur’an', 'Arabic', 'Islamic learning'])}${select('Availability', ['All programmes', 'Taking enquiries', 'Current classes'])}</div><div class="cards">${card('Qur’an learning', 'Find the right class and ask about available places.', 'madrasah', 'book')}${card('Adult learning', 'Classes and programmes for continued learning.', 'forms', 'people')}${card('Arabic at your pace', 'Explore the online Arabic learning space.', 'arabic', 'star')}</div><section class="section columns"><div class="card soft"><h2>Learning starts small.</h2><p>Read, try a little Arabic or begin a personal plan in your member account.</p>${textButton('Read & learn', 'worship')}</div><div class="card">${eventRows()}</div></section>`,
  );
}
function madrasah() {
  return publicPage(
    `${intro('Growing in knowledge, together.', 'Classes, admissions and information for families.', 'Madrasah at JIC')}<div class="columns wide-left"><div class="card teal"><p class="eyebrow" style="color:#d9bb89">FOR CHILDREN & FAMILIES</p><h2 style="font-size:36px">A place to learn.<br>A community to grow in.</h2><p>Explore the classes and contact the team about the right starting point for your child.</p><div class="actions mt">${button('Ask about enrolment', 'forms', 'gold')}${button('Parent account', 'family', 'ghost')}</div></div><div class="card">${row('Classes', 'Find the appropriate class information.', 'learning', 'book')}${row('Parent information', 'Useful policies, dates and contacts.', 'privacy', 'people')}${row('Contact the madrasah', 'Speak to the teaching team.', 'contact', 'mail')}</div></div><div class="callout mt">${icon('sun')}<div>A member account is separate from a madrasah place. Children can use Rijal ul Fajir and personal progress without enrolment.${textButton('See child membership', 'child-home')}</div></div>`,
  );
}
function youth() {
  return publicPage(
    `${intro('Come along. Take part.', 'Activities, learning and ways to help, for young people at JIC.', 'Youth at JIC')}<div class="cards">${[
      ['Activities together', 'Programme details and dates from the team.', 'events', 'people'],
      ['Learn something new', 'Classes, practical skills and online learning.', 'learning', 'book'],
      ['Give a little time', 'Help with an activity or community programme.', 'volunteer', 'heart'],
    ]
      .map((v) => card(...v))
      .join(
        '',
      )}</div><section class="section columns"><div class="dawn-banner"><div><p class="eyebrow">SCHOOL HOLIDAYS</p><h2>Rijal ul Fajir.</h2><p>Fajr with your family and breakfast for the children.</p>${textButton('See the mornings', 'rijal')}</div>${dawnArt()}</div><div class="card"><h2 style="font-size:28px">Trips & I‘tikaf</h2><p>Published dates, eligibility and arrangements appear together with the relevant enquiry form.</p>${textButton('Programme enquiry', 'forms')}</div></section>`,
  );
}
function events() {
  return publicPage(
    `${intro('Together at JIC.', 'Programmes and dates, without searching through separate pages.', 'What’s on')}<div class="toolbar">${select('Show', ['All events', 'Families', 'Classes', 'Youth'])}${select('When', ['Upcoming', 'This month', 'School holidays'])}</div><div class="columns wide-left"><div class="card">${eventRows()}${row('Community programmes', 'Published events will include a date, venue and details.', 'forms', 'calendar')}</div><div class="card soft"><p class="eyebrow">AN EASY WAY IN</p><h2 style="font-size:29px">Find your next step.</h2><p>Event details, a relevant form and account registration status stay connected.</p>${textButton('View the member experience', 'records')}</div></div>`,
  );
}
function space() {
  return publicPage(
    `${intro('Help make room for prayer.', 'A contribution to a complete prayer space, from the floor to the ceiling.', 'Fund a Prayer Space')}<div class="columns wide-left"><div class="photo-card"><img class="hall-photo" src="../images/prayer-spaces/hall-current.webp" alt="The existing JIC prayer hall"><span class="photo-label">THE EXISTING PRAYER HALL</span><p class="photo-caption">Real JIC hall photograph. The approved hall layout remains the basis for space selection.</p><div class="funding-ingredients"><span>Carpet & floor</span><span>Lighting</span><span>Walls & finish</span><span>Shared facilities</span></div></div><aside class="card"><p class="eyebrow">YOUR CONTRIBUTION</p><h2 style="font-size:31px">A space for generations.</h2><p>Choose how you would like to support the work.</p><div class="section-tabs"><button type="button" data-choice="space-kind" aria-pressed="true">A prayer space</button><button type="button" data-choice="space-kind" aria-pressed="false">Any amount</button></div><div class="callout gold">${icon('heart')}<span>Live prices and available spaces appear in the real appeal.</span></div><label class="check-row mt"><input type="checkbox" checked>Keep my contribution anonymous</label>${localButton('Review my contribution', 'contribution', '')}<p class="hint">This preview cannot reserve a space or take payment.</p></aside></div><section class="section"><div class="dawn-banner"><div><p class="eyebrow">OUR MASJID, TOGETHER</p><h2>Small contributions.<br>A lasting place.</h2><p>See the project, the building areas and the latest published updates.</p>${button('Explore the project', 'projects', 'gold')}</div>${dawnArt()}</div></section>`,
  );
}
function projects() {
  return publicPage(
    `${intro('Building for our community.', 'See the work, the spaces and how you can help.', 'Our masjid project')}<div class="columns wide-left"><div class="photo-card"><img class="hall-photo" src="../images/prayer-spaces/hall-current.webp" alt="The current JIC prayer hall"><p class="photo-caption">Current hall · a real photograph of JIC.</p></div><div class="card soft"><h2>From plans to progress.</h2><div class="timeline"><article><h3>The spaces we share</h3><p>Main prayer hall, facilities and learning areas.</p></article><article><h3>Published project updates</h3><p>Confirmed milestones and real photographs.</p></article><article><h3>Help with the next stage</h3><p>Choose a prayer space or another contribution.</p></article></div>${button('Fund a Prayer Space', 'space')}</div></div><section class="section"><div class="cards">${card('Prayer hall', 'The heart of worship at the centre.', 'space', 'sun')}${card('Wudu & facilities', 'Supporting the everyday needs of the masjid.', 'giving', 'heart')}${card('Learning & community', 'Spaces for classes and coming together.', 'giving', 'book')}</div></section>`,
  );
}
function giving() {
  return publicPage(
    `${intro('Give a little. Help a lot.', 'Choose where you would like your contribution to go.', 'Support JIC')}<div class="columns wide-left"><div class="card form-grid">${select('Purpose', ['General masjid support', 'Fund a Prayer Space', 'Children’s breakfast — when enabled'])}<div><label class="form-field">Choose an amount</label><div class="amounts">${['£10', '£25', '£50', 'Other'].map((x, i) => `<button type="button" data-choice="amount" aria-pressed="${i === 1}">${x}</button>`).join('')}</div></div>${select('How often?', ['Once', 'Monthly'])}<label class="check-row"><input type="checkbox" checked>Keep my name private</label>${localButton('Review donation', 'contribution')}<p class="hint">Example amounts only. This design preview cannot take a payment.</p></div><aside class="card teal"><p class="eyebrow" style="color:#d9bb89">SUPPORT THE PLACE WE SHARE</p><h2 style="font-size:35px">For worship.<br>For learning.<br>For everyone.</h2><p>Clear purposes, clear amounts and a review before you continue.</p>${dawnArt()}</aside></div>`,
  );
}
function campaigns() {
  return publicPage(
    `${intro('Good things, together.', 'Support a community appeal or create a fundraiser for review.', 'Community fundraising', button('Start a fundraiser', 'member-fundraise'))}<div class="cards">${[
      ['A place for prayer', 'Help support the masjid’s shared spaces.', 'space'],
      [
        'Breakfast for the children',
        'Small contributions for announced holiday mornings.',
        'rijal',
      ],
      ['Support JIC', 'Give where support is needed.', 'giving'],
    ]
      .map(
        ([t, d, id], i) =>
          `<article class="card poster-card"><div class="poster-art ${i === 1 ? 'gold' : i === 2 ? 'light' : ''}"><small>EXAMPLE APPEAL</small><span class="poster-title">${t}</span></div><div class="poster-copy"><h3>${t}</h3><p>${d}</p>${textButton('View appeal', id)}</div></article>`,
      )
      .join('')}</div>`,
  );
}
function volunteer() {
  return publicPage(
    `${intro('There’s a place for your help.', 'Give a little time, share a skill or support a community activity.', 'Get involved')}<div class="cards">${[
      ['Events & welcome', 'Help people feel at home.', 'people'],
      ['Practical help', 'Use a skill or support the team.', 'home'],
      ['Learning & youth', 'Ask about suitable opportunities.', 'book'],
    ]
      .map(([t, d, i]) => card(t, d, 'forms', i))
      .join(
        '',
      )}</div><section class="section columns"><div class="card form-grid"><h2 style="font-size:29px">Tell us how you can help.</h2>${select('I’m interested in', ['Choose an area', 'Events & welcome', 'Practical help', 'Learning & youth'])}${field('Availability', 'For example, occasional weekends')}${localButton('Continue preview', 'finish-request')}</div><aside class="card soft"><h3>A conversation first.</h3><p>The team will explain the role and any checks or training needed before you start.</p>${textButton('Your member account', 'member-home')}</aside></section>`,
  );
}
function about() {
  return publicPage(
    `${intro('A community, built together.', 'Our story, our people and the place we share.', 'About JIC')}<div class="columns wide-left"><div class="card teal"><p class="eyebrow" style="color:#d9bb89">JAMATIA ISLAMIC CENTRE</p><h2 style="font-size:37px">Rooted in faith.<br>Open to community.</h2><p>Worship, learning and community life in Birmingham. The approved story and history remain the centre of this page.</p>${dawnArt()}</div><div><div class="card">${row('Our story', 'The history of JIC and its community.', 'about', 'book')}${row('Our people', 'Public team and committee profiles.', 'about', 'people')}${row('Our finances', 'Published accounts and financial history.', 'privacy', 'wallet')}${row('Visit & contact', 'Where to find us and how to get in touch.', 'contact', 'pin')}</div><div class="callout mt">${icon('heart')}<span>One clear About page, with short sections you can open directly.</span></div></div></div>`,
  );
}
function contact() {
  return publicPage(
    `${intro('Come and see us.', 'Find the centre or get in touch with the right team.', 'Visit & contact')}<div class="columns"><div class="card"><h2 style="font-size:29px">Jamatia Islamic Centre</h2><p>179–183 Woodlands Road<br>Sparkhill, Birmingham B11 4ER</p><div class="map-card mt"><span class="map-marker">${icon('pin')}</span><small>Map placement preview</small></div><div class="actions mt">${localButton('Directions preview', 'demo-map', 'light')}${localButton('Contact details', 'demo-contact', 'light')}</div></div><div class="card form-grid">${select('Who would you like to contact?', ['General enquiry', 'Madrasah', 'Hall bookings', 'Rijal ul Fajir'])}${field('Your name', 'Your name')}${field('Phone or email', 'How should we contact you?')}${textarea('Your message')}${localButton('Review message', 'finish-request')}<p class="hint">No message is sent from this preview.</p></div></div>`,
  );
}
function search() {
  return publicPage(
    `${intro('What are you looking for?', 'Find a page, service or next step.', 'Search JIC')}<label class="form-field mb">Search<input id="public-search" type="search" placeholder="Try prayer times, breakfast or bookings"></label><div class="card" id="search-results">${[
      ['Prayer times', 'Today’s prayers, monthly timetable and reminders.', 'prayer'],
      ['Rijal ul Fajir', 'Holiday mornings and children’s breakfast.', 'rijal'],
      ['Hall booking', 'Availability and booking enquiries.', 'hall'],
      ['Your member account', 'Personal progress, requests and connected records.', 'member-home'],
    ]
      .map(([t, d, id]) => row(t, d, id, 'search'))
      .join(
        '',
      )}</div><div class="empty-state mt" id="search-empty" hidden>${icon('search')}<h3>No matching pages.</h3><p>Try a shorter phrase or browse the community hub.</p>${textButton('Browse the hub', 'hub')}</div>`,
  );
}
function forms() {
  return publicPage(
    `${intro('Tell us a little more.', 'A short enquiry that only asks for what is relevant.', 'Programme enquiry')}<ol class="steps"><li class="active"><span>1</span>Your enquiry</li><li><span>2</span>Details</li><li><span>3</span>Review</li></ol><div class="columns wide-left"><div class="card form-grid"><h2 style="font-size:29px">What would you like to ask?</h2>${select('Topic', ['Choose a topic', 'A class or programme', 'An event', 'A general enquiry'])}${textarea('A little about your enquiry')}${localButton('Continue preview', 'finish-request')}</div><aside class="card soft"><h3>Simple, relevant questions.</h3><p>Related programme information stays beside the form. You can check every answer before sending.</p>${textButton('Your requests & replies', 'records')}</aside></div>`,
  );
}
function privacy() {
  return publicPage(
    `${intro('Clear information. Easy to find.', 'Privacy, published information and certificate guidance.', 'Information')}<div class="columns wide-left"><div class="card readable"><div class="accordion">${['Your information', 'How accounts work', 'Published documents', 'Certificate requests & verification', 'Contact the centre'].map((t, i) => `<details ${i === 0 ? 'open' : ''}><summary>${t}</summary><p>The approved policy or guidance appears here in readable sections, with a last-updated date and the relevant contact. Private account records are kept out of public pages.</p></details>`).join('')}</div></div><aside class="card soft"><h3>Looking for your records?</h3><p>Invoices, requests and issued certificates belong in your account.</p>${textButton('Open my records', 'records')}</aside></div>`,
  );
}
function memberPage(content) {
  return `${header()}<main class="page" data-screen-id="${screen.id}"><div class="member-header"><div><p class="eyebrow">MY JIC</p><h1>${screen.type === 'childHome' ? 'Assalamu alaikum, Amina.' : 'Your place at JIC.'}</h1><p>${screen.type === 'childHome' ? 'Your own little steps, one day at a time.' : 'Your plans, family and activities in one place.'}</p></div><div class="profile-pill">${avatar(screen.type === 'childHome' ? 'Amina' : 'Hana')}<span>${screen.type === 'childHome' ? 'Amina · child member' : 'Hana · member'}</span></div></div><nav class="member-nav" aria-label="Member sections">${[
    ['member-home', 'Today'],
    ['journey', 'Rijal ul Fajir'],
    ['member-quran', 'Qur’an'],
    ['family', 'Family'],
    ['records', 'My records'],
    ['settings', 'Account'],
  ]
    .map(
      ([id, title]) =>
        `<button type="button" data-screen="${id}" class="${screen.id === id ? 'active' : ''}">${title}</button>`,
    )
    .join('')}</nav>${content}</main>${footer()}`;
}
const orbit = (large = false) =>
  `<div class="progress-orbit ${large ? 'large' : ''}" aria-label="Example progress, 3 of 7 steps"><div><strong><span class="step-total">3</span> <span style="font-size:16px">/ 7</span></strong><small>little steps</small></div></div>`;
const week = () =>
  `<div class="week-dots" aria-label="Example week">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => `<div class="day-dot ${i < 3 ? 'done' : i === 3 ? 'today' : ''}"><span>${i < 3 ? '✓' : d}</span><small>${i === 3 ? 'Today' : i < 3 ? 'Saved' : '—'}</small></div>`).join('')}</div>`;
function memberHome(child = false) {
  return memberPage(
    `${child ? `<div class="callout mb">${icon('star')}<span>Your own member account. You do not need to attend madrasah to use your personal plans.</span></div>` : ''}<div class="columns wide-left"><div class="card teal child-action-card"><div><p class="eyebrow" style="color:#d6bb89">RIJAL UL FAJIR</p><h2>${child ? 'One little step.<br>A brighter morning.' : 'Make a little time<br>for your morning.'}</h2><p>${child ? 'Your saved progress belongs to you. A missed day never takes it away.' : 'Continue your own private plan, wherever you are in your journey.'}</p><div class="mt">${button('Open my progress', 'journey', 'gold')}</div></div>${orbit()}</div><div class="card soft">${iconTile('book')}<h2 style="font-size:29px">Your Qur’an plan.</h2><p>Pick up where you left off, at a pace that works for you.</p><div class="progress-track" aria-label="Example reading progress"><span></span></div><small>Example · 3 reading steps saved</small>${textButton('Continue reading', 'member-quran')}</div></div><section class="section">${sectionHeading(child ? 'Made for your next step.' : 'Close at hand.')}<div class="cards">${card('Rijal ul Fajir mornings', 'See the announced holiday mornings and children’s breakfast.', 'rijal', 'sun')}${card(child ? 'Try a little Arabic' : 'Family connections', child ? 'Explore a letter, a word and its meaning.' : 'See the people connected to your account.', child ? 'arabic' : 'family', child ? 'star' : 'people')}${card(child ? 'My little achievements' : 'My records', child ? 'Your own progress, with no public scores or rankings.' : 'Requests, replies and records in one place.', child ? 'journey' : 'records', child ? 'heart' : 'folder')}</div></section>${child ? '' : `<section class="section card">${sectionHeading('Your next steps')}${row('Check a request', 'See the status and any reply from the team.', 'records', 'mail')}${row('Your classes', 'Only appears when learning access is enabled.', 'member-learning', 'book')}</section>`}`,
  );
}
function journey() {
  return memberPage(
    `<div class="intro"><div><p class="eyebrow">RIJAL UL FAJIR · MY PROGRESS</p><h1>Little steps, kept with you.</h1><p>A private place to reflect, learn and plan your morning. Your progress is not an attendance record.</p></div>${chip('Private to your account', 'grey')}</div><div class="columns wide-left"><div class="card"><div class="toolbar"><h3>Your daily steps</h3>${select('My goal', ['7 days', '14 days'])}</div>${week()}<button type="button" class="button" id="save-step" data-action="save-step">Save today’s step${icon('check')}</button><p class="inline-status" id="step-status" role="status"></p><p class="hint">A missed day never removes your previous steps.</p></div><aside class="card teal center-text"><p class="eyebrow" style="justify-content:center;color:#d8bd8e">YOUR LITTLE STEPS</p>${orbit(true)}<p>Every small beginning matters.</p></aside></div><div class="cards section"><div class="card soft">${iconTile('book')}<h3>Read a little reminder</h3><p>Short learning cards keep their approved source links beside the teaching.</p>${textButton('Open read & learn', 'worship')}</div><div class="card"><h3>Your collection</h3><p>Private encouragement, without comparisons.</p><div class="badge-row"><span class="badge-medal">${icon('sun')}</span><span class="badge-medal">${icon('book')}</span><span class="badge-medal locked">${icon('star')}</span></div></div><div class="card gold"><h3>Holiday mornings</h3><p>Join Fajr with a parent or guardian, then breakfast for the children.</p>${textButton('View club dates', 'rijal')}</div></div>`,
  );
}
function family() {
  return memberPage(
    `${intro('The people connected to you.', 'Family connections stay separate from class enrolment and staff access.', 'Family')}<div class="columns wide-left"><div class="card">${[
      ['Amina', 'Child member · example connection'],
      ['Hana', 'Parent or guardian · example connection'],
    ]
      .map(
        ([name, desc]) =>
          `<div class="row">${avatar(name)}<div class="grow"><strong>${name}</strong><p>${desc}</p></div>${chip('Connected')}</div>`,
      )
      .join(
        '',
      )}<div class="callout mt">${icon('shield')}<span>A family connection by itself does not expose another person’s private progress or grant access to their records.</span></div></div><aside class="card soft"><h2 style="font-size:29px">Learning, when it applies.</h2><p>Authorised guardian access to a madrasah student is shown separately, with the permitted records clearly identified.</p>${textButton('Learning area', 'member-learning')}${localButton('Ask the team about a connection', 'finish-request', 'light')}</aside></div>`,
  );
}
function memberLearning() {
  return memberPage(
    `${intro('Your learning, together.', 'See your class, upcoming work and feedback shared with you.', 'Classes & learning')}<div class="toolbar">${select('Learning area', ['My classes', 'Family learning', 'Teaching — when assigned'])}${select('Class', ['Example Qur’an class'])}</div><div class="section-tabs"><button type="button" data-choice="class-section" aria-pressed="true">Overview</button><button type="button" data-choice="class-section" aria-pressed="false">Resources</button><button type="button" data-choice="class-section" aria-pressed="false">Feedback</button></div><div class="columns"><div class="card soft"><p class="eyebrow">YOUR CLASS</p><h2 style="font-size:30px">A clear next step.</h2><p>Class information and published learning work appear here for enrolled or assigned accounts.</p>${localButton('View example resource', 'demo-resource', 'light')}</div><div class="card">${row('Class timetable', 'Published dates and times.', '', 'calendar')}${row('Resources', 'Files and links shared with your class.', '', 'book')}${row('Teacher feedback', 'Only feedback you are allowed to view.', '', 'mail')}</div></div>`,
  );
}
function records() {
  return memberPage(
    `${intro('Your records, in one place.', 'Check a request, find an invoice or open a certificate.', 'My records')}<div class="section-tabs"><button type="button" data-choice="records" aria-pressed="true">Requests & replies</button><button type="button" data-choice="records" aria-pressed="false">Invoices</button><button type="button" data-choice="records" aria-pressed="false">Certificates</button></div><div class="card"><div class="row">${iconTile('calendar')}<div class="grow"><strong>Hall enquiry</strong><p>Example record · contact details stay private</p></div>${chip('Awaiting review', 'gold')}</div><div class="row">${iconTile('mail')}<div class="grow"><strong>Programme enquiry</strong><p>Example reply from the centre</p></div><button type="button" data-action="demo-record">Open reply${icon('chevron')}</button></div></div><div class="callout mt">${icon('shield')}<span>Only records linked to your own account are shown. Sections can be enabled or hidden by the centre.</span></div>`,
  );
}
function settings() {
  return memberPage(
    `${intro('Your account, simply.', 'Keep your details and preferences up to date.', 'Account settings')}<div class="columns wide-left"><div class="card form-grid"><h3>Profile</h3>${field('Name', 'Example name')}${select('Age group', ['Choose an age group', 'Child · under 13', 'Young person · 13–17', 'Adult · 18+'])}<p class="hint">Your age group adapts your personal plans. It does not enrol you in a class or grant staff access.</p>${localButton('Save preview changes', 'save')}</div><aside class="card soft"><h3>Sign-in & help</h3>${row('Change password', 'Keep your sign-in details secure.', 'sign-in', 'shield')}${row('Connected accounts', 'Check your family connections.', 'family', 'people')}${row('Ask for help', 'Contact the JIC team.', 'contact', 'mail')}</aside></div>`,
  );
}
function signIn() {
  return publicPage(
    `<div class="auth-wrap"><div class="auth-form"><p class="eyebrow">YOUR JIC ACCOUNT</p><h1>Welcome back.</h1><p>Your plans, activities and connected records.</p><form class="form-grid">${field('Email or login', 'Your account email')}${field('Password', 'Your password', 'password')}<button type="button" class="text-button" data-action="recovery">Forgot your password?</button>${button('View member preview', 'member-home')}<p class="hint">No credentials are submitted in this preview.</p></form><div class="section">${textButton('Request an account', 'request-account')}</div></div><aside class="auth-art"><div><h2>Your own little steps.</h2><p>Rijal ul Fajir, Qur’an reading and a place in the JIC community.</p></div>${dawnArt()}</aside></div>`,
  );
}
function requestAccount() {
  return publicPage(
    `${intro('A place for you at JIC.', 'Adults and children can request a member account. Madrasah enrolment is not required.', 'Request an account')}<div class="columns wide-left"><div class="card form-grid">${select('Who is this account for?', ['Myself', 'My child'])}${field('Account holder’s name', 'Name of the member')}${field('Parent or contact name', 'For a child, the parent or guardian’s name')}${field('Phone or email', 'How the team can reach you')}${textarea('Anything the team should know? (optional)')}${localButton('Review request', 'finish-request')}<p class="hint">The centre reviews account requests. This preview does not create an account.</p></div><aside class="card soft">${iconTile('sun')}<h2 style="font-size:29px">Rijal ul Fajir,<br>in your account.</h2><p>Keep your own private progress. You do not need to attend madrasah to begin.</p>${textButton('See a child’s account', 'child-home')}</aside></div>`,
  );
}
function memberFundraise() {
  return memberPage(
    `${intro('Make your good intention visible.', 'A simple fundraiser draft, ready for the centre to review.', 'My fundraiser')}<div class="columns wide-left"><div class="card form-grid">${field('Fundraiser title', 'What are you raising for?')}${select('Purpose', ['Choose an approved appeal', 'Fund a Prayer Space', 'Support JIC'])}${textarea('Your story', 'A short explanation of why this matters to you.')}${localButton('Preview my draft', 'save')}<p class="hint">Publishing remains subject to the centre’s review.</p></div><aside class="card teal"><p class="eyebrow" style="color:#d9bb89">YOUR PAGE PREVIEW</p><h2 style="font-size:32px">A little support.<br>A shared purpose.</h2><p>Your title and story appear here before you send the draft for review.</p>${dawnArt()}</aside></div>`,
  );
}
const adminGroups = [
  ['People & accounts', 'accounts', 'people'],
  ['Bookings & requests', 'bookings-admin', 'calendar'],
  ['Prayer & screens', 'prayer-editor', 'sun'],
  ['Learning & events', 'learning-admin', 'book'],
  ['Finance & fundraising', 'finance', 'wallet'],
  ['Website & content', 'website-editor', 'edit'],
];
function adminPage(html) {
  return `<header class="admin-header"><button type="button" data-screen="staff-home" aria-label="Staff home"><img class="site-logo" src="logo.svg" alt="Jamatia Islamic Centre"></button><span class="admin-title">Staff workspace</span><button type="button" class="icon-button" data-action="theme" aria-label="Change appearance">◐</button><div class="admin-person">${avatar('Hana')}<span>Example staff account</span></div></header><div class="sample-strip">Design preview · example content · no real accounts or records</div><div class="admin-layout"><nav class="admin-sidebar" aria-label="Staff areas"><button type="button" data-screen="staff-home" class="${screen.id === 'staff-home' ? 'active' : ''}">${icon('home')}Staff home</button><p class="side-label">YOUR WORKSPACE</p>${adminGroups.map(([label, id, kind]) => `<button type="button" data-screen="${id}" class="${screen.group === label ? 'active' : ''}">${icon(kind)}${label}</button>`).join('')}<p class="side-label">QUICK LINKS</p><button type="button" data-screen="member-home">${icon('people')}My member account</button><button type="button" data-screen="home">${icon('arrow')}Public website</button></nav><main class="admin-content" data-screen-id="${screen.id}">${html}</main></div>`;
}
const saveBar = () =>
  `<div class="save-bar"><small>Preview only · changes stay on this screen.</small>${localButton('Save preview changes', 'save')}</div>`;
const sampleAccounts = [
  {
    name: 'Amina',
    type: 'members',
    status: 'enabled',
    detail: 'Child member · no madrasah enrolment',
  },
  { name: 'Bilal', type: 'staff', status: 'enabled', detail: 'Staff account' },
  { name: 'Hana', type: 'members', status: 'enabled', detail: 'Member account' },
  { name: 'Idris', type: 'volunteers', status: 'enabled', detail: 'Volunteer account' },
  { name: 'Maryam', type: 'madrasah', status: 'enabled', detail: 'Teacher account' },
  { name: 'Yusuf', type: 'committee', status: 'disabled', detail: 'Committee account' },
];
const selectedAccount =
  sampleAccounts.find((a) => a.name === params.get('person')) || sampleAccounts[0];
function adminHome() {
  return adminPage(
    `${intro('A clear place to begin.', 'Choose the part of JIC you are working on.', 'Staff home')}<div class="attention">${icon('bell')}<div><strong>Things needing attention</strong><p>Example requests and bookings awaiting review.</p></div><button type="button" class="text-button" data-screen="account-requests">View${icon('arrow')}</button></div><div class="cards">${adminGroups.map(([label, id, kind], i) => `<button type="button" class="card admin-group-card" data-screen="${id}">${iconTile(kind, i === 4 ? 'gold' : '')}<span class="arrow">${icon('arrow')}</span><h3>${label}</h3><p>${['Accounts, access and family connections.', 'Hall bookings, Ramadan and forms.', 'Timetables, TV screens and livestreams.', 'Madrasah, classes and Rijal ul Fajir.', 'Invoices, receipts and appeals.', 'Pages, menus, posters and updates.'][i]}</p></button>`).join('')}</div><section class="section card">${sectionHeading('Recently opened')}${row('Accounts', 'A single filtered names list.', 'accounts', 'people')}${row('Rijal ul Fajir', 'Holiday dates and children’s breakfast.', 'rijal-editor', 'sun')}</section>`,
  );
}
function accounts() {
  return adminPage(
    `${intro('Accounts.', 'Find a name, then open the account you want to manage.', 'People & accounts', button('Requests', 'account-requests', 'light'))}<div class="card"><div class="toolbar"><label class="filter-field search-field">Find a name<input id="account-search" type="search" placeholder="Search names"></label>${select(
      'Account type',
      [
        ['all', 'All accounts'],
        ['members', 'Members'],
        ['staff', 'Staff'],
        ['volunteers', 'Volunteers'],
        ['madrasah', 'Madrasah'],
        ['committee', 'Committee'],
      ],
      'account-type',
    )}${select(
      'Status',
      [
        ['all', 'Any status'],
        ['enabled', 'Enabled'],
        ['disabled', 'Disabled'],
      ],
      'account-status',
    )}</div><div class="account-name-list" id="account-names" role="list" aria-label="Account names">${sampleAccounts.map((a) => `<div role="listitem" data-account-type="${a.type}" data-account-status="${a.status}" data-account-name="${a.name}"><button type="button" data-screen="account-details" data-person="${a.name}">${avatar(a.name)}<span>${a.name}</span><span class="arrow">${icon('chevron')}</span></button></div>`).join('')}</div><p id="account-empty" class="hint" hidden>No accounts match these filters.</p><p class="hint">Illustrative names only. Account details appear after you open a person.</p></div>`,
  );
}
function permissionGroup(id, title, description, children, on = true) {
  return `<section class="permission-group" data-permission="${id}"><div class="permission-heading">${icon(id === 'personal' ? 'sun' : id === 'learning' ? 'book' : id === 'records' ? 'folder' : 'people')}<button type="button" class="permission-open" aria-expanded="false" aria-controls="permission-${id}" data-action="permission-open"><strong>${title}</strong><small>${description}</small></button><label class="switch"><input type="checkbox" data-permission-toggle="${id}" aria-label="Enable ${title}" ${on ? 'checked' : ''}><span class="switch-track" aria-hidden="true"></span></label></div><div class="permission-options" id="permission-${id}" hidden><p class="permission-off" ${on ? 'hidden' : ''}>Enable this section to choose its contents.</p>${children.map((child, i) => `<label class="check-row"><input type="checkbox" ${on ? '' : 'disabled'} ${i < 2 ? 'checked' : ''}>${child}</label>`).join('')}</div></section>`;
}
function accountDetails() {
  return adminPage(
    `<button type="button" class="text-button mb" data-screen="accounts">← Back to accounts</button><div class="account-profile">${avatar(selectedAccount.name, 'large gold')}<div><p class="eyebrow">ACCOUNT DETAILS</p><h1>${selectedAccount.name}</h1><p>${selectedAccount.detail} · example account</p></div>${chip(selectedAccount.status === 'enabled' ? 'Enabled' : 'Disabled', selectedAccount.status === 'enabled' ? '' : 'grey')}</div><div class="columns wide-left"><div><div class="section-heading"><h2>What this person can see</h2></div>${permissionGroup('personal', 'Personal progress', 'Their own plans and achievements.', ['Rijal ul Fajir', 'Qur’an reading', 'Private prayer plans'])}${permissionGroup('learning', 'Classes & learning', 'Only where learning access is assigned.', ['Timetable & class resources', 'Published feedback', 'Fees'], false)}${permissionGroup('records', 'Requests & records', 'The records linked to this account.', ['Requests & replies', 'Invoices & payments', 'Issued certificates'])}${saveBar()}</div><aside class="form-grid"><div class="card soft"><h3>Account details</h3><div class="summary-row"><span>Account type</span><strong>${{ members: 'Member', staff: 'Staff', volunteers: 'Volunteer', madrasah: 'Madrasah', committee: 'Committee' }[selectedAccount.type]}</strong></div><div class="summary-row"><span>Age group</span><strong>${selectedAccount.name === 'Amina' ? 'Child' : 'Adult'}</strong></div><p class="hint">Child membership is independent of madrasah enrolment.</p></div><div class="card"><h3>Connected accounts</h3><div class="row">${avatar('Hana')}<div class="grow"><strong>Hana</strong><p>Parent · example connection</p></div></div>${localButton('Connect an account', 'connect-account', 'light small')}<p class="hint">Connecting names does not automatically share private records.</p></div></aside></div>`,
  );
}
function accountRequests() {
  return adminPage(
    `${intro('Account requests.', 'Review the person’s request before creating or connecting an account.', 'People & accounts')}<div class="columns wide-left"><div class="card"><div class="row">${avatar('Amina', 'gold')}<div class="grow"><strong>Child member request</strong><p>Requested by a parent or guardian · example</p></div>${chip('Awaiting review', 'gold')}</div><div class="summary-row"><span>Account requested</span><strong>Member</strong></div><div class="summary-row"><span>Madrasah enrolment</span><strong>Not required</strong></div><p class="hint">Review the request and contact details, then choose the account and permitted sections.</p><div class="actions">${button('Review account setup', 'account-details')}${localButton('Ask for more information', 'finish-request', 'light')}</div></div><aside class="card soft"><h3>A clear review.</h3><p>Account access, staff permissions and any family connections are selected deliberately. The request itself grants none of them.</p></aside></div>`,
  );
}
function adminRecords() {
  const isAudit = screen.id === 'audit';
  const titles = isAudit
    ? ['Page wording updated', 'Booking reviewed', 'Timetable saved']
    : screen.id === 'safeguarding'
      ? ['Review schedule', 'Authorised staff record', 'Record retention review']
      : screen.id === 'certificates-admin'
        ? ['Certificate request', 'Prepared certificate', 'Verification record']
        : ['Community appeal', 'Fundraiser draft', 'Published campaign'];
  return adminPage(
    `${intro(screen.title, screen.description, screen.group)}<div class="card"><div class="toolbar"><label class="filter-field search-field">Search records<input type="search" placeholder="Find a record"></label>${select('Status', ['All statuses', 'Awaiting review', 'Completed'])}</div><div class="table-wrap"><table class="data-table"><thead><tr><th>Record</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>${titles.map((t, i) => `<tr><td><strong>${t}</strong><br><small>Illustrative record</small></td><td>${chip(i === 0 ? 'Awaiting review' : 'Reviewed', i === 0 ? 'gold' : '')}</td><td>Example date</td><td><button type="button" data-action="demo-record" aria-label="Open ${t}">${icon('chevron')}</button></td></tr>`).join('')}</tbody></table></div></div><div class="callout mt">${icon('shield')}<span>${screen.id === 'safeguarding' ? 'Restricted information stays inside the authorised area.' : 'Details open only when needed, with the relevant actions together.'}</span></div>`,
  );
}
function prayerEditor() {
  return adminPage(
    `${intro('Prayer times.', 'Choose the day or month, then edit beside the preview.', 'Prayer & screens')}<div class="toolbar">${select('Timetable', ['Daily times', 'Month upload', 'Jummah', 'Downloads'])}${field('Date', '', 'date')}</div><div class="columns wide-left"><div class="card"><div class="table-wrap"><table class="data-table"><thead><tr><th>Prayer</th><th>Begins</th><th>Jama’ah</th></tr></thead><tbody>${[
      ['Fajr', '6:25', '7:15'],
      ['Dhuhr', '12:10', '1:00'],
      ['Asr', '2:00', '2:30'],
      ['Maghrib', '4:00', '4:00'],
      ['Isha', '5:45', '7:00'],
    ]
      .map(
        ([t, a, b]) =>
          `<tr><td>${t}</td><td><input aria-label="${t} begins" value="${a}" size="4" style="max-width:70px;border:1px solid var(--line);border-radius:5px;padding:6px;background:var(--surface)"></td><td><input aria-label="${t} jama’ah" value="${b}" size="4" style="max-width:70px;border:1px solid var(--line);border-radius:5px;padding:6px;background:var(--surface)"></td></tr>`,
      )
      .join(
        '',
      )}</tbody></table></div>${saveBar()}</div><aside class="card soft"><p class="eyebrow">TIMETABLE PREVIEW</p><h2 style="font-size:27px">Clear at every size.</h2><p>The same published times support the website, downloads and screens.</p><div class="section">${button('Public timetable', 'prayer', 'light')}${textButton('TV screen editor', 'tv-editor')}</div></aside></div>`,
  );
}
function screenMonitor() {
  return `<div class="screen-monitor"><div><div class="screen-logo">Jamatia Islamic Centre</div><div class="screen-clock">7:15 <span style="font-size:16px">AM</span></div><span class="screen-note">Fajr jama’ah · example screen</span></div><div class="tv-times">${[
    ['Fajr', '7:15'],
    ['Dhuhr', '1:00'],
    ['Asr', '2:30'],
    ['Maghrib', '4:00'],
    ['Isha', '7:00'],
  ]
    .map(([a, b]) => `<div>${a}<strong>${b}</strong></div>`)
    .join('')}</div></div>`;
}
function tvEditor() {
  return adminPage(
    `${intro('Make every screen clear.', 'Choose a screen, its content and when it appears.', 'Prayer & screens')}<div class="toolbar">${select('Screen', ['Main prayer hall — example', 'Entrance — example', 'Community hall — example'])}${localButton('Preview on screen', 'demo-screen', 'light')}</div><div class="columns wide-right"><div class="card form-grid"><h3>Layout & content</h3><div class="layout-thumbs" role="group" aria-label="Screen layout">${[1, 2, 3].map((n, i) => `<button type="button" class="layout-thumb ${i === 0 ? 'selected' : ''}" data-layout="${n}" aria-label="Layout ${n}" aria-pressed="${i === 0}"><span></span><span></span><span></span></button>`).join('')}</div>${select('Main content', ['Prayer times', 'Ramadan sponsorships', 'Prayer-space appeal', 'Poster'])}${select('Rotation', ['Keep on screen', 'Every 30 seconds', 'Every 60 seconds'])}${localButton('Save screen preview', 'save')}</div><aside>${screenMonitor()}<p class="hint">Preview before publishing. Live screens keep their existing pairing and permissions.</p></aside></div>`,
  );
}
function learningAdmin() {
  return adminPage(
    `${intro('Madrasah & classes.', 'Choose a class to see its pupils, register and learning records.', 'Learning & events', localButton('Add a class', 'save', 'light'))}<div class="toolbar">${select('Show', ['All classes', 'Madrasah', 'Adult classes', 'Enquiries'])}<label class="filter-field search-field">Find a class<input placeholder="Search classes"></label></div><div class="card">${row('Example Qur’an class', 'Pupils · register · resources · feedback', 'member-learning', 'book')}${row('Example adult programme', 'Learners · dates · programme resources', 'member-learning', 'people')}${row('Admissions', 'Review enquiries and connect approved accounts.', 'account-requests', 'folder')}</div><div class="callout mt">${icon('people')}<span>A child’s ordinary member account does not depend on a class place. Enrolment and guardian access are managed separately.</span></div>`,
  );
}
function rijalEditor() {
  return adminPage(
    `${intro('Rijal ul Fajir.', 'Holiday mornings and children’s breakfast, in one place.', 'Learning & events', button('View page preview', 'rijal', 'light'))}<div class="columns wide-left"><div class="form-grid"><section class="card form-grid"><h3>Holiday mornings</h3><label class="check-row"><input type="checkbox" data-action="holiday-toggle">Show confirmed holiday dates</label><div id="holiday-fields" class="form-grid" hidden><div class="form-pair">${field('Start date', '', 'date')}${field('End date (optional)', '', 'date')}</div>${field('Venue', 'Jamatia Islamic Centre')}${textarea('Morning details', 'Parents stay with their children throughout.')}</div><p class="hint">Until dates are confirmed, the page says they will be announced.</p></section><section class="card form-grid"><h3>Breakfast & support</h3>${textarea('Breakfast message', 'A simple breakfast for children after Fajr, on announced club mornings.')}${textarea('Donation message', 'A few small, voluntary donations help cover breakfast for the children.')}${field('Breakfast support link (optional)', 'Leave blank to contact the team')}</section>${saveBar()}</div><aside class="editor-preview"><div class="mini-preview"><p class="eyebrow">JIC · RIJAL UL FAJIR</p><h2>Fajr together<br>this holiday.</h2><p>Children with their parents. Breakfast for children only.</p>${dawnArt()}</div></aside></div>`,
  );
}
function bookingsAdmin(meal = false) {
  return adminPage(
    `${intro(meal ? 'Ramadan bookings.' : 'Hall bookings.', meal ? 'Keep Iftar and Suhoor availability and requests together.' : 'A calendar and a clear request list, in one place.', 'Bookings & requests')}<div class="toolbar">${select(meal ? 'Meal' : 'View', meal ? ['Iftar', 'Suhoor', 'Daily giving'] : ['Hall bookings', 'Nikah enquiries'])}${select('Status', ['All statuses', 'Awaiting review', 'Confirmed'])}</div><div class="columns wide-left"><div class="card">${calendar('Booking calendar', true)}</div><aside class="card soft"><p class="eyebrow">SELECTED DAY</p><h2 class="selected-summary" style="font-size:27px">Choose a day.</h2><p>Open the selected date to review requests, contact details and availability.</p>${localButton('Open day details', 'demo-record', 'light')}</aside></div><section class="section card">${sectionHeading('Requests')}<div class="row">${iconTile('calendar')}<div class="grow"><strong>${meal ? 'Example meal sponsorship' : 'Example hall enquiry'}</strong><p>Only permitted staff can open the contact details.</p></div>${chip('Awaiting review', 'gold')}</div></section>`,
  );
}
function formsAdmin() {
  return adminPage(
    `${intro('One place for requests.', 'Contact messages, registrations and applications.', 'Bookings & requests')}<div class="toolbar"><label class="filter-field search-field">Find a request<input type="search" placeholder="Search names or references"></label>${select('Form', ['All permitted forms', 'Contact Us', 'Enrolment', 'Volunteer'])}${select('Status', ['Awaiting review', 'In progress', 'Completed'])}</div><div class="card"><div class="table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Request</th><th>Status</th><th></th></tr></thead><tbody>${[
      ['Example member', 'Programme enquiry'],
      ['Example parent', 'Enrolment enquiry'],
      ['Example volunteer', 'Offer of help'],
    ]
      .map(
        ([a, b]) =>
          `<tr><td><strong>${a}</strong></td><td>${b}</td><td>${chip('Awaiting review', 'gold')}</td><td><button type="button" data-action="demo-record" aria-label="Open ${b}">${icon('chevron')}</button></td></tr>`,
      )
      .join(
        '',
      )}</tbody></table></div></div><div class="callout mt">${icon('mail')}<span>A request opens its details, replies and follow-up together. No message is sent by this preview.</span></div>`,
  );
}
function finance() {
  return adminPage(
    `${intro('Finance, clearly.', 'Invoices, received payments and balances in one workspace.', 'Finance & fundraising')}<div class="cards"><div class="card soft"><p class="metric-label">To review</p><p class="metric-value">—</p><small>Live totals belong here</small></div><div class="card soft"><p class="metric-label">Received</p><p class="metric-value">£—</p><small>Filtered date range</small></div><div class="card soft"><p class="metric-label">Outstanding</p><p class="metric-value">£—</p><small>Confirmed ledger balances</small></div></div><section class="section"><div class="toolbar">${select('Records', ['Invoices', 'Payments', 'Receipts'])}${select('Period', ['This month', 'This year', 'Custom dates'])}${localButton('Export preview', 'demo-download', 'light')}</div><div class="card"><div class="table-wrap"><table class="data-table"><thead><tr><th>Reference</th><th>Name</th><th>Purpose</th><th>Status</th></tr></thead><tbody><tr><td>EXAMPLE-001</td><td>Example account</td><td>Hall booking</td><td>${chip('Awaiting payment', 'gold')}</td></tr><tr><td>EXAMPLE-002</td><td>Example account</td><td>Class fee</td><td>${chip('Recorded')}</td></tr></tbody></table></div></div></section>`,
  );
}
function appealEditor() {
  return adminPage(
    `${intro('Prayer-space appeal.', 'The appeal, real hall imagery and contribution records together.', 'Finance & fundraising')}<div class="section-tabs"><button type="button" data-choice="appeal" aria-pressed="true">Overview</button><button type="button" data-choice="appeal" aria-pressed="false">Hall view</button><button type="button" data-choice="appeal" aria-pressed="false">Contributions</button><button type="button" data-choice="appeal" aria-pressed="false">Page content</button></div><div class="columns wide-left"><div class="card form-grid">${field('Appeal heading', 'Fund a Prayer Space')}${textarea('The purpose', 'Help support a complete prayer space, from the floor to the ceiling.')}${select('Visitor action', ['Choose a prayer space', 'Make a contribution', 'Contact the team'])}${saveBar()}</div><aside class="photo-card"><img class="hall-photo" src="../images/prayer-spaces/hall-current.webp" alt="Current JIC prayer hall"><p class="photo-caption">Use the approved hall model and real photographs. This preview does not alter the floor plan.</p>${textButton('View public appeal', 'space')}</aside></div>`,
  );
}
function contentEditor() {
  const cfg = {
    livestream: ['Livestream source', 'https://', 'Where it appears', 'Website page'],
    'events-editor': [
      'Event title',
      'Name of the event',
      'Event details',
      'Confirmed date, venue and details.',
    ],
    'website-editor': [
      'Page heading',
      'Welcome to JIC',
      'Page introduction',
      'A clear introduction to this page.',
    ],
    notices: [
      'Notice heading',
      'A short update',
      'Notice text',
      'Keep the message clear and useful.',
    ],
    'team-editor': [
      'Public name',
      'Name for the website',
      'Public biography',
      'Approved role and public introduction.',
    ],
    'project-editor': [
      'Area name',
      'Main prayer hall',
      'Project update',
      'A confirmed update about this building area.',
    ],
    'app-content': [
      'Content title',
      'Reading at JIC',
      'Content introduction',
      'A short introduction to the published content.',
    ],
  }[screen.id] || ['Heading', 'Page title', 'Introduction', 'A clear introduction.'];
  return adminPage(
    `${intro(screen.title, screen.description, screen.group)}<div class="columns wide-left"><div class="card form-grid">${select('Choose what to edit', screen.id === 'website-editor' ? ['Home', 'About JIC', 'Contact', 'Programme page'] : ['Choose an item', 'Create a draft'])}${field(cfg[0], cfg[1])}${textarea(cfg[2], cfg[3])}<details class="accordion"><summary>More details</summary><div class="form-grid mt">${field('Button text', 'A clear next step')}${field('Link (optional)', 'Website page or approved link')}</div></details>${saveBar()}</div><aside class="editor-preview"><div class="mini-preview"><p class="eyebrow">PAGE PREVIEW</p><h2>A clear heading.<br>A useful next step.</h2><p>Your content sits within the same familiar JIC design.</p>${dawnArt()}</div><p class="hint">Review before publishing. Draft and published states stay distinct.</p></aside></div>`,
  );
}
function visibility() {
  return adminPage(
    `${intro('Show the right pages.', 'Switch a page on or off without deleting its content.', 'Website & content')}<div class="card"><label class="form-field mb">Find a page<input type="search" id="visibility-search" placeholder="Search page names"></label><div id="visibility-rows">${[
      ['Home', true],
      ['Prayer times', true],
      ['Rijal ul Fajir', true],
      ['Fund a Prayer Space', true],
      ['Programme page', false],
    ]
      .map(
        ([title, on]) =>
          `<div class="row"><div class="grow"><strong>${title}</strong></div><label class="switch"><input type="checkbox" aria-label="Show ${title}" ${on ? 'checked' : ''}><span class="switch-track" aria-hidden="true"></span></label></div>`,
      )
      .join('')}</div>${saveBar()}</div>`,
  );
}
function menus() {
  return adminPage(
    `${intro('Clear, familiar navigation.', 'Keep names short and arrange related pages together.', 'Website & content')}<div class="columns"><div class="card"><h3>Main menu</h3>${['Home', 'Prayer times', 'Read & learn', 'Community', 'About'].map((name, i) => `<div class="row"><span class="subtle-label">${String(i + 1).padStart(2, '0')}</span><div class="grow"><strong>${name}</strong></div><button type="button" data-action="move-up" aria-label="Move ${name} up">↑</button><button type="button" data-action="move-down" aria-label="Move ${name} down">↓</button></div>`).join('')}${saveBar()}</div><aside class="card soft"><h2 style="font-size:29px">One place for each thing.</h2><p>Group related pages inside a small number of useful navigation areas. Member and staff tools stay in their own workspaces.</p>${textButton('See the community hub', 'hub')}</aside></div>`,
  );
}
function posters() {
  return adminPage(
    `${intro('Posters, with a place.', 'Choose where a poster appears and when it is shown.', 'Website & content', localButton('Add poster', 'demo-upload', 'light'))}<div class="cards">${[
      ['Rijal ul Fajir', 'Homepage · events', ''],
      ['Learning at JIC', 'Education page', 'light'],
      ['Support the masjid', 'Giving page', 'gold'],
    ]
      .map(
        ([t, d, style]) =>
          `<article class="card poster-card"><div class="poster-art ${style}"><small>EXAMPLE POSTER</small><span class="poster-title">${t}</span></div><div class="poster-copy"><h3>${t}</h3><p>${d}</p><button type="button" class="text-button" data-action="poster-placement">Edit placement${icon('arrow')}</button></div></article>`,
      )
      .join('')}</div>`,
  );
}
const renderers = {
  home: homepage,
  prayer: prayerPage,
  reminders,
  worship,
  quran: () => quran(),
  arabic,
  guides,
  talks,
  hub,
  booking: () => publicPage(bookingFlow(screen.kind)),
  funeral,
  ramadan: () => publicPage(bookingFlow('meal')),
  guidance,
  rijal,
  learning,
  madrasah,
  youth,
  events,
  space,
  projects,
  giving,
  campaigns,
  volunteer,
  about,
  contact,
  search,
  forms,
  privacy,
  memberHome: () => memberHome(),
  childHome: () => memberHome(true),
  journey,
  memberQuran: () => quran(true),
  family,
  memberLearning,
  records,
  settings,
  signIn,
  requestAccount,
  memberFundraise,
  adminHome,
  accounts,
  accountDetails,
  accountRequests,
  adminRecords,
  prayerEditor,
  tvEditor,
  learningAdmin,
  rijalEditor,
  bookingsAdmin: () => bookingsAdmin(),
  ramadanAdmin: () => bookingsAdmin(true),
  formsAdmin,
  finance,
  appealEditor,
  contentEditor,
  visibility,
  menus,
  posters,
};
const render = renderers[screen.type];
if (!render) throw new Error(`No preview renderer for ${screen.type}`);
document.title = `${screen.title} · JIC design preview`;
document.getElementById('screen-root').innerHTML = render();
let toastTimer;
let bookingStep = 1;
const selectedDays = new Set();
let stepSaved = false;
function notify(
  message = 'Preview only — nothing was sent, published or saved to a real account.',
) {
  const node = document.getElementById('screen-toast');
  node.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (node.textContent = ''), 4500);
}
function navigate(id, person) {
  if (!screens.some((s) => s.id === id)) return;
  const sampleName = sampleAccounts.some((a) => a.name === person) ? person : undefined;
  if (params.get('gallery') === '1' && window.parent !== window) {
    window.parent.postMessage(
      { type: 'jic-design-navigate', screen: id, sampleName },
      location.origin,
    );
  } else {
    location.href = `screen.html?screen=${encodeURIComponent(id)}${sampleName ? `&person=${encodeURIComponent(sampleName)}` : ''}`;
  }
}
function updateDays() {
  const summary = selectedDays.size
    ? `${selectedDays.size} ${selectedDays.size === 1 ? 'day' : 'days'} selected`
    : 'Choose a day';
  document.querySelectorAll('.selected-summary').forEach((node) => (node.textContent = summary));
  document
    .querySelectorAll('[data-action="booking-next"]')
    .forEach((node) => (node.disabled = !selectedDays.size));
}
function showBookingStep(next) {
  bookingStep = next;
  document
    .querySelectorAll('[data-step]')
    .forEach((node) => (node.hidden = Number(node.dataset.step) !== next));
  document
    .querySelectorAll('[data-step-label]')
    .forEach((node) => node.classList.toggle('active', Number(node.dataset.stepLabel) === next));
  document.getElementById('booking-flow')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function filterAccounts() {
  const query = (document.getElementById('account-search')?.value || '').trim().toLowerCase();
  const type = document.getElementById('account-type')?.value || 'all';
  const status = document.getElementById('account-status')?.value || 'all';
  let shown = 0;
  document.querySelectorAll('[data-account-name]').forEach((node) => {
    const visible =
      node.dataset.accountName.toLowerCase().includes(query) &&
      (type === 'all' || type === node.dataset.accountType) &&
      (status === 'all' || status === node.dataset.accountStatus);
    node.hidden = !visible;
    if (visible) shown++;
  });
  const empty = document.getElementById('account-empty');
  if (empty) empty.hidden = shown > 0;
}
document.addEventListener('submit', (event) => event.preventDefault());
document.addEventListener('click', (event) => {
  const target = event.target.closest('button');
  if (!target) return;
  if (target.dataset.screen) {
    navigate(target.dataset.screen, target.dataset.person);
    return;
  }
  if (target.dataset.day) {
    const day = target.dataset.day;
    if (selectedDays.has(day)) {
      selectedDays.delete(day);
      target.setAttribute('aria-pressed', 'false');
    } else {
      selectedDays.add(day);
      target.setAttribute('aria-pressed', 'true');
    }
    updateDays();
    return;
  }
  if (target.dataset.choice) {
    document
      .querySelectorAll(`[data-choice="${target.dataset.choice}"]`)
      .forEach((node) => node.setAttribute('aria-pressed', String(node === target)));
    if (target.dataset.choice === 'meal') {
      selectedDays.clear();
      document
        .querySelectorAll('[data-day]')
        .forEach((node) => node.setAttribute('aria-pressed', 'false'));
      updateDays();
    }
    return;
  }
  if (target.dataset.letter) {
    document.querySelectorAll('[data-letter]').forEach((node) => {
      node.classList.toggle('selected', node === target);
      node.setAttribute('aria-pressed', String(node === target));
    });
    const names = {
      ب: 'ب · Bā’ — one dot below.',
      ت: 'ت · Tā’ — two dots above.',
      ث: 'ث · Thā’ — three dots above.',
      ج: 'ج · Jīm — one dot inside.',
    };
    document.getElementById('letter-feedback').textContent = names[target.dataset.letter];
    return;
  }
  if (target.dataset.layout) {
    document.querySelectorAll('[data-layout]').forEach((node) => {
      node.classList.toggle('selected', node === target);
      node.setAttribute('aria-pressed', String(node === target));
    });
    notify('Layout selected in this preview.');
    return;
  }
  switch (target.dataset.action) {
    case 'theme':
      document.body.classList.toggle('dark');
      break;
    case 'mobile-menu':
      navigate('hub');
      break;
    case 'scroll-dates':
      document
        .getElementById('holiday-dates')
        ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      break;
    case 'booking-next':
      if (selectedDays.size) showBookingStep(2);
      break;
    case 'booking-review':
      showBookingStep(3);
      break;
    case 'booking-back':
      showBookingStep(Math.max(1, bookingStep - 1));
      break;
    case 'finish-request':
      notify('Preview complete. No request or message was sent.');
      break;
    case 'save-step':
      stepSaved = !stepSaved;
      document
        .querySelectorAll('.step-total')
        .forEach((node) => (node.textContent = stepSaved ? '4' : '3'));
      target.innerHTML = `${stepSaved ? 'Undo preview step' : 'Save today’s step'}${icon(stepSaved ? 'arrow' : 'check')}`;
      document.getElementById('step-status').textContent = stepSaved
        ? 'Example step saved on this screen only. Your real account is unchanged.'
        : '';
      break;
    case 'permission-open': {
      const panel = document.getElementById(target.getAttribute('aria-controls'));
      const open = target.getAttribute('aria-expanded') !== 'true';
      target.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
      break;
    }
    case 'contribution':
      notify('Contribution review preview only. No payment or space reservation was made.');
      break;
    case 'play':
      notify('Player control preview. No recording or live stream is playing.');
      break;
    case 'demo-audio':
      notify('Audio control preview only.');
      break;
    case 'next-letter':
      document.querySelector('[data-letter="ت"]')?.click();
      break;
    case 'text-size':
      document.querySelectorAll('.arabic').forEach((node) => (node.style.fontSize = '38px'));
      break;
    case 'help-choice': {
      const feedback = document.getElementById('guidance-choice');
      if (feedback)
        feedback.textContent =
          'Next: a short relevant question, then the right contact or enquiry form.';
      else notify('Next in the live flow: contact details and relevant arrangements.');
      break;
    }
    case 'move-up': {
      const row = target.closest('.row');
      if (row.previousElementSibling?.classList.contains('row'))
        row.parentNode.insertBefore(row, row.previousElementSibling);
      break;
    }
    case 'move-down': {
      const row = target.closest('.row');
      if (row.nextElementSibling?.classList.contains('row'))
        row.parentNode.insertBefore(row.nextElementSibling, row);
      break;
    }
    case 'recovery':
      notify('Recovery screen preview. No password reset was requested.');
      break;
    case 'connect-account':
      notify('Connection preview. A real account link requires the authorised account review.');
      break;
    default:
      if (target.dataset.action) notify();
  }
});
document.addEventListener('change', (event) => {
  const target = event.target;
  if (['account-type', 'account-status'].includes(target.id)) filterAccounts();
  if (target.dataset.permissionToggle) {
    const group = target.closest('.permission-group');
    group
      .querySelectorAll('.permission-options input')
      .forEach((input) => (input.disabled = !target.checked));
    group.querySelector('.permission-off').hidden = target.checked;
  }
  if (target.dataset.action === 'holiday-toggle')
    document.getElementById('holiday-fields').hidden = !target.checked;
});
document.addEventListener('input', (event) => {
  if (event.target.id === 'account-search') filterAccounts();
  const mappings = {
    'service-filter': ['#service-cards .card', 'service-status'],
    'public-search': ['#search-results .row', 'search-empty'],
    'visibility-search': ['#visibility-rows .row', null],
  };
  const mapping = mappings[event.target.id];
  if (!mapping) return;
  const query = event.target.value.trim().toLowerCase();
  let count = 0;
  document.querySelectorAll(mapping[0]).forEach((node) => {
    node.hidden = !node.textContent.toLowerCase().includes(query);
    if (!node.hidden) count++;
  });
  if (mapping[1] === 'search-empty') document.getElementById(mapping[1]).hidden = count > 0;
  else if (mapping[1])
    document.getElementById(mapping[1]).textContent = count
      ? ''
      : 'No matching services. Try another word.';
});
