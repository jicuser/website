begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Add missing public enquiries to the existing versioned form engine.
-- Existing slugs, questions, closures, published versions and staff are never overwritten.
-- Only the current active owner receives the initial assignments, including Imam enquiries.
do $seed$
declare
  owner_id uuid;
  target uuid;
  item jsonb;
begin
  select id into owner_id from public.profiles
  where is_active and is_owner order by id limit 1;
  if owner_id is null then
    raise exception 'An active owner is required to receive the new service enquiries';
  end if;

  for item in select value from jsonb_array_elements($forms$
[
  {
    "slug": "volunteer-enquiry",
    "title": "Volunteer enquiry",
    "description": "Tell us how you would like to help at JIC. An adult or parent/guardian should send this enquiry. The team will discuss suitable roles and arrangements before confirming anything.",
    "task_title": "Follow up volunteer enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name (adult or parent/guardian)",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "contact_type",
          "label": "Who is this enquiry for?",
          "type": "select",
          "required": true,
          "options": [
            "For myself (18 or over)",
            "As a parent or guardian"
          ]
        },
        {
          "id": "age_band",
          "label": "Young person’s age group",
          "type": "select",
          "required": true,
          "options": [
            "Under 11",
            "11–15",
            "16–17"
          ],
          "show_when": {
            "field": "contact_type",
            "operator": "equals",
            "value": "As a parent or guardian"
          }
        },
        {
          "id": "interests",
          "label": "What would you like to help with?",
          "type": "multiselect",
          "required": true,
          "options": [
            "Children’s breakfast",
            "Events and hospitality",
            "Meal preparation or serving",
            "Building and practical help",
            "Website, design or media",
            "Classes and youth activities",
            "Other"
          ]
        },
        {
          "id": "skills",
          "label": "Skills or experience (optional)",
          "type": "textarea",
          "required": false,
          "help": "A short summary is enough. Do not upload certificates or identity documents."
        },
        {
          "id": "availability",
          "label": "When are you usually available?",
          "type": "text",
          "required": true
        }
      ]
    }
  },
  {
    "slug": "fajr-club-registration",
    "title": "Rijal ul Fajir family enquiry",
    "description": "A parent or guardian can enquire about attending the announced holiday Fajr sessions with their children. JIC will confirm dates, places and breakfast arrangements. This does not confirm a place. Please do not include medical details or documents.",
    "task_title": "Follow up Rijal ul Fajir family enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "parent_name",
          "label": "Parent or guardian name",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "children",
          "label": "How many children would attend?",
          "type": "number",
          "required": true,
          "minimum": 1,
          "maximum": 10,
          "integer": true
        },
        {
          "id": "age_bands",
          "label": "Children’s age groups",
          "type": "multiselect",
          "required": true,
          "options": [
            "Under 5",
            "5–7",
            "8–10",
            "11–13",
            "14–17"
          ]
        },
        {
          "id": "preferred_dates",
          "label": "Which announced dates or school holiday?",
          "type": "text",
          "required": true,
          "help": "Use the dates shown on the Rijal ul Fajir page, or say which school holiday interests you."
        },
        {
          "id": "adult_stays",
          "label": "I am the parent or guardian and an accompanying adult will stay with the children throughout.",
          "type": "checkbox",
          "required": true
        }
      ]
    }
  },
  {
    "slug": "fajr-breakfast-support",
    "title": "Support the children’s breakfast",
    "description": "Offer a small donation, food or practical help for the Rijal ul Fajir children’s breakfast. The team will agree arrangements with you. Sending this offer does not take or confirm a payment.",
    "task_title": "Follow up children’s breakfast offer",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name (adult or parent/guardian)",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "offer_kind",
          "label": "How would you like to help?",
          "type": "select",
          "required": true,
          "options": [
            "Money",
            "Food",
            "Practical help"
          ]
        },
        {
          "id": "donation_amount",
          "label": "Amount you would like to offer (£, optional)",
          "type": "number",
          "required": false,
          "minimum": 1,
          "maximum": 100000,
          "show_when": {
            "field": "offer_kind",
            "operator": "equals",
            "value": "Money"
          }
        },
        {
          "id": "details",
          "label": "What would you like to offer?",
          "type": "textarea",
          "required": true,
          "help": "For food, briefly describe the items. The team will confirm suitability and delivery arrangements."
        },
        {
          "id": "availability",
          "label": "Suitable dates or availability (optional)",
          "type": "text",
          "required": false
        },
        {
          "id": "offer_only",
          "label": "I understand this is an offer and no payment will be taken through this form.",
          "type": "checkbox",
          "required": true
        }
      ]
    }
  },
  {
    "slug": "youth-enquiry",
    "title": "Youth activity enquiry",
    "description": "Ask about youth activities or future sessions. An adult or parent/guardian should provide their contact details. This is an enquiry, not a place booking or permission for a trip.",
    "task_title": "Follow up youth activity enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name (adult or parent/guardian)",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "contact_type",
          "label": "Who is this enquiry for?",
          "type": "select",
          "required": true,
          "options": [
            "For myself (18 or over)",
            "As a parent or guardian"
          ]
        },
        {
          "id": "age_band",
          "label": "Young person’s age group",
          "type": "select",
          "required": true,
          "options": [
            "Under 11",
            "11–15",
            "16–17"
          ],
          "show_when": {
            "field": "contact_type",
            "operator": "equals",
            "value": "As a parent or guardian"
          }
        },
        {
          "id": "activity",
          "label": "Which activity interests you?",
          "type": "text",
          "required": true
        },
        {
          "id": "availability",
          "label": "Preferred days or times (optional)",
          "type": "text",
          "required": false
        },
        {
          "id": "message",
          "label": "Anything else you would like to ask? (optional)",
          "type": "textarea",
          "required": false,
          "help": "Keep this brief. Do not include medical or other sensitive personal information."
        }
      ]
    }
  },
  {
    "slug": "class-interest",
    "title": "Class or course enquiry",
    "description": "Tell us which class or subject interests you and when you could attend. An adult or parent/guardian should provide contact details. JIC will confirm availability and any enrolment steps; this does not reserve a place or request payment.",
    "task_title": "Follow up class or course enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name (adult or parent/guardian)",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "contact_type",
          "label": "Who is this enquiry for?",
          "type": "select",
          "required": true,
          "options": [
            "For myself (18 or over)",
            "As a parent or guardian"
          ]
        },
        {
          "id": "age_band",
          "label": "Young person’s age group",
          "type": "select",
          "required": true,
          "options": [
            "Under 11",
            "11–15",
            "16–17"
          ],
          "show_when": {
            "field": "contact_type",
            "operator": "equals",
            "value": "As a parent or guardian"
          }
        },
        {
          "id": "course_interest",
          "label": "Which class or subject interests you?",
          "type": "text",
          "required": true
        },
        {
          "id": "experience",
          "label": "Your current level (optional)",
          "type": "select",
          "required": false,
          "options": [
            "New to the subject",
            "Some experience",
            "More experienced",
            "Not sure"
          ]
        },
        {
          "id": "availability",
          "label": "When could you usually attend?",
          "type": "text",
          "required": true
        }
      ]
    }
  },
  {
    "slug": "imam-enquiry",
    "title": "Ask to speak to an Imam",
    "description": "Request a conversation or ask a brief religious question. Designated centre staff will read this enquiry and arrange the next step where possible. Keep private details for your conversation; this form does not confirm an appointment.",
    "task_title": "Review request to speak to an Imam",
    "due_hours": 24,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name (adult or parent/guardian)",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "topic",
          "label": "What is your enquiry about?",
          "type": "select",
          "required": true,
          "options": [
            "Religious question",
            "Request to speak to an Imam",
            "Family or community matter",
            "Visit or appointment",
            "Other"
          ]
        },
        {
          "id": "safe_contact",
          "label": "How is it safe for us to contact you?",
          "type": "select",
          "required": true,
          "options": [
            "Phone call",
            "Text message"
          ]
        },
        {
          "id": "contact_time",
          "label": "Suitable time to contact you (optional)",
          "type": "text",
          "required": false
        },
        {
          "id": "message",
          "label": "Brief question or topic (optional)",
          "type": "textarea",
          "required": false,
          "help": "Please leave private or sensitive details for your conversation with the Imam."
        }
      ]
    }
  },
  {
    "slug": "skills-careers-enquiry",
    "title": "Skills and careers enquiry",
    "description": "Ask about skills, training or careers support that may be available. JIC will confirm what support can be offered. Give a short outline; a CV, identity documents or detailed personal history are not needed.",
    "task_title": "Follow up skills and careers enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name (adult or parent/guardian)",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "topic",
          "label": "What would you like help with?",
          "type": "select",
          "required": true,
          "options": [
            "Careers advice",
            "CV or application help",
            "Training or apprenticeships",
            "Interview preparation",
            "Other"
          ]
        },
        {
          "id": "question",
          "label": "Briefly tell us what you would like to ask.",
          "type": "textarea",
          "required": true
        },
        {
          "id": "availability",
          "label": "When could we contact you? (optional)",
          "type": "text",
          "required": false
        }
      ]
    }
  },
  {
    "slug": "certificate-request",
    "title": "Certificate help request",
    "description": "Ask about a Nikah, Shahadah, course completion or Ijazah certificate, including a replacement, correction or record check. The team will review its records and confirm what it can provide. Sending this request does not issue or verify a certificate. Please do not attach identity documents.",
    "task_title": "Review certificate help request",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name (adult or parent/guardian)",
          "type": "text",
          "required": true
        },
        {
          "id": "phone",
          "label": "Phone number",
          "type": "phone",
          "required": true
        },
        {
          "id": "email",
          "label": "Email address (optional)",
          "type": "email",
          "required": false
        },
        {
          "id": "certificate_kind",
          "label": "Which certificate is this about?",
          "type": "select",
          "required": true,
          "options": [
            "Nikah",
            "Shahadah",
            "Course completion",
            "Ijazah",
            "Other / not sure"
          ]
        },
        {
          "id": "help_type",
          "label": "What do you need?",
          "type": "select",
          "required": true,
          "options": [
            "New or missing record",
            "Replacement",
            "Correction",
            "Question"
          ]
        },
        {
          "id": "certificate_name",
          "label": "Name used on the course or certificate",
          "type": "text",
          "required": true
        },
        {
          "id": "course_reference",
          "label": "Certificate reference or course name (optional)",
          "type": "text",
          "required": false
        },
        {
          "id": "course_date",
          "label": "Ceremony or course date (optional)",
          "type": "date",
          "required": false
        },
        {
          "id": "message",
          "label": "What would you like us to check or change?",
          "type": "textarea",
          "required": true
        }
      ]
    }
  }
]
$forms$::jsonb)
  loop
    if exists(select 1 from public.custom_forms where slug = item->>'slug') then
      continue;
    end if;
    perform private.validate_custom_schema(item->'schema');
    insert into public.custom_forms(
      slug, title, description, schema, published_version, enabled,
      task_title, due_hours, created_by
    ) values (
      item->>'slug', item->>'title', item->>'description', item->'schema', 1, true,
      item->>'task_title', (item->>'due_hours')::integer, owner_id
    ) returning id into target;
    insert into public.custom_form_versions(
      form_id, version, title, description, schema, published_by
    ) values (target, 1, item->>'title', item->>'description', item->'schema', owner_id);
    insert into public.custom_form_staff(form_id, user_id, role)
    values (target, owner_id, 'manager'), (target, owner_id, 'responsible');
  end loop;
end $seed$;

-- Published course pages without their own form can use the shared course enquiry.
-- Keep registration wording, page content, drafts, worship pages and existing links intact.
-- A form an administrator previously closed or left unrouted is not attached by this seed.
update public.site_pages p
set form_id = f.id, updated_at = now()
from public.custom_forms f
where f.slug = 'class-interest'
  and f.enabled and f.published_version is not null
  and exists (
    select 1 from public.custom_form_staff s
    where s.form_id = f.id and s.role = 'responsible'
      and private.staff_custom_form(f.id, s.user_id)
  )
  and p.form_id is null and p.published
  and (
    p.placement = '/education/courses'
    or (p.placement = '/youth/classes-skills' and p.registration = 'interest')
  );

commit;
