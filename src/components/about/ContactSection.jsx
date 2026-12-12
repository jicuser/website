import React, { lazy } from 'react';
import { ExternalLink, Mail, Phone } from 'lucide-react';
import WhatsAppIcon from '@/components/icons/WhatsAppIcon';
import useCommunityLink from '@/hooks/useCommunityLink';
import AboutDetails from './AboutDetails';
import { SITE } from '@/content/site';

const ContactForm = lazy(() => import('@/components/sections/contact/ContactForm'));
const MapSection = lazy(() => import('@/components/sections/contact/MapSection'));

export default function ContactSection() {
  const whatsapp = useCommunityLink();
  const query = encodeURIComponent(`${SITE.name}, ${SITE.address.line1}, ${SITE.address.line2}`);
  return (
    <>
      <div className="about-section-intro">
        <h2>Visit & contact</h2>
      </div>
      <div className="about-visit-details">
        <address>
          {SITE.address.line1}
          <br />
          {SITE.address.line2}
        </address>
        <div className="about-visit-links">
          <a href={`tel:${SITE.phone.replace(/\s+/g, '')}`}>
            <Phone size={17} aria-hidden="true" />
            {SITE.phone}
          </a>
          <a href={`mailto:${SITE.email}`}>
            <Mail size={17} aria-hidden="true" />
            {SITE.email}
          </a>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${query}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Directions <ExternalLink size={15} aria-hidden="true" />
          </a>
          <a href={whatsapp}>
            <WhatsAppIcon size={17} aria-hidden="true" />
            Join WhatsApp Community
          </a>
        </div>
      </div>
      <div className="about-visit-actions">
        <AboutDetails label="Send an enquiry" anchors={['contact']}>
          <ContactForm showContactLinks={false} />
        </AboutDetails>
        <AboutDetails label="Show map" anchors={['map']}>
          <MapSection compact />
        </AboutDetails>
      </div>
    </>
  );
}
