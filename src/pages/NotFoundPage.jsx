import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import PageHeading from '@/components/PageHeading';

export default function NotFoundPage() {
  return (
    <section className="page-transition mx-auto w-full max-w-3xl px-4 py-8">
      <div className="flex justify-center" aria-hidden="true">
        <JicTopicIcon topic="worship" size={88} variant="arch" />
      </div>
      <PageHeading title="Page not found" />
      <p className="mb-6 text-muted-foreground">Check the address or search for another page.</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link to="/search">Search JIC</Link>
        </Button>
        <Button asChild variant="outline">
          <Link to="/">Home</Link>
        </Button>
      </div>
    </section>
  );
}
