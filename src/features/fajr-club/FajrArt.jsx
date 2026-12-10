import React, { useId } from 'react';
import { FAJR_BADGES, FAJR_CLUB_NAME } from './model';

export function DawnArt() {
  const id = useId().replace(/:/g, '');
  return (
    <svg className="fajr-dawn-art" viewBox="0 0 680 680" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}-glow`}>
          <stop stopColor="#ffcb93" stopOpacity=".8" />
          <stop offset=".45" stopColor="#cf987d" stopOpacity=".24" />
          <stop offset="1" stopColor="#133c46" stopOpacity="0" />
        </radialGradient>
        <linearGradient
          id={`${id}-arch`}
          x1="160"
          y1="110"
          x2="510"
          y2="600"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#d8a174" />
          <stop offset=".55" stopColor="#e8c698" />
          <stop offset="1" stopColor="#859b9a" />
        </linearGradient>
        <linearGradient
          id={`${id}-sky`}
          x1="340"
          y1="140"
          x2="340"
          y2="560"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#294f58" />
          <stop offset=".58" stopColor="#a39082" />
          <stop offset="1" stopColor="#f4c69c" />
        </linearGradient>
        <clipPath id={`${id}-window`}>
          <path d="M170 550V300C170 218 255 178 340 112C425 178 510 218 510 300V550Z" />
        </clipPath>
      </defs>
      <circle className="fajr-ambient" cx="340" cy="345" r="318" fill={`url(#${id}-glow)`} />
      <g stroke="#c7ab87" strokeOpacity=".22">
        <circle cx="340" cy="340" r="294" />
        <circle cx="340" cy="340" r="255" />
        <path d="M38 340H642M340 38V642" strokeDasharray="3 13" />
      </g>
      <path
        d="M149 573V300C149 205 244 159 340 84C436 159 531 205 531 300V573Z"
        stroke={`url(#${id}-arch)`}
        strokeWidth="2"
      />
      <path
        d="M160 562V300C160 211 250 169 340 99C430 169 520 211 520 300V562Z"
        stroke="#ead5b6"
        strokeOpacity=".3"
      />
      <g clipPath={`url(#${id}-window)`}>
        <path d="M170 110H510V550H170Z" fill={`url(#${id}-sky)`} />
        <circle className="fajr-sun" cx="340" cy="408" r="76" fill="#ffe5bb" />
        <path d="M160 433Q255 388 343 441T540 430V560H160Z" fill="#6e8988" />
        <path d="M160 472Q258 416 343 471T540 460V560H160Z" fill="#355d65" />
        <path d="M160 516Q260 475 354 509T540 500V570H160Z" fill="#123b47" />
        <g fill="#173f49">
          <path d="M297 485V451C297 425 340 410 340 410C340 410 383 425 383 451V485Z" />
          <path d="M283 484H397V531H283Z" />
          <path d="M263 529V412H273V529Z" />
          <path d="M259 412L268 398L277 412Z" />
          <path d="M402 529V431H412V529Z" />
          <path d="M398 431L407 417L416 431Z" />
        </g>
        <path d="M327 531V495Q327 481 340 475Q353 481 353 495V531Z" fill="#efd1a3" />
        <path
          d="M220 219L223 226L230 229L223 232L220 239L217 232L210 229L217 226Z"
          fill="#efe4c9"
        />
        <circle cx="402" cy="221" r="2" fill="#fff0d5" />
        <circle cx="440" cy="279" r="1.5" fill="#fff0d5" />
      </g>
      <path
        d="M170 550V300C170 218 255 178 340 112C425 178 510 218 510 300V550Z"
        stroke="#eed6af"
        strokeWidth="2"
      />
      <path d="M149 574H531M167 585H513" stroke="#c7ab87" strokeOpacity=".5" />
      <g className="fajr-art-star" stroke="#ecd0a0" strokeWidth="1.5">
        <path d="M545 143L551 157L565 163L551 169L545 183L539 169L525 163L539 157Z" />
        <path d="M118 429L122 439L132 443L122 447L118 457L114 447L104 443L114 439Z" />
      </g>
    </svg>
  );
}

