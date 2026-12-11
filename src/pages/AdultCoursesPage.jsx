import React from 'react';
import { Link } from 'react-router-dom';
import PageHeading from '@/components/PageHeading';
import PageChoices from '@/components/PageChoices';
import { pageUrl } from '@/lib/pageContent';
import { usePublishedPages, usePublishedPagesStatus } from '@/context/PublishedPagesContext';

export default function AdultCoursesPage() {
  const courses = usePublishedPages().filter((page) => page.placement === '/education/courses');
  const { loading, error } = usePublishedPagesStatus();
  return (
    <section>
      <PageHeading title="Adult classes" />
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
              <Link to="/madrassah">Children’s classes</Link>
            </p>
          )}
        </div>
      )}
      {courses.length > 0 && (
        <PageChoices
          label="Adult classes"
          items={courses.map((course) => ({
            path: pageUrl(course),
            title: course.title,
            description: course.schedule || '',
          }))}
        />
      )}
      <details className="jic-details-section">
        <summary>Other class enquiries</summary>
        <div>
          <p>Tell us what you would like to learn and when you can attend.</p>
          <Link className="jic-button" to="/forms/class-interest">
            Register class interest
          </Link>
        </div>
      </details>
    </section>
  );
}
