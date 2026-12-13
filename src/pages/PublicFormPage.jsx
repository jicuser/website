import HumanCheck from '@/components/HumanCheck';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import PageMetadata from '@/components/shell/PageMetadata';
import { useAuth } from '@/context/AuthContext';
import { useRegisterProgrammeJourney } from '@/context/ProgrammeJourneyContext';
import { supabase } from '@/lib/supabaseClient';
import { formAction, visibleAnswers, visibleFields } from '@/lib/customForms';
import { programmeForForm, programmeSlugFromSearch } from '@/lib/programmeJourney';
import { serviceEnquiry, hallFormPrefill } from '@/lib/serviceEnquiries';
import { donationFormPrefill } from '@/lib/donationEnquiries';
import {
  bookingDate,
  donationPurpose,
  donationReceiptDetails,
  unchangedReceiptContext,
} from '@/lib/publicFormJourney';
import { fullDate } from '@/lib/bookingCalendar';
import { pageTopic } from '@/lib/pageTopics';
import JicTopicIcon from '@/components/icons/JicTopicIcon';
import { checked } from '@/components/workspace/shared';
import { SITE } from '@/content/site';
import SmartForm from '@/components/workspace/SmartForm';
import { BOOKING_LABELS, bookingQuestions, bookingPayload } from '@/features/nikah/booking';
import {
  validateAnswers,
  validateUpload,
} from '../../supabase/functions/custom-forms/validation.mjs';
import '@/styles/workspace.css';
import '@/styles/custom-forms.css';
import '@/styles/programme-pages.css';

export default function PublicFormPage() {
  const { slug } = useParams();
  const auth = useAuth();
  if (auth.loading && !auth.user)
    return (
      <div className="community-workspace public-custom-form">
        <p role="status">Loading questions…</p>
      </div>
    );
  return <PublicForm key={`${slug}:${auth.user?.id || 'anonymous'}`} slug={slug} />;
}

export function EmbeddedPublicForm({
  slug,
  subject = '',
  title,
  headingLevel = 2,
  initialAnswers = {},
  bookingType,
}) {
  const auth = useAuth();
  if (auth.loading && !auth.user) return <p role="status">Loading questions…</p>;
  return (
    <PublicForm
      key={`${slug}:${subject}:${auth.user?.id || 'anonymous'}`}
      slug={slug}
      embedded
      subject={subject}
      titleOverride={title}
      headingLevel={headingLevel}
      initialAnswers={initialAnswers}
      bookingType={bookingType}
    />
  );
}

