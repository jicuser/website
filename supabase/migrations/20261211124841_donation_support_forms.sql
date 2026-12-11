begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

-- Enquiries record donor intent only. Existing bank-transfer instructions,
-- Ramadan bookings, confirmed payments and prayer-space allocations are untouched.
-- Preserve every existing same-slug form, including staff edits and closures.
do $seed$
declare
  owner_id uuid;
  target uuid;
  item jsonb;
begin
  select id into owner_id from public.profiles
  where is_active and is_owner order by id limit 1;
  if owner_id is null then
    raise exception 'An active owner is required to receive donation enquiries';
  end if;

  for item in select value from jsonb_array_elements($donations$
[
  {
    "slug": "donation-enquiry",
    "title": "JIC donation enquiry",
    "description": "Ask about giving to JIC or tell the team about a bank transfer you have made. JIC will confirm the purpose and arrangements. Sending this form does not take a payment, confirm receipt of money or make a Gift Aid declaration.",
    "task_title": "Follow up jic donation enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name",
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
          "id": "intention",
          "label": "How can the team help?",
          "type": "select",
          "required": true,
          "options": [
            "I would like to give",
            "I have made a bank transfer",
            "I have a question"
          ]
        },
        {
          "id": "purpose",
          "label": "What would you like your donation or question to be about?",
          "type": "text",
          "required": true,
          "help": "For example, general support for JIC or a named appeal. The team will confirm whether your requested purpose can be accepted."
        },
        {
          "id": "amount",
          "label": "Amount in pounds (£), if known (optional)",
          "type": "text",
          "required": false,
          "placeholder": "For example, 20 or 20.50",
          "help": "This is a proposed or reported amount. JIC must check any transfer before recording a payment."
        },
        {
          "id": "frequency",
          "label": "How often would you like to give? (optional)",
          "type": "select",
          "required": false,
          "options": [
            "One off",
            "Monthly",
            "Not sure"
          ],
          "help": "This does not set up a payment or a standing order."
        },
        {
          "id": "transferred_on",
          "label": "Date you made the bank transfer (optional)",
          "type": "date",
          "required": false,
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "transfer_reference",
          "label": "Reference you used for the transfer (optional)",
          "type": "text",
          "required": false,
          "help": "Share only the transfer reference. Do not include bank account, card or login details.",
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "message",
          "label": "Your question or anything else the donations team should know (optional)",
          "type": "textarea",
          "required": false,
          "help": "Share only what the team needs to respond. Do not include bank or card details."
        }
      ]
    }
  },
  {
    "slug": "prayer-space-support",
    "title": "Prayer-space support enquiry",
    "description": "Ask about a prayer space or support for the main prayer hall. JIC will confirm the purpose and arrangements. This form does not reserve or allocate a space, take a payment or confirm a transfer.",
    "task_title": "Follow up prayer-space support enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name",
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
          "id": "intention",
          "label": "How can the team help?",
          "type": "select",
          "required": true,
          "options": [
            "I would like to give",
            "I have made a bank transfer",
            "I have a question"
          ]
        },
        {
          "id": "support_for",
          "label": "Which part of the prayer-space appeal interests you?",
          "type": "select",
          "required": true,
          "options": [
            "A prayer space",
            "The main prayer hall",
            "I would like guidance"
          ]
        },
        {
          "id": "space_id",
          "label": "Prayer-space reference, if you have one (optional)",
          "type": "text",
          "required": false,
          "help": "A space reference helps the team find your enquiry. It does not reserve that space."
        },
        {
          "id": "campaign",
          "label": "Related JIC campaign name or reference (optional)",
          "type": "text",
          "required": false,
          "help": "Include this only if you are enquiring about a campaign already shown by JIC."
        },
        {
          "id": "amount",
          "label": "Amount in pounds (£), if known (optional)",
          "type": "text",
          "required": false,
          "placeholder": "For example, 20 or 20.50",
          "help": "This is a proposed or reported amount. JIC must check any transfer before recording a payment."
        },
        {
          "id": "frequency",
          "label": "How often would you like to give? (optional)",
          "type": "select",
          "required": false,
          "options": [
            "One off",
            "Monthly",
            "Not sure"
          ],
          "help": "This does not set up a payment or a standing order."
        },
        {
          "id": "transferred_on",
          "label": "Date you made the bank transfer (optional)",
          "type": "date",
          "required": false,
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "transfer_reference",
          "label": "Reference you used for the transfer (optional)",
          "type": "text",
          "required": false,
          "help": "Share only the transfer reference. Do not include bank account, card or login details.",
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "message",
          "label": "Your question or anything else the prayer-space team should know (optional)",
          "type": "textarea",
          "required": false,
          "help": "Share only what the team needs to respond. Do not include bank or card details."
        }
      ]
    }
  },
  {
    "slug": "wudu-area-support",
    "title": "Wudu area support enquiry",
    "description": "Ask about the wudu area, offer support or tell JIC about a bank transfer you have made. The team will confirm the purpose, suitability and arrangements before accepting an offer. This form does not take a payment or confirm a transfer.",
    "task_title": "Follow up wudu area support enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name",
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
          "id": "intention",
          "label": "How can the team help?",
          "type": "select",
          "required": true,
          "options": [
            "I would like to give",
            "I have made a bank transfer",
            "I have a question"
          ]
        },
        {
          "id": "support_type",
          "label": "What kind of support or question do you have for the wudu area?",
          "type": "select",
          "required": true,
          "options": [
            "A financial contribution",
            "Washroom or plumbing materials",
            "Practical or professional help",
            "A question about the project"
          ]
        },
        {
          "id": "amount",
          "label": "Amount in pounds (£), if known (optional)",
          "type": "text",
          "required": false,
          "placeholder": "For example, 20 or 20.50",
          "help": "This is a proposed or reported amount. JIC must check any transfer before recording a payment."
        },
        {
          "id": "frequency",
          "label": "How often would you like to give? (optional)",
          "type": "select",
          "required": false,
          "options": [
            "One off",
            "Monthly",
            "Not sure"
          ],
          "help": "This does not set up a payment or a standing order."
        },
        {
          "id": "transferred_on",
          "label": "Date you made the bank transfer (optional)",
          "type": "date",
          "required": false,
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "transfer_reference",
          "label": "Reference you used for the transfer (optional)",
          "type": "text",
          "required": false,
          "help": "Share only the transfer reference. Do not include bank account, card or login details.",
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "message",
          "label": "Tell us about your offer or question for the wudu area team (optional)",
          "type": "textarea",
          "required": false,
          "help": "Share only what the team needs to respond. Do not include bank or card details."
        }
      ]
    }
  },
  {
    "slug": "community-hall-support",
    "title": "Community hall support enquiry",
    "description": "Ask about the community hall project, offer support or tell JIC about a bank transfer you have made. The team will confirm the purpose, suitability and arrangements before accepting an offer. This form does not take a payment or confirm a transfer.",
    "task_title": "Follow up community hall support enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name",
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
          "id": "intention",
          "label": "How can the team help?",
          "type": "select",
          "required": true,
          "options": [
            "I would like to give",
            "I have made a bank transfer",
            "I have a question"
          ]
        },
        {
          "id": "support_type",
          "label": "What kind of support or question do you have for the community hall project?",
          "type": "select",
          "required": true,
          "options": [
            "A financial contribution",
            "Equipment or materials",
            "Practical or professional help",
            "A question about the project"
          ]
        },
        {
          "id": "amount",
          "label": "Amount in pounds (£), if known (optional)",
          "type": "text",
          "required": false,
          "placeholder": "For example, 20 or 20.50",
          "help": "This is a proposed or reported amount. JIC must check any transfer before recording a payment."
        },
        {
          "id": "frequency",
          "label": "How often would you like to give? (optional)",
          "type": "select",
          "required": false,
          "options": [
            "One off",
            "Monthly",
            "Not sure"
          ],
          "help": "This does not set up a payment or a standing order."
        },
        {
          "id": "transferred_on",
          "label": "Date you made the bank transfer (optional)",
          "type": "date",
          "required": false,
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "transfer_reference",
          "label": "Reference you used for the transfer (optional)",
          "type": "text",
          "required": false,
          "help": "Share only the transfer reference. Do not include bank account, card or login details.",
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "message",
          "label": "Tell us about your offer or question for the community hall project (optional)",
          "type": "textarea",
          "required": false,
          "help": "Share only what the team needs to respond. Do not include bank or card details."
        }
      ]
    }
  },
  {
    "slug": "madrassah-floor-support",
    "title": "Madrassah floor support enquiry",
    "description": "Ask about the Madrassah floor, offer support or tell JIC about a bank transfer you have made. The team will confirm the purpose, suitability and arrangements before accepting an offer. This form does not take a payment or confirm a transfer.",
    "task_title": "Follow up madrassah floor support enquiry",
    "due_hours": 48,
    "schema": {
      "fields": [
        {
          "id": "name",
          "label": "Your name",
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
          "id": "intention",
          "label": "How can the team help?",
          "type": "select",
          "required": true,
          "options": [
            "I would like to give",
            "I have made a bank transfer",
            "I have a question"
          ]
        },
        {
          "id": "support_type",
          "label": "What kind of support or question do you have for the Madrassah floor?",
          "type": "select",
          "required": true,
          "options": [
            "A financial contribution",
            "Learning-space equipment or materials",
            "Practical or professional help",
            "A question about the project"
          ]
        },
        {
          "id": "amount",
          "label": "Amount in pounds (£), if known (optional)",
          "type": "text",
          "required": false,
          "placeholder": "For example, 20 or 20.50",
          "help": "This is a proposed or reported amount. JIC must check any transfer before recording a payment."
        },
        {
          "id": "frequency",
          "label": "How often would you like to give? (optional)",
          "type": "select",
          "required": false,
          "options": [
            "One off",
            "Monthly",
            "Not sure"
          ],
          "help": "This does not set up a payment or a standing order."
        },
        {
          "id": "transferred_on",
          "label": "Date you made the bank transfer (optional)",
          "type": "date",
          "required": false,
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "transfer_reference",
          "label": "Reference you used for the transfer (optional)",
          "type": "text",
          "required": false,
          "help": "Share only the transfer reference. Do not include bank account, card or login details.",
          "show_when": {
            "field": "intention",
            "operator": "equals",
            "value": "I have made a bank transfer"
          }
        },
        {
          "id": "message",
          "label": "Tell us about your offer or question for the Madrassah floor (optional)",
          "type": "textarea",
          "required": false,
          "help": "Share only what the team needs to respond. Do not include bank or card details."
        }
      ]
    }
  }
]
$donations$::jsonb)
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

commit;
