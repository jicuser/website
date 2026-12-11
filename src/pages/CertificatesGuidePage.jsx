import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, ShieldCheck } from 'lucide-react';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { CERTIFICATES_ENABLED, CERTIFICATE_KINDS } from '@/lib/certificates';
import { JourneySteps } from '@/components/services/ServiceJourney';
import BuiltInForm from '@/components/sections/BuiltInForm';
import '@/styles/services.css';

const descriptions = {
  nikah: 'A record of your Nikah ceremony.',
  shahadah: 'A record of your Shahadah at the centre.',
  course: 'A record of completion confirmed by your course team.',
  ijazah: 'An authorisation confirmed by the relevant teacher.',
};
export default function CertificatesGuidePage() {
  return (
    <div className="service-page">
      <section className="service-hero">
        <div className="service-hero-copy">
          <h1>JIC certificates</h1>
          <p>Request a record of your Nikah, Shahadah or completed learning.</p>
          <div className="service-actions">
            {CERTIFICATES_ENABLED ? (
              <Link to="/account/certificates" className="service-button is-primary">
                My certificates <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ) : (
              <a href="#certificate-help" className="service-button is-primary">
                Request a certificate <ArrowRight size={18} aria-hidden="true" />
              </a>
            )}
            <a href="#certificate-types" className="service-text-link">
              Certificate types
            </a>
          </div>
        </div>
        <div className="certificate-guide-visual">
          <JicTopicIcon topic="certificates" size={120} variant="arch" aria-hidden="true" />
          <strong>JIC certificates</strong>
          <span>
            <ShieldCheck size={17} aria-hidden="true" /> Issued by Jamatia Islamic Centre
          </span>
        </div>
      </section>
      <section className="service-section">
        <h2>Request process</h2>
        <JourneySteps
          steps={[
            [
              'Prepare your details',
              'Provide the names, certificate type and event or completion date.',
            ],
            ['Office review', 'The office checks the source record before issuing a certificate.'],
            ['View, keep & verify', 'The office will confirm how to receive your certificate.'],
          ]}
        />
      </section>
      <section id="certificate-types" className="service-section">
        <h2>Which certificate do you need?</h2>
        <p>
          {CERTIFICATES_ENABLED
            ? 'Choose a type to start your request. You will be asked to sign in.'
            : 'Ask the office about these records using the form below. The team will confirm which certificates can be issued.'}
        </p>
        <div className="service-directory certificate-type-grid">
          {CERTIFICATE_KINDS.map(([kind, name]) => (
            <Link
              to={
                CERTIFICATES_ENABLED ? `/account/certificates?request=${kind}` : '#certificate-help'
              }
              key={kind}
              onClick={
                !CERTIFICATES_ENABLED
                  ? () =>
                      document
                        .getElementById('certificate-help')
                        ?.scrollIntoView({ behavior: 'smooth' })
                  : undefined
              }
            >
              <Award size={25} aria-hidden="true" />
              <h3>{name}</h3>
              <p>{descriptions[kind]}</p>
              <span>
                {CERTIFICATES_ENABLED ? 'Start request' : 'Ask the office'}{' '}
                <ArrowRight size={16} aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>
      <section className="service-detail-grid">
        <div className="service-checklist">
          <h2>What a verification link shows</h2>
          <p>
            The full online certificate is available through your account. The verification link
            shows the reference, type, issuer, issue date and whether the record is valid. It does
            not show your name or the full wording.
          </p>
        </div>
        <div className="service-faq">
          <h2>Before you request</h2>
          <details>
            <summary>What if a name or date needs correcting?</summary>
            <p>
              Contact the office with the certificate reference and the correction needed. Issued
              records are retained; the office can review a replacement.
            </p>
          </details>
          <details>
            <summary>Can I request a certificate for someone else?</summary>
            <p>
              Speak to the office about the person’s record and the access needed. Family access to
              learning records does not automatically give access to their certificates.
            </p>
          </details>
          <details>
            <summary>What if I do not have an account?</summary>
            <p>
              You can <Link to="/account/request">request a JIC account</Link> or ask the office
              below. Access is checked before private records are available.
            </p>
          </details>
        </div>
      </section>
      <section className="service-enquiry" id="certificate-help">
        <div>
          <h2>Ask about a certificate</h2>
          <p>
            Tell the office which record you need help with. Include an existing certificate
            reference if you have one.
          </p>
        </div>
        <div className="service-enquiry-form">
          <BuiltInForm slug="certificate-request" />
        </div>
      </section>
    </div>
  );
}
