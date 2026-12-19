-- Migration: Landing redesign content ("Arc gateway")
-- Adds the CMS copy for the redesigned landing page. Idempotent: safe to re-run.
--
-- Effects (on `content` and, where it exists, `draft_content`):
--   * New keys are merged as `defaults || existing || overrides`, so values an
--     admin already saved win, and only the overrides below are forced.
--   * Overrides (approved design copy): hero.statement, hero.description,
--     systems.heading, systems.subtitle. This rewrites live copy on push.
--   * Each pillar gets `category` (mapped from its title) and `linkLabel`, unless
--     it already has them.
--   * A `contact` section row is inserted if missing.
-- Facts DxT has not supplied yet are seeded EMPTY (contact.replyTime,
-- contact.privacyUrl, both privacyLinkText fields); footer.contact_email is
-- left unset. The UI hides any line whose fact is empty.

-- 1. Contact section (new)
INSERT INTO landing_page_content (section_name, content, metadata) VALUES (
  'contact',
  '{
    "heading": "Contact DxT",
    "lead": "Questions about a system, access for your team, or a new project? Send the DxT team a message.",
    "emailLead": "Prefer email? Write to",
    "replyTime": "",
    "privacyUrl": "",
    "form": {
      "heading": "Talk to DxT",
      "nameLabel": "Name",
      "emailLabel": "Work email",
      "messageLabel": "What do you need?",
      "namePlaceholder": "",
      "emailPlaceholder": "",
      "messagePlaceholder": "",
      "submit": "Send to DxT",
      "sending": "Sending…",
      "retry": "Try again",
      "requiredNote": "* Required",
      "replyNote": "We reply within {replyTime}.",
      "privacyLead": "How we use your details:",
      "privacyLinkText": "",
      "sentTitle": "Thanks, {name}.",
      "sentTitleNoName": "Thanks.",
      "sentBody": "Your message is with the DxT team. We''ll reply to {email} within {replyTime}.",
      "sentBodyNoEmail": "Your message is with the DxT team. We''ll reply to the email you gave within {replyTime}.",
      "sendAnother": "Send another message",
      "error": "We couldn''t send your message. Try again, or email us at {contact}.",
      "rateLimited": "You''ve sent several messages in a short time. Wait a few minutes and try again, or email us at {contact}.",
      "errorNoEmail": "We couldn''t send your message. Try again in a few minutes.",
      "rateLimitedNoEmail": "You''ve sent several messages in a short time. Wait a few minutes and try again.",
      "errors": {
        "name": "Enter your name.",
        "emailEmpty": "Enter your work email.",
        "emailFormat": "Enter an email like name@company.com.",
        "message": "Tell us what you need, in a sentence or two."
      }
    }
  }'::jsonb,
  '{}'::jsonb
) ON CONFLICT (section_name) DO NOTHING;

