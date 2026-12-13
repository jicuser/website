import React, { lazy, Suspense } from 'react';
import { Helmet } from 'react-helmet';
import { useLocation } from 'react-router-dom';
import { pageMetadata } from '@/lib/pageMetadata';

const PageStructuredData = lazy(() => import('./PageStructuredData'));

export default function PageMetadata(overrides) {
  const { pathname } = useLocation();
  const meta = pageMetadata(pathname, overrides);
  return (
    <>
      <Helmet>
        <title>{meta.title}</title>
        <meta name="description" content={meta.description} />
        <meta
          name="robots"
          content={meta.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}
        />
        <link rel="canonical" href={meta.url} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="Jamatia Islamic Centre" />
        <meta property="og:locale" content="en_GB" />
        <meta property="og:title" content={meta.title} />
        <meta property="og:description" content={meta.description} />
        <meta property="og:url" content={meta.url} />
        <meta property="og:image" content={meta.image} />
        {meta.imageType && <meta property="og:image:type" content={meta.imageType} />}
        {meta.imageWidth && <meta property="og:image:width" content={meta.imageWidth} />}
        {meta.imageHeight && <meta property="og:image:height" content={meta.imageHeight} />}
        <meta property="og:image:alt" content={meta.imageAlt} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={meta.title} />
        <meta name="twitter:description" content={meta.description} />
        <meta name="twitter:image" content={meta.image} />
      </Helmet>
      {!meta.noindex &&
        (meta.path === '/' ||
          meta.path === '/contact' ||
          meta.path.startsWith('/prayer-times')) && (
          <Suspense fallback={null}>
            <PageStructuredData meta={meta} />
          </Suspense>
        )}
    </>
  );
}
