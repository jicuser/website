import test from 'node:test';
import assert from 'node:assert/strict';
import { observePrayerDockScroll } from '../src/lib/prayerDockScroll.js';

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    emit(type, event = {}) {
      listeners.get(type)?.forEach((listener) => listener({ type, target: this, ...event }));
    },
    listenerCount() {
      return [...listeners.values()].reduce((count, entries) => count + entries.size, 0);
    },
  };
}

function fixture({ initialInFlow = false, ...options } = {}) {
  let now = 0;
  let timerId = 0;
  const timers = new Map();
  const changes = [];
  let initialHidden;
  const footer = {};
  let intersect;
  let disconnected = false;
  const document = { ...eventTarget(), activeElement: null, querySelector: () => footer };
  const panelControl = {};
  const panel = { ...eventTarget(), contains: (node) => node === panelControl };
  const tickerControl = {};
  const ticker = { ...eventTarget(), contains: (node) => node === tickerControl };
  const media = { ...eventTarget(), matches: initialInFlow };
  const browser = {
    ...eventTarget(),
    document,
    innerWidth: 390,
    scrollY: 100,
    matchMedia: () => media,
    IntersectionObserver: class {
      constructor(callback) {
        intersect = callback;
      }
      observe(element) {
        assert.equal(element, footer);
      }
      disconnect() {
        disconnected = true;
      }
    },
    setTimeout(callback, delay) {
      timers.set(++timerId, { callback, at: now + delay });
      return timerId;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
  };
  const cleanup = observePrayerDockScroll({
    panel,
    relatedPanels: [ticker],
    browser,
    onChange: (value) => {
      if (initialHidden === undefined) initialHidden = value;
      else changes.push(value);
    },
    ...options,
  });
  return {
    browser,
    document,
    panel,
    panelControl,
    ticker,
    tickerControl,
    media,
    changes,
    initialHidden,
    cleanup,
    toggle: () => cleanup.toggle(),
    footer: (visible) => intersect([{ isIntersecting: visible }]),
    disconnected: () => disconnected,
    scroll(y, target = document) {
      browser.scrollY = y;
      browser.emit('scroll', { target });
    },
    advance(ms) {
      now += ms;
      for (const [id, timer] of timers) {
        if (timer.at <= now) {
          timers.delete(id);
          timer.callback();
        }
      }
    },
  };
}

test('small movements do not hide the panel; sustained scrolling hides it once', () => {
  const f = fixture();
  f.scroll(105);
  f.advance(700);
  f.scroll(111);
  assert.deepEqual(f.changes, []);
  f.scroll(117);
  f.scroll(250);
  assert.deepEqual(f.changes, [true]);
});

test('a pause and small momentum corrections keep the bars hidden until scrolling up', () => {
  const f = fixture();
  f.scroll(130);
  f.advance(650);
  f.scroll(120);
  f.advance(2000);
  assert.deepEqual(f.changes, [true]);
  f.scroll(115);
  assert.deepEqual(f.changes, [true, false]);
});

test('scrolling back up reveals the mobile timetable pill without waiting for idle', () => {
  const f = fixture();
  f.scroll(200);
  f.scroll(195);
  assert.deepEqual(f.changes, [true]);
  f.scroll(185);
  assert.deepEqual(f.changes, [true, false]);
});

test('nested rails and horizontal-only scroll events do not hide or delay the panel', () => {
  const f = fixture();
  f.scroll(100, {});
  f.scroll(100);
  assert.deepEqual(f.changes, []);
  f.scroll(150);
  f.advance(500);
  f.scroll(150);
  f.scroll(150, {});
  f.advance(200);
  assert.deepEqual(f.changes, [true]);
  f.scroll(130);
  assert.deepEqual(f.changes, [true, false]);
});

test('focused and pressed prayer controls stay available during page movements', () => {
  const f = fixture();
  f.document.activeElement = f.panelControl;
  f.document.emit('keydown', { key: 'Tab' });
  f.scroll(200);
  assert.deepEqual(f.changes, []);
  f.document.activeElement = null;
  f.panel.emit('pointerdown');
  f.scroll(300);
  assert.deepEqual(f.changes, []);
  f.browser.emit('pointercancel');
  f.scroll(320);
  assert.deepEqual(f.changes, [true]);
  f.document.activeElement = f.panelControl;
  f.panel.emit('focusin');
  assert.deepEqual(f.changes, [true, false]);
});

test('short landscape keeps the in-flow panel visible and orientation changes restore it', () => {
  const f = fixture();
  f.scroll(200);
  f.media.matches = true;
  f.media.emit('change');
  f.scroll(300);
  f.advance(1000);
  assert.deepEqual(f.changes, [true, false]);
});

test('returning to the page top, resizing and reopening a tab restore the panel', () => {
  const f = fixture();
  f.scroll(200);
  f.scroll(0);
  f.scroll(-20);
  assert.deepEqual(f.changes, [true, false]);
  f.scroll(100);
  f.browser.innerWidth = 700;
  f.browser.emit('resize');
  f.scroll(200);
  f.document.emit('visibilitychange');
  assert.deepEqual(f.changes, [true, false, true, false, true, false]);
});

test('returning to the top restores bars even when the footer intersects on a short page', () => {
  const f = fixture();
  f.scroll(200);
  f.footer(true);
  f.scroll(0.5);
  assert.deepEqual(f.changes, [true, false]);
  f.browser.emit('resize');
  assert.deepEqual(f.changes, [true, false]);
});

test('window-target page scroll events restore bars without observing nested scroll areas', () => {
  const f = fixture();
  f.scroll(200);
  f.scroll(0, f.browser);
  assert.deepEqual(f.changes, [true, false]);
});

test('height-only browser-bar resizing cannot make the panel flicker during a gesture', () => {
  const f = fixture();
  f.scroll(200);
  f.advance(300);
  f.browser.emit('resize');
  assert.deepEqual(f.changes, [true]);
  f.scroll(250);
  f.advance(699);
  assert.deepEqual(f.changes, [true]);
  f.advance(1);
  assert.deepEqual(f.changes, [true]);
  f.scroll(230);
  assert.deepEqual(f.changes, [true, false]);
});

test('route changes and unmount can cancel all pending callbacks and listeners', () => {
  const f = fixture();
  f.scroll(200);
  f.cleanup();
  f.advance(1000);
  f.scroll(400);
  assert.deepEqual(f.changes, [true]);
  for (const target of [f.browser, f.panel, f.ticker, f.document, f.media]) {
    assert.equal(target.listenerCount(), 0);
  }
  assert.equal(f.disconnected(), true);
});

test('the mobile footer remains clear at rest, with an explicit tap to reveal times', () => {
  const f = fixture();
  f.footer(true);
  f.advance(1000);
  assert.deepEqual(f.changes, [true]);
  f.toggle();
  assert.deepEqual(f.changes, [true, false]);
  f.scroll(200);
  f.advance(700);
  assert.deepEqual(f.changes, [true, false, true]);
  f.footer(false);
  assert.deepEqual(f.changes, [true, false, true]);
  f.scroll(180);
  assert.deepEqual(f.changes, [true, false, true, false]);
});

test('typing hides the prayer panel and scrolling down keeps it hidden after focus leaves', () => {
  const f = fixture();
  f.document.activeElement = { matches: () => true };
  f.document.emit('focusin');
  f.advance(0);
  f.scroll(200);
  f.advance(1000);
  assert.deepEqual(f.changes, [true]);
  f.document.activeElement = null;
  f.document.emit('focusout');
  f.advance(0);
  assert.deepEqual(f.changes, [true]);
  f.scroll(180);
  assert.deepEqual(f.changes, [true, false]);
});

test('a tap can collapse the panel, while desktop footer visibility does not hide it', () => {
  const f = fixture();
  f.toggle();
  f.advance(1000);
  assert.deepEqual(f.changes, [true]);
  f.toggle();
  f.browser.innerWidth = 1280;
  f.footer(true);
  assert.deepEqual(f.changes, [true, false]);
});

test('a previous touch focus does not pin the bars while reading the page', () => {
  const f = fixture();
  f.document.activeElement = f.panelControl;
  f.document.emit('pointerdown');
  f.scroll(200);
  f.advance(3000);
  assert.deepEqual(f.changes, [true]);
  f.scroll(180);
  assert.deepEqual(f.changes, [true, false]);
});

test('desktop bars also stay hidden until a deliberate upward scroll', () => {
  const f = fixture();
  f.browser.innerWidth = 1280;
  f.scroll(200);
  f.advance(3000);
  assert.deepEqual(f.changes, [true]);
  f.scroll(195);
  assert.deepEqual(f.changes, [true]);
  f.scroll(180);
  assert.deepEqual(f.changes, [true, false]);
});

test('alert setup keeps floating bars tucked away until explicitly requested', () => {
  const f = fixture({ quiet: true });
  assert.equal(f.initialHidden, true);
  assert.deepEqual(f.changes, []);
  f.scroll(0);
  f.scroll(200);
  f.scroll(180);
  assert.deepEqual(f.changes, []);
  f.toggle();
  assert.deepEqual(f.changes, [false]);
  f.scroll(200);
  assert.deepEqual(f.changes, [false, true]);
});

test('quiet-route controls keep their manual reveal while focus moves between ticker and timetable', () => {
  const f = fixture({ quiet: true });
  f.toggle();
  f.document.emit('pointerdown', { target: f.tickerControl });
  f.ticker.emit('pointerdown');
  f.document.activeElement = f.tickerControl;
  f.ticker.emit('focusin');
  f.document.emit('focusin');
  f.advance(0);
  f.browser.emit('pointerup');
  assert.deepEqual(f.changes, [false]);

  // Moving between the two shared surfaces must not hide the next control.
  f.document.activeElement = null;
  f.document.emit('focusout');
  f.advance(0);
  f.document.activeElement = f.panelControl;
  f.panel.emit('focusin');
  f.document.emit('focusin');
  f.advance(0);
  assert.deepEqual(f.changes, [false]);

  // Focusing a form elsewhere resumes the route's quiet reading behaviour.
  f.document.activeElement = { matches: () => true };
  f.document.emit('focusin');
  f.advance(0);
  assert.deepEqual(f.changes, [false, true]);
});

test('touching the ticker keeps a tap usable without pinning quiet-route bars while scrolling', () => {
  const f = fixture({ quiet: true });
  f.toggle();
  f.document.emit('pointerdown', { target: f.tickerControl });
  f.ticker.emit('pointerdown');
  f.document.activeElement = f.tickerControl;
  f.document.emit('focusin');
  f.browser.emit('pointerup');
  f.advance(0);
  assert.deepEqual(f.changes, [false]);
  f.scroll(200);
  f.scroll(180);
  assert.deepEqual(f.changes, [false, true]);
});

test('keyboard focus in the ticker protects both bars until focus leaves their controls', () => {
  const f = fixture({ quiet: true });
  f.document.emit('keydown', { key: 'Tab' });
  f.document.activeElement = f.tickerControl;
  f.ticker.emit('focusin');
  f.document.emit('focusin');
  f.advance(0);
  f.scroll(200);
  assert.deepEqual(f.changes, [false]);
  f.document.activeElement = {};
  f.document.emit('focusout');
  f.document.emit('focusin');
  f.advance(0);
  assert.deepEqual(f.changes, [false, true]);
});

test('initial visibility is published even when a quiet task starts in flow', () => {
  assert.equal(fixture().initialHidden, false);
  const f = fixture({ quiet: true, initialInFlow: true });
  assert.equal(f.initialHidden, false);
  f.scroll(200);
  f.toggle();
  assert.deepEqual(f.changes, []);
  f.media.matches = false;
  f.media.emit('change');
  assert.deepEqual(f.changes, [true]);
  f.toggle();
  assert.deepEqual(f.changes, [true, false]);
  f.document.activeElement = { matches: () => true };
  f.document.emit('focusin');
  f.advance(0);
  assert.deepEqual(f.changes, [true, false, true]);
});