-- 2. Merge new keys (and forced design copy) into existing sections
WITH patch(section_name, defaults, overrides) AS (
  VALUES
    (
      'hero',
      '{
        "legend": {
          "total": "{total} {systems}:",
          "lastCheck": "last check {t} ago",
          "liveNone": "Systems are being added to the portal."
        },
        "arc": {
          "label": "DxT systems. Arrow keys move between systems.",
          "focusText": "{desc}. Press Enter to show it in the Systems list."
        },
        "mine": {
          "heading": "Your systems",
          "all": "See all systems",
          "empty": "No systems are linked to your account yet.",
          "contactLead": "Need another system, or something new?",
          "contactLink": "Contact DxT"
        }
      }'::jsonb,
      '{
        "statement": "One portal to access and monitor all DxT systems.",
        "description": "From DxT Smart Platform & Solutions: see which systems are live, sign in to the ones you use, or send our team a message."
      }'::jsonb
    ),
    (
      'pillars',
      '{
        "visit": "Visit {domain}",
        "pipelineLabel": "In the pipeline",
        "emptyText": "No systems in the portal yet",
        "emptyLink": "Talk to DxT",
        "otherHeading": "Other"
      }'::jsonb,
      '{}'::jsonb
    ),
    (
      'systems',
      '{
        "signedOutNote": "Sign in to open the systems that are online.",
        "signInCta": "Sign in to open",
        "empty": "Systems are being added to the portal.",
        "emptyLink": "Talk to DxT",
        "openAria": "{name}, {status}. Open: {desc} (opens in a new tab)",
        "signInAria": "{name}, {status}. Sign in to open: {desc}",
        "soonAria": "{name}, {status}. See details",
        "newTab": "(opens in a new tab)",
        "status": {
          "online": "Online",
          "soon": "Coming soon",
          "offline": "Offline",
          "unknown": "Status unknown",
          "checked": "Online · checked {t} ago",
          "offChecked": "Offline · checked {t} ago",
          "one": "system",
          "many": "systems",
          "catMetaTotal": "{n} {systems}",
          "catMetaNone": "{n} {systems}, all coming soon",
          "count": {
            "online": "{n} online",
            "offline": "{n} offline",
            "unknown": "{n} status unknown",
            "soon": "{n} coming soon"
          }
        }
      }'::jsonb,
      '{
        "heading": "Systems",
        "subtitle": "Every DxT system in the portal, grouped by business line, with its current status."
      }'::jsonb
    ),
    (
      'contact',
      '{
        "heading": "Contact DxT",
        "lead": "Questions about a system, access for your team, or a new project? Send the DxT team a message.",
        "emailLead": "Prefer email? Write to",
        "replyTime": "",
        "privacyUrl": "",
        "form": {
          "heading": "Talk to DxT",
          "nameLabel": "Name",
          "emailLabel": "Work email",
          "messageLabel": "What do you need?",
          "namePlaceholder": "",
          "emailPlaceholder": "",
          "messagePlaceholder": "",
          "submit": "Send to DxT",
          "sending": "Sending…",
          "retry": "Try again",
          "requiredNote": "* Required",
          "replyNote": "We reply within {replyTime}.",
          "privacyLead": "How we use your details:",
          "privacyLinkText": "",
          "sentTitle": "Thanks, {name}.",
          "sentTitleNoName": "Thanks.",
          "sentBody": "Your message is with the DxT team. We''ll reply to {email} within {replyTime}.",
          "sentBodyNoEmail": "Your message is with the DxT team. We''ll reply to the email you gave within {replyTime}.",
          "sendAnother": "Send another message",
          "error": "We couldn''t send your message. Try again, or email us at {contact}.",
          "rateLimited": "You''ve sent several messages in a short time. Wait a few minutes and try again, or email us at {contact}.",
          "errorNoEmail": "We couldn''t send your message. Try again in a few minutes.",
          "rateLimitedNoEmail": "You''ve sent several messages in a short time. Wait a few minutes and try again.",
          "errors": {
            "name": "Enter your name.",
            "emailEmpty": "Enter your work email.",
            "emailFormat": "Enter an email like name@company.com.",
            "message": "Tell us what you need, in a sentence or two."
          }
        }
      }'::jsonb,
      '{}'::jsonb
    ),
    (
      'footer',
      '{
        "descriptor": "Smart Platform & Solutions",
        "privacyLinkText": "",
        "signInHelp": "Trouble signing in? Email",
        "signInHelpNoEmail": "Trouble signing in?",
        "signInHelpLink": "Send us a message",
        "nav": {
          "systems": "Systems",
          "contact": "Contact",
          "signIn": "Sign in",
          "mySystems": "Your systems"
        }
      }'::jsonb,
      '{}'::jsonb
    )
)
UPDATE landing_page_content AS l
SET
  content = p.defaults || l.content || p.overrides,
  draft_content = CASE
    WHEN l.draft_content IS NULL THEN NULL
    ELSE p.defaults || l.draft_content || p.overrides
  END
FROM patch AS p
WHERE l.section_name = p.section_name;

-- 3. Pillar categories and link labels (an existing value on an item wins)
UPDATE landing_page_content
SET content = jsonb_set(content, '{items}', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'category', CASE elem->>'title'
              WHEN 'DxT Smart Platform' THEN 'dxt_smart_platform'
              WHEN 'DxT Solutions' THEN 'dxt_solutions'
              WHEN 'DxT Game' THEN 'dxt_game'
              ELSE NULL
            END,
            'linkLabel', CASE
              WHEN elem->>'title' = 'DxT Smart Platform' AND elem->>'url' = 'https://ba-sls.eqho.dev/login' THEN 'Sign in at ba-sls.eqho.dev'
              ELSE ''
            END
          ) || elem
          ORDER BY ord
        ),
        '[]'::jsonb
      )
      FROM jsonb_array_elements(content->'items') WITH ORDINALITY AS t(elem, ord)
    ))
WHERE section_name = 'pillars'
  AND jsonb_typeof(content->'items') = 'array';

UPDATE landing_page_content
SET draft_content = jsonb_set(draft_content, '{items}', (
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'category', CASE elem->>'title'
              WHEN 'DxT Smart Platform' THEN 'dxt_smart_platform'
              WHEN 'DxT Solutions' THEN 'dxt_solutions'
              WHEN 'DxT Game' THEN 'dxt_game'
              ELSE NULL
            END,
            'linkLabel', CASE
              WHEN elem->>'title' = 'DxT Smart Platform' AND elem->>'url' = 'https://ba-sls.eqho.dev/login' THEN 'Sign in at ba-sls.eqho.dev'
              ELSE ''
            END
          ) || elem
          ORDER BY ord
        ),
        '[]'::jsonb
      )
      FROM jsonb_array_elements(draft_content->'items') WITH ORDINALITY AS t(elem, ord)
    ))
WHERE section_name = 'pillars'
  AND draft_content IS NOT NULL
  AND jsonb_typeof(draft_content->'items') = 'array';
