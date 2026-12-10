import { areas, screens } from './catalog.js?v=20261210-3';
const $ = (id) => document.getElementById(id);
const frame = $('screen-frame');
let current = screens.find((screen) => screen.id === location.hash.slice(1)) || screens[0];
let area = current.area;
let device = 'desktop';
let toastTimer;
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
function notify(message) {
  $('gallery-toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('gallery-toast').textContent = ''), 3500);
}
function renderNavigation() {
  document.querySelector('.area-tabs').innerHTML = areas
    .map(
      (a) =>
        `<button type="button" data-area="${a.id}" ${area === a.id ? 'aria-current="page"' : ''}>${a.name}<span>${screens.filter((s) => s.area === a.id).length}</span></button>`,
    )
    .join('');
  const available = screens.filter((s) => s.area === area);
  const query = $('screen-search').value.toLowerCase().trim();
  const filtered = available.filter((s) =>
    `${s.title} ${s.group} ${s.description}`.toLowerCase().includes(query),
  );
  let group = '';
  $('screen-list').innerHTML =
    filtered
      .map((s) => {
        const heading = group !== s.group ? `<p class="screen-group">${escape(s.group)}</p>` : '';
        group = s.group;
        return `${heading}<button type="button" class="screen-link" data-screen="${s.id}" ${s.id === current.id ? 'aria-current="page"' : ''}><span class="screen-dot" aria-hidden="true"></span>${escape(s.title)}</button>`;
      })
      .join('') || '<p class="empty-search">No screens match. Try a different word.</p>';
  $('screen-picker').innerHTML = available
    .map(
      (s) =>
        `<option value="${s.id}" ${s.id === current.id ? 'selected' : ''}>${escape(s.title)}</option>`,
    )
    .join('');
  $('screen-description').textContent = current.description;
  $('screen-index').textContent =
    `${String(available.indexOf(current) + 1).padStart(2, '0')} / ${available.length}`;
}
function choose(id, { replace = false, sampleName } = {}) {
  const focused = document.activeElement;
  const focusArea = focused?.dataset?.area;
  const focusScreen = focused?.dataset?.screen;
  const next = screens.find((s) => s.id === id);
  if (!next) return;
  current = next;
  area = next.area;
  $('screen-search').value = '';
  renderNavigation();
  frame.title = `${next.title} — JIC screen preview`;
  const screenUrl = new URL(
    `screen.html?screen=${encodeURIComponent(next.id)}&gallery=1&v=20261210-3${sampleName ? `&person=${encodeURIComponent(sampleName)}` : ''}`,
    location.href,
  );
  // Keep navigation history in the gallery; iframe entries otherwise consume Back/Forward.
  if (frame.contentWindow) frame.contentWindow.location.replace(screenUrl.href);
  else frame.src = screenUrl.href;
  if (focusArea)
    document.querySelector(`[data-area="${focusArea}"]`)?.focus({ preventScroll: true });
  else if (focusScreen)
    document.querySelector(`[data-screen="${next.id}"]`)?.focus({ preventScroll: true });
  document.title = `${next.title} · JIC design preview`;
  if (replace) history.replaceState(null, '', `#${next.id}`);
  else history.pushState(null, '', `#${next.id}`);
}
document.addEventListener('click', (event) => {
  const screen = event.target.closest('[data-screen]');
  if (screen) choose(screen.dataset.screen);
  const selectedArea = event.target.closest('[data-area]');
  if (selectedArea) choose(screens.find((s) => s.area === selectedArea.dataset.area).id);
  const size = event.target.closest('[data-device]');
  if (size) {
    device = size.dataset.device;
    $('frame').classList.toggle('phone', device === 'phone');
    document
      .querySelectorAll('[data-device]')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.device === device)));
    applyViewport();
  }
});
$('screen-picker').addEventListener('change', (event) => choose(event.target.value));
$('screen-search').addEventListener('input', renderNavigation);
$('next-screen').addEventListener('click', () => {
  const available = screens.filter((s) => s.area === area);
  choose(available[(available.indexOf(current) + 1) % available.length].id);
});
$('copy-link').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    notify('Link copied to this screen.');
  } catch {
    notify('Copy the address from your browser to share this screen.');
  }
});
$('coverage-toggle').addEventListener('click', () => $('coverage-dialog').showModal());
$('close-coverage').addEventListener('click', () => $('coverage-dialog').close());
$('coverage-dialog').addEventListener('click', (event) => {
  if (event.target === $('coverage-dialog')) $('coverage-dialog').close();
});
$('coverage-list').innerHTML = areas
  .map(
    (a) =>
      `<section class="coverage-group"><h3>${a.name}</h3>${screens
        .filter((s) => s.area === a.id)
        .map(
          (s) =>
            `<div class="coverage-row"><strong>${escape(s.title)}</strong><span>${s.routes.map(escape).join(' · ')}</span></div>`,
        )
        .join('')}</section>`,
  )
  .join('');
window.addEventListener('popstate', () => {
  const next = screens.find((s) => s.id === location.hash.slice(1));
  if (next) choose(next.id, { replace: true });
});
window.addEventListener('message', (event) => {
  if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
  if (event.data?.type === 'jic-design-navigate')
    choose(event.data.screen, { sampleName: event.data.sampleName });
});
choose(current.id, { replace: true });

function applyViewport() {
  const width = device === 'phone' ? 390 : 1120;
  const height = device === 'phone' ? 740 : 690;
  const border = device === 'phone' ? 6 : 1;
  const outerWidth = width + border * 2;
  const outerHeight = height + border * 2;
  const available = $('canvas').clientWidth;
  const scale = Math.min(1, available / outerWidth);
  const shell = $('viewport-shell');
  $('frame').style.width = `${outerWidth * scale}px`;
  $('frame').style.height = `${outerHeight * scale}px`;
  shell.style.width = `${outerWidth}px`;
  shell.style.height = `${outerHeight}px`;
  shell.style.borderWidth = `${border}px`;
  shell.style.transform = `scale(${scale})`;
  frame.style.width = `${width}px`;
  frame.style.height = `${height}px`;
}
new ResizeObserver(applyViewport).observe($('canvas'));
applyViewport();