function PublicForm({
  slug,
  embedded = false,
  subject = '',
  titleOverride,
  headingLevel = 2,
  initialAnswers = {},
  bookingType,
}) {
  const auth = useAuth();
  const { search } = useLocation();
  const requestedProgramme = programmeSlugFromSearch(search);
  const journeyKey = `${slug}:${requestedProgramme || ''}`;
  const [programmeState, setProgrammeState] = useState(null);
  const programme = programmeState?.key === journeyKey ? programmeState.programme : null;
  useRegisterProgrammeJourney(programme);
  const [form, setForm] = useState(null);
  const [managedForm, setManagedForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const service = serviceEnquiry(slug);
  const [answers, setAnswers] = useState(() => ({
    ...hallFormPrefill(slug, search),
    ...donationFormPrefill(slug, search),
    ...initialAnswers,
  }));
  const [uploads, setUploads] = useState({});
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const submittedContext = useRef(undefined);
  const receiptHeading = useRef(null);
  const attempt = useRef(crypto.randomUUID());
  const protection = useRef(null);
  const mounted = useRef(true);
  const activeUploads = useRef(new Map());
  const FormHeading = embedded && headingLevel !== 1 ? 'h2' : 'h1';
  const booking =
    (slug === 'nikah-enquiry' && ['nikah', 'both'].includes(bookingType)) ||
    (slug === 'hall-booking' && bookingType === 'hall')
      ? bookingType
      : undefined;
  const questions = bookingQuestions(form?.schema.fields || [], booking);
  const preferredDate = bookingDate(slug, questions.fields, answers);
  const givingPurpose = donationPurpose(service, form?.title);
  useEffect(() => {
    if (receipt) receiptHeading.current?.focus();
  }, [receipt]);
  useEffect(() => {
    if (
      slug !== 'class-interest' ||
      !programme?.title ||
      !form?.schema.fields.some((field) => field.id === 'course_interest' && field.type === 'text')
    )
      return;
    setAnswers((current) =>
      current.course_interest
        ? current
        : {
            ...current,
            course_interest: programme.title,
          },
    );
  }, [slug, programme?.title, form]);
  useEffect(() => {
    setManagedForm(null);
    if (!auth.user) return undefined;
    const controller = new AbortController();
    supabase
      .rpc('admin_forms_overview')
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (!controller.signal.aborted && !error && Array.isArray(data))
          setManagedForm(data.find((item) => item.slug === slug && item.can_manage) || null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [auth.user?.id, slug]);
  useEffect(() => {
    if (!requestedProgramme) return undefined;
    const controller = new AbortController();
    supabase
      .rpc('get_site_page', { p_slug: requestedProgramme })
      .abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (!controller.signal.aborted)
          setProgrammeState({
            key: journeyKey,
            programme: error ? null : programmeForForm(data, slug, requestedProgramme),
          });
      })
      .catch(() => {
        // Optional programme context must never prevent a direct form submission.
        if (!controller.signal.aborted) setProgrammeState({ key: journeyKey, programme: null });
      });
    return () => controller.abort();
  }, [journeyKey, requestedProgramme, slug]);
  useEffect(() => {
    mounted.current = true;
    checked(supabase.rpc('get_public_form', { p_slug: slug }))
      .then((result) => {
        if (mounted.current) setForm(result);
      })
      .catch(() => {
        if (mounted.current)
          setError('This form could not be loaded. Please refresh or contact the centre.');
      })
      .finally(() => {
        if (mounted.current) setLoading(false);
      });
    return () => {
      mounted.current = false;
      activeUploads.current.clear();
    };
  }, [slug]);

  async function upload(field, file) {
    activeUploads.current.delete(field.id);
    setAnswers((current) => {
      const next = { ...current };
      delete next[field.id];
      return next;
    });
    if (!file) {
      setUploads((current) => ({ ...current, [field.id]: undefined }));
      return;
    }
    const operation = crypto.randomUUID();
    activeUploads.current.set(field.id, operation);
    const isCurrent = () => mounted.current && activeUploads.current.get(field.id) === operation;
    setUploads((current) => ({ ...current, [field.id]: { name: file.name, busy: true } }));
    try {
      const mime = file.type === 'application/x-zip-compressed' ? 'application/zip' : file.type;
      validateUpload(field, { file_name: file.name, mime_type: mime, size_bytes: file.size });
      const prepared = await formAction(supabase, {
        action: 'upload_prepare',
        slug,
        version: form.version,
        field_id: field.id,
        idempotency_key: attempt.current,
        file_name: file.name,
        mime_type: mime,
        size_bytes: file.size,
      });
      if (!isCurrent()) return;
      await checked(
        supabase.storage
          .from('form-attachments')
          .uploadToSignedUrl(prepared.path, prepared.token, file, { contentType: mime }),
      );
      await formAction(supabase, {
        action: 'upload_finish',
        upload_id: prepared.upload_id,
        upload_token: prepared.upload_token,
      });
      if (!isCurrent()) return;
      setAnswers((current) => ({ ...current, [field.id]: prepared.upload_id }));
      setUploads((current) => ({
        ...current,
        [field.id]: {
          name: file.name,
          busy: false,
          id: prepared.upload_id,
          upload_token: prepared.upload_token,
        },
      }));
    } catch (failure) {
      if (isCurrent())
        setUploads((current) => ({
          ...current,
          [field.id]: { name: '', busy: false, error: failure.message },
        }));
    }
  }

  function updateAnswers(next) {
    const visible = new Set(visibleFields(questions.fields, next).map((field) => field.id));
    // A changed branch must also invalidate an upload that is still in flight.
    for (const id of activeUploads.current.keys())
      if (!visible.has(id)) activeUploads.current.delete(id);
    setUploads((current) =>
      Object.fromEntries(Object.entries(current).filter(([id]) => visible.has(id))),
    );
    setAnswers(next);
    setError('');
  }

  return (
    <div className={`community-workspace public-custom-form${embedded ? ' is-embedded' : ''}`}>
      {!embedded && form?.title && (
        <PageMetadata title={form.title} description={form.description} noindex={false} />
      )}
      <div className="workspace-wrap">
        {managedForm && (
          <nav className="custom-form-staff-tools" aria-label="Staff form controls">
            <span>Staff controls</span>
            <Link
              className="workspace-button"
              to={`/admin?section=forms&form=${managedForm.id}&edit=1`}
            >
              Edit this form
            </Link>
            <Link
              className="workspace-button"
              to={`/admin?section=forms&form=${managedForm.id}&tab=responses`}
            >
              Responses
            </Link>
          </nav>
        )}
        {programme && !receipt && (
          <p>
            <Link to={programme.to}>← Back to {programme.title}</Link>
          </p>
        )}
        {service && !embedded && !programme && !receipt && (
          <p>
            <Link to={service.page}>← Back to {service.pageName}</Link>
          </p>
        )}
        {loading ? (
          <p role="status">Loading questions…</p>
        ) : receipt ? (
          <div className="workspace-card">
            <FormHeading ref={receiptHeading} tabIndex={-1}>
              Thank you
            </FormHeading>
            <p>
              {service
                ? 'Your enquiry has been received. The team will contact you.'
                : 'Your response has been received.'}
            </p>
            {['nikah-enquiry', 'hall-booking', 'funeral-enquiry'].includes(slug) && (
              <p>This does not confirm a booking or date.</p>
            )}
            {receipt.context?.length > 0 && (
              <dl className="public-form-receipt-details">
                {receipt.context.map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      {label === 'Preferred date' ? (
                        <time dateTime={value}>{fullDate(value)}</time>
                      ) : (
                        value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            {receipt.context === null && (
              <p>
                Use your reference to check the details with the team if you changed them while
                retrying.
              </p>
            )}
            {service?.receiptNote && <p>{service.receiptNote}</p>}
            <p className="workspace-meta">Reference: {receipt.id}</p>
            {auth.user ? (
              <Link className="workspace-button" to="/contact">
                Contact the centre
              </Link>
            ) : (
              <p>Keep this reference for your records.</p>
            )}
            <p>
              <Link to={programme?.to || service?.page || '/'}>
                {programme || service
                  ? `Back to ${programme?.title || service.pageName}`
                  : 'Back to the website'}
              </Link>
            </p>
          </div>
        ) : form && booking && !questions.message ? (
          <div className="workspace-card">
            <p>Please contact the centre to arrange this booking.</p>
            <Link to="/contact">Contact the centre</Link>
          </div>
        ) : form ? (
          <SmartForm
            fields={questions.fields}
            answers={answers}
            onAnswersChange={updateAnswers}
            onFile={upload}
            uploads={uploads}
            busy={busy}
            reviewContext={
              booking && (
                <p>
                  <strong>Booking:</strong> {BOOKING_LABELS[booking]}
                </p>
              )
            }
            submitLabel={
              slug === 'contact-us'
                ? 'Send message'
                : service || slug === 'madrassah-enquiry'
                  ? 'Send enquiry'
                  : 'Send response'
            }
            onSubmit={async () => {
              if (busy || Object.values(uploads).some((item) => item?.busy)) return;
              setBusy(true);
              setError('');
              try {
                const entered = booking
                  ? bookingPayload(form.schema, answers, booking)
                  : visibleAnswers(form.schema.fields, answers);
                const contextField = form.schema.fields.find(
                  (field) => field.type === 'textarea' && typeof entered[field.id] === 'string',
                );
                if (subject && contextField)
                  entered[contextField.id] = `${subject}\n\n${entered[contextField.id]}`;
                const payload = validateAnswers(form.schema, entered);
                const selectedUploads = Object.entries(uploads)
                  .filter(([key, item]) => item?.id && payload[key] === item.id)
                  .map(([, item]) => ({ id: item.id, upload_token: item.upload_token }));
                const security = protection.current.proof();
                const date = bookingDate(slug, questions.fields, booking ? answers : payload);
                const context = givingPurpose
                  ? donationReceiptDetails(slug, givingPurpose, payload)
                  : [
                      ...(programme ? [['Programme', programme.title]] : []),
                      ...(date ? [['Preferred date', date]] : []),
                    ];
                submittedContext.current = unchangedReceiptContext(
                  submittedContext.current,
                  context,
                );
                const result = await formAction(supabase, {
                  action: 'submit',
                  security,
                  slug,
                  version: form.version,
                  answers: payload,
                  uploads: selectedUploads,
                  idempotency_key: attempt.current,
                });
                if (!result?.ok || !result.id)
                  throw new Error('Your response could not be confirmed. Please try again.');
                setReceipt({ id: result.id, context: submittedContext.current });
                setAnswers({});
                setUploads({});
              } catch (failure) {
                setError(failure.message);
              } finally {
                protection.current?.reset();
                setBusy(false);
              }
            }}
          >
            {!embedded && (
              <header className="public-form-topic-heading">
                {pageTopic(`/forms/${slug}`) && (
                  <JicTopicIcon topic={pageTopic(`/forms/${slug}`)} size={58} variant="arch" />
                )}
                <FormHeading>{titleOverride || form.title}</FormHeading>
              </header>
            )}
            {programme ? (
              <p className="public-form-context">
                <strong>Programme:</strong> {programme.title}
              </p>
            ) : preferredDate ? (
              <p className="public-form-context">
                <strong>Preferred date:</strong>{' '}
                <time dateTime={preferredDate}>{fullDate(preferredDate)}</time>
              </p>
            ) : givingPurpose ? (
              <p className="public-form-context">
                <strong>For:</strong> {givingPurpose}
              </p>
            ) : null}
            {!embedded && form.description && <p>{form.description}</p>}
            <p className="workspace-meta">
              <Link to="/privacy">How we use your information</Link>
            </p>
            <HumanCheck ref={protection} />
          </SmartForm>
        ) : (
          !error && (
            <div className="workspace-card">
              <h1>{service ? `${service.title} is currently closed` : 'Form unavailable'}</h1>
              <p>
                {service
                  ? 'You can still send a general message to the centre.'
                  : 'This form may have closed or its address may have changed.'}
              </p>
              <Link to="/contact">Contact the centre</Link>
            </div>
          )
        )}
        {error && (
          <p role="alert">
            {error}
            {form && ' Your answers are still here. You can try again.'}
            {slug === 'contact-us' && (
              <>
                {' '}
                <a href={`mailto:${SITE.email}?subject=Website%20enquiry`}>Open your email app</a>
                {form ? ' and enter only what you want to send.' : ' to contact the centre.'}
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
