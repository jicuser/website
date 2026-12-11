begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- An optional named enquiry is explicit. Existing "none" still means no form
-- button, and save_site_page continues to clear its link when staff choose none.
alter table public.site_pages drop constraint site_pages_registration_check;
alter table public.site_pages add constraint site_pages_registration_check
  check (registration in ('none', 'enquiry', 'interest', 'application', 'registration'));

-- Each existing programme receives its own questions and staff inbox.
-- Never change an administrator's dedicated form, an occupied slug, its
-- acceptance state or any historical response to the earlier general form.
do $seed$
declare
  owner_id uuid;
  target uuid;
  item jsonb;
  programme public.site_pages;
  previous_form public.custom_forms;
  may_accept boolean;
begin
  select id into owner_id from public.profiles
  where is_active and is_owner order by id limit 1;
  if owner_id is null then
    raise exception 'An active owner is required to receive programme enquiries';
  end if;

  for item in select value from jsonb_array_elements($programmes$
[
  {
    "page_slug": "fundamentals-of-arabic",
    "slug": "fundamentals-of-arabic-enquiry",
    "title": "Fundamentals of Arabic — Sarf and Nahw enquiry",
    "description": "Ask about the Fundamentals of Arabic — Sarf and Nahw course. Tell us a little about your Arabic learning so the team can advise you. This enquiry does not confirm a place or change the published course arrangements.",
    "task_title": "Reply to Fundamentals of Arabic — Sarf and Nahw enquiry",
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
            "Myself (18 or over)",
            "Parent or guardian"
          ]
        },
        {
          "id": "learner_age_group",
          "label": "Learner’s age group",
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
            "value": "Parent or guardian"
          }
        },
        {
          "id": "arabic_experience",
          "label": "What Arabic have you studied?",
          "type": "select",
          "required": true,
          "options": [
            "I am new to Arabic",
            "I can read Arabic script but have not studied grammar",
            "I have studied some Sarf or Nahw",
            "I would like help choosing a suitable level"
          ]
        },
        {
          "id": "learning_goal",
          "label": "What would you like to work towards? (optional)",
          "type": "text",
          "required": false
        },
        {
          "id": "attendance",
          "label": "Which attendance option suits you?",
          "type": "select",
          "required": true,
          "options": [
            "Can usually attend the advertised sessions",
            "Need to discuss the days or times",
            "Interested in a future intake"
          ]
        },
        {
          "id": "question",
          "label": "Your question (optional)",
          "type": "textarea",
          "required": false,
          "help": "A short question is enough. Please do not include medical information or identity documents."
        }
      ]
    }
  },
  {
    "page_slug": "seekers-gateway",
    "slug": "seekers-gateway-enquiry",
    "title": "The Seeker’s Gateway enquiry",
    "description": "Ask specifically about The Seeker’s Gateway programme. The team will explain availability, course arrangements and any enrolment steps. This form does not reserve a place or take payment.",
    "task_title": "Reply to The Seeker’s Gateway enquiry",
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
            "Myself (18 or over)",
            "Parent or guardian"
          ]
        },
        {
          "id": "learner_age_group",
          "label": "Learner’s age group",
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
            "value": "Parent or guardian"
          }
        },
        {
          "id": "request",
          "label": "What would you like to ask about?",
          "type": "select",
          "required": true,
          "options": [
            "Places in the current intake",
            "A future intake",
            "The subjects and course arrangements",
            "Other"
          ]
        },
        {
          "id": "previous_study",
          "label": "Previous Islamic or Arabic study (optional)",
          "type": "textarea",
          "required": false,
          "help": "A short outline is enough; certificates or documents are not needed."
        },
        {
          "id": "subjects",
          "label": "Subjects you would like to ask about (optional)",
          "type": "multiselect",
          "required": false,
          "options": [
            "The whole programme",
            "Arabic",
            "Fiqh",
            "Aqida",
            "Tajwid",
            "Sirah",
            "Tafsir",
            "Hadith",
            "Usul",
            "Logic and Apologetics"
          ]
        },
        {
          "id": "question",
          "label": "Your question (optional)",
          "type": "textarea",
          "required": false,
          "help": "A short question is enough. Please do not include medical information or identity documents."
        }
      ]
    }
  },
  {
    "page_slug": "youth-islamic-studies",
    "slug": "youth-islamic-studies-enquiry",
    "title": "Youth Islamic Studies enquiry",
    "description": "A parent or guardian can ask about Youth Islamic Studies for their child. Adult learners can enquire for themselves. The team confirms the appropriate age group, availability and enrolment arrangements. This enquiry does not confirm a place or request payment.",
    "task_title": "Reply to Youth Islamic Studies enquiry",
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
            "Myself (18 or over)",
            "Parent or guardian"
          ]
        },
        {
          "id": "learner_age_group",
          "label": "Learner’s age group",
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
            "value": "Parent or guardian"
          }
        },
        {
          "id": "learner_first_name",
          "label": "Learner’s first name",
          "type": "text",
          "required": true,
          "show_when": {
            "field": "contact_type",
            "operator": "equals",
            "value": "Parent or guardian"
          }
        },
        {
          "id": "previous_learning",
          "label": "Previous Qur’an or Islamic studies (optional)",
          "type": "select",
          "required": false,
          "options": [
            "New to structured classes",
            "Some Qur’an reading",
            "Previous Islamic studies classes",
            "Please advise on a suitable level"
          ]
        },
        {
          "id": "attendance",
          "label": "Which attendance option suits you?",
          "type": "select",
          "required": true,
          "options": [
            "Can usually attend the advertised sessions",
            "Need to discuss the days or times",
            "Interested in a future intake"
          ]
        },
        {
          "id": "guardian_contact",
          "label": "I am the learner’s parent or guardian and agree to be contacted about this enquiry.",
          "type": "checkbox",
          "required": true,
          "show_when": {
            "field": "contact_type",
            "operator": "equals",
            "value": "Parent or guardian"
          }
        },
        {
          "id": "question",
          "label": "Your question (optional)",
          "type": "textarea",
          "required": false,
          "help": "A short question is enough. Please do not include medical information or identity documents."
        }
      ]
    }
  },
  {
    "page_slug": "open-quran-circle",
    "slug": "open-quran-circle-enquiry",
    "title": "Open Qur’an Circle enquiry",
    "description": "Ask a question about the Open Qur’an Circle. The published circle is open to all; this optional enquiry is not a required registration or a place booking.",
    "task_title": "Reply to Open Qur’an Circle enquiry",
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
          "label": "What is your question about?",
          "type": "select",
          "required": true,
          "options": [
            "Joining the circle",
            "Reading or Tajwid support",
            "Bringing children",
            "Access or practical arrangements",
            "Other"
          ]
        },
        {
          "id": "reading_level",
          "label": "Your current reading level",
          "type": "select",
          "required": false,
          "options": [
            "New to reading Arabic",
            "Reading slowly or with help",
            "Reading confidently and improving Tajwid",
            "Not sure"
          ],
          "show_when": {
            "field": "topic",
            "operator": "equals",
            "value": "Reading or Tajwid support"
          }
        },
        {
          "id": "question",
          "label": "What would you like to ask?",
          "type": "textarea",
          "required": true
        }
      ]
    }
  },
  {
    "page_slug": "after-maghrib",
    "slug": "after-maghrib-enquiry",
    "title": "After Maghrib enquiry",
    "description": "Ask about the After Maghrib gatherings with Shaykh Muhammad Yaseen. Choose the session your question relates to. This is an optional enquiry; it does not introduce a registration requirement or confirm a booking.",
    "task_title": "Reply to After Maghrib enquiry",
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
          "id": "session",
          "label": "Which gathering is your question about?",
          "type": "select",
          "required": true,
          "options": [
            "Sirah",
            "Aqida",
            "Majlis of Dhikr",
            "The programme in general"
          ]
        },
        {
          "id": "question",
          "label": "What would you like to ask?",
          "type": "textarea",
          "required": true
        }
      ]
    }
  },
  {
    "page_slug": "adhan-iqamah-course",
    "slug": "adhan-iqamah-course-enquiry",
    "title": "Adhan & Iqamah Course enquiry",
    "description": "Ask about the Adhan & Iqamah Course, including whether a future course will be offered. The centre must confirm any dates and places. This enquiry does not confirm a booking or take payment.",
    "task_title": "Reply to Adhan & Iqamah Course enquiry",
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
            "Myself (18 or over)",
            "Parent or guardian"
          ]
        },
        {
          "id": "learner_age_group",
          "label": "Learner’s age group",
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
            "value": "Parent or guardian"
          }
        },
        {
          "id": "request",
          "label": "What would you like to ask about?",
          "type": "select",
          "required": true,
          "options": [
            "A future course",
            "A previous course",
            "Learning to deliver the Adhan or Iqamah",
            "Other"
          ]
        },
        {
          "id": "experience",
          "label": "Experience delivering Adhan or Iqamah (optional)",
          "type": "select",
          "required": false,
          "options": [
            "I have not delivered it before",
            "I have delivered it before",
            "I would like to improve"
          ]
        },
        {
          "id": "question",
          "label": "Your question (optional)",
          "type": "textarea",
          "required": false,
          "help": "A short question is enough. Please do not include medical information or identity documents."
        }
      ]
    }
  }
]
$programmes$::jsonb)
  loop
    select * into programme from public.site_pages
    where slug = item->>'page_slug' for update;
    -- Missing programmes are not invented. A page can be hidden without being deleted.
    if programme.id is null then continue; end if;
    select * into previous_form from public.custom_forms where id = programme.form_id;
    if previous_form.id is not null and previous_form.slug <> 'class-interest' then
      continue;
    end if;
    -- Also prevents a rerun from undoing an intentional unlink or adopting an
    -- unrelated administrator-created form that happens to use this address.
    if exists(select 1 from public.custom_forms where slug = item->>'slug') then
      continue;
    end if;

    may_accept := programme.published and (
      previous_form.id is null or (
        previous_form.enabled and previous_form.published_version is not null
        and exists (
          select 1 from public.custom_form_staff s
          where s.form_id = previous_form.id and s.role = 'responsible'
            and private.staff_custom_form(previous_form.id, s.user_id)
        )
      )
    );
    perform private.validate_custom_schema(item->'schema');
    insert into public.custom_forms(
      slug, title, description, schema, published_version, enabled,
      task_title, due_hours, created_by
    ) values (
      item->>'slug', item->>'title', item->>'description', item->'schema',
      case when programme.published then 1 else null end, may_accept,
      item->>'task_title', (item->>'due_hours')::integer, owner_id
    ) returning id into target;
    if programme.published then
      insert into public.custom_form_versions(
        form_id, version, title, description, schema, published_by
      ) values (target, 1, item->>'title', item->>'description', item->'schema', owner_id);
    end if;
    insert into public.custom_form_staff(form_id, user_id, role)
    values (target, owner_id, 'manager'), (target, owner_id, 'responsible');

    update public.site_pages
    set form_id = target,
      registration = case when registration = 'none' then 'enquiry' else registration end,
      updated_at = now()
    where id = programme.id;
  end loop;
end $seed$;

commit;