export function fajrBadgeSvg(badgeId) {
  const badge = FAJR_BADGES.find((item) => item.id === badgeId);
  if (!badge) return '';
  const icons = {
    sun: '<circle cx="300" cy="253" r="48"/><path d="M300 177v-21m0 193v-20m-76-76h-21m193 0h-20m-130-54-15-15m138 138-15-15m-108 0-15 15m138-138-15 15"/>',
    book: '<path d="M300 317c-35-28-68-31-94-25V188c33-7 65 1 94 25 29-24 61-32 94-25v104c-26-6-59-3-94 25Zm0-104v104M229 220c17-1 33 3 48 12m-48 17c17-1 33 3 48 12m47-29c15-9 31-13 48-12m-48 41c15-9 31-13 48-12"/>',
    star: '<path d="m300 164 29 51 58-5-23 53 23 54-58-5-29 50-29-50-58 5 23-54-23-53 58 5Z"/><path d="m275 264 18 19 34-40"/>',
    arch: '<path d="M224 326V244c0-38 39-57 76-87 37 30 76 49 76 87v82H224Z"/><path d="M245 326v-80c0-24 28-41 55-62 27 21 55 38 55 62v80M269 292l20 20 43-50"/>',
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="800" viewBox="0 0 600 667"><rect width="600" height="667" rx="32" fill="#123943"/><circle cx="300" cy="265" r="174" fill="${badge.colour}" fill-opacity=".12"/><path d="M300 58 354 95 419 97 446 156 496 198 480 263 496 328 446 370 419 429 354 431 300 468 246 431 181 429 154 370 104 328 120 263 104 198 154 156 181 97 246 95Z" fill="#123943" stroke="${badge.colour}" stroke-width="3"/><circle cx="300" cy="263" r="139" stroke="${badge.colour}" stroke-opacity=".35" stroke-dasharray="2 10" fill="none"/><g stroke="${badge.colour}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none">${icons[badge.kind]}</g><text x="300" y="511" text-anchor="middle" fill="#fff8ec" font-family="Georgia,serif" font-size="40">${badge.title}</text><text x="300" y="551" text-anchor="middle" fill="${badge.colour}" font-family="Arial,sans-serif" font-size="20">${badge.caption}</text><path d="M232 578h136" stroke="#8dabae" stroke-opacity=".5"/><text x="300" y="611" text-anchor="middle" fill="#c6d7d8" font-family="Arial,sans-serif" font-size="15" letter-spacing="2">JIC · ${FAJR_CLUB_NAME.toUpperCase()}</text><text x="300" y="636" text-anchor="middle" fill="#a9c4c6" font-family="Arial,sans-serif" font-size="12">A personal learning journey</text></svg>`;
}

export function BadgeArt({ id, className = '' }) {
  const badge = FAJR_BADGES.find((item) => item.id === id);
  return (
    <img
      className={`fajr-badge-art ${className}`}
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(fajrBadgeSvg(id))}`}
      alt={`${badge?.title || FAJR_CLUB_NAME} badge`}
      width="360"
      height="400"
      loading="lazy"
    />
  );
}

export function downloadFajrBadge(id) {
  const svg = fajrBadgeSvg(id);
  if (!svg) return;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `jic-rijal-ul-fajir-${id}.svg`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function shareFajrBadge(id) {
  const badge = FAJR_BADGES.find((item) => item.id === id);
  if (!badge) return '';
  if (navigator.share && navigator.canShare) {
    const img = new Image();
    const svgUrl = URL.createObjectURL(new Blob([fajrBadgeSvg(id)], { type: 'image/svg+xml' }));
    try {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = svgUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 800;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const file = new File([blob], `jic-rijal-ul-fajir-${id}.png`, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ title: `${badge.title} · JIC ${FAJR_CLUB_NAME}`, files: [file] });
          return 'Badge shared.';
        }
      }
    } catch (error) {
      if (error?.name === 'AbortError') return '';
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  }
  downloadFajrBadge(id);
  return 'Your badge has downloaded. You can share the image with family and friends.';
}
