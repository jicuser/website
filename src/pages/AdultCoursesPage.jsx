import React from 'react';
import { Link } from 'react-router-dom';
import PageHeading from '@/components/PageHeading';
import { usePublishedPages, usePublishedPagesStatus } from '@/context/PublishedPagesContext';

export default function AdultCoursesPage() {
  const courses = usePublishedPages().filter((page) => page.placement === '/education/courses');
  const { loading, error } = usePublishedPagesStatus();
  return (
    <section>
      <PageHeading title="Adult Classes" eyebrow="Learning at JIC">
        Open a course for its dates, details and registration options.
      </PageHeading>
      {!courses.length && (
        <div className="mx-auto max-w-5xl px-4 pb-6">
          <p role={error ? 'alert' : 'status'}>
            {loading
              ? 'Loading classes…'
              : error
                ? 'Class details could not be loaded.'
                : 'No adult classes are currently listed here.'}
          </p>
          {!loading && (
            <p className="mt-2">
              Looking for children’s classes? <Link to="/madrassah">Visit the Madrassah</Link>.
            </p>
          )}
        </div>
      )}
      <div className="mx-auto max-w-5xl px-4 pb-6">
        <section className="rounded-2xl border border-border bg-card/80 p-4 sm:p-5">
          <h2 className="text-xl font-semibold">Looking for a class?</h2>
          <p className="mt-2 mb-4 text-muted-foreground">
            Tell us what you would like to learn and when you could attend. The team will contact
            you about availability. This does not reserve a place.
          </p>
          <Link className="jic-button" to="/forms/class-interest">
            Register class interest
          </Link>
        </section>
      </div>
    </section>
  );
}
