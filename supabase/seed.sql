-- Seed Data for Story 1.2 + 4-B
-- Idempotent: ON CONFLICT prevents duplicate errors on re-runs

-- =============================================================================
-- Systems (AC #3) — Systems grouped by category (Story 4-B)
-- Status is NULL until health checks are implemented (Epic 5)
-- =============================================================================

-- DxT Smart Platform
INSERT INTO systems (name, url, logo_url, description, status, display_order, enabled, category) VALUES
  ('TINEDY', 'https://tinedy.zyncdata.app', '/logos/tinedy.svg', 'Intelligent task and calendar management platform for streamlined scheduling', NULL, 1, true, 'dxt_smart_platform'),
  ('SLS', 'https://ba-sls.eqho.dev/login', NULL, 'Speech & Language Services for enterprise communication', 'coming_soon', 2, true, 'dxt_smart_platform'),
  ('ELAS', 'https://elas.zyncdata.app', NULL, 'Enterprise Language Assessment System for multilingual evaluation', 'coming_soon', 3, true, 'dxt_smart_platform'),
  ('QERP', 'https://qerp.zyncdata.app', NULL, 'Quality Enterprise Resource Planning for business operations', 'coming_soon', 4, true, 'dxt_smart_platform'),
  ('Project V', 'https://projectv.zyncdata.app', NULL, 'Project Management Platform for team collaboration', 'coming_soon', 5, true, 'dxt_smart_platform')
ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category, display_order = EXCLUDED.display_order;

-- DxT Solutions
INSERT INTO systems (name, url, logo_url, description, status, display_order, enabled, category) VALUES
  ('Bangkok Air', 'https://bangkokair.zyncdata.app', NULL, 'Aviation Communication Platform for airline operations', 'coming_soon', 6, true, 'dxt_solutions'),
  ('ENEOS Industrial', 'https://eneos-industrial.zyncdata.app', NULL, 'Industrial Energy Management for manufacturing', 'coming_soon', 7, true, 'dxt_solutions'),
  ('ENEOS', 'https://eneos.zyncdata.app', '/logos/eneos.svg', 'Energy monitoring and optimization system for smart resource management', NULL, 8, true, 'dxt_solutions'),
  ('rws', 'https://rws.dxt-ai.com', '/logos/rws.png', 'Real-time workspace collaboration and project management tool', 'coming_soon', 9, true, 'dxt_solutions'),
  ('BINANCE', 'https://binance.dxt-ai.com', '/logos/binance.svg', 'Cryptocurrency portfolio tracking and analytics dashboard', 'coming_soon', 10, true, 'dxt_solutions'),
  ('VOCA', 'https://voca.dxt-ai.com', '/logos/voca.png', 'AI-powered vocabulary learning and language acquisition system', 'coming_soon', 11, true, 'dxt_solutions'),
  ('eLearning', 'https://elearning.zyncdata.app', NULL, 'Online Education Platform for enterprise training', 'coming_soon', 12, true, 'dxt_solutions')
ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category, display_order = EXCLUDED.display_order;

-- DxT Game
INSERT INTO systems (name, url, logo_url, description, status, display_order, enabled, category) VALUES
  ('Hearthstone', 'https://hearthstone.zyncdata.app', NULL, 'Card Game Localization for international markets', 'coming_soon', 13, true, 'dxt_game'),
  ('RIOT', 'https://riot.zyncdata.app', NULL, 'Game Localization Services for competitive gaming', 'coming_soon', 14, true, 'dxt_game'),
  ('SONY', 'https://sony.zyncdata.app', NULL, 'Console Game Localization for PlayStation titles', 'coming_soon', 15, true, 'dxt_game')
ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category, display_order = EXCLUDED.display_order;

-- =============================================================================
-- Landing Page Content (AC #4) — hero, pillars, systems, contact, footer sections
-- End state matches migration 20261219000001_landing_redesign_content.sql.
-- Facts not supplied yet (contact.replyTime, contact.privacyUrl, privacyLinkText,
-- footer.contact_email) are left empty; the UI hides lines built on them.
-- =============================================================================
INSERT INTO landing_page_content (section_name, content, metadata) VALUES
  ('hero', '{
    "title": "DxT Smart Platform & Solutions",
    "subtitle": "Enterprise Access Management",
    "description": "From DxT Smart Platform & Solutions: see which systems are live, sign in to the ones you use, or send our team a message.",
    "statement": "One portal to access and monitor all DxT systems.",
    "legend": {
      "total": "{total} {systems}:",
      "lastCheck": "last check {t} ago",
      "stale": "Last known status, checked {t} ago",
      "liveNone": "Systems are being added to the portal."
    },
    "arc": {
      "label": "DxT systems. Arrow keys move between systems.",
      "focusText": "{desc}. Press Enter to show it in the Systems list."
    },
    "hub": {
      "more": "+{n}",
      "moreAria": "{n} more systems. Show the Systems list."
    },
    "actions": {
      "signIn": "Sign in",
      "talk": "Talk to DxT",
      "mySystems": "Your systems"
    },
    "mine": {
      "heading": "Your systems",
      "all": "See all systems",
      "empty": "No systems are linked to your account yet.",
      "contactLead": "Need another system, or something new?",
      "contactLink": "Contact DxT"
    }
  }'::jsonb, '{}'::jsonb),
  ('pillars', '{
    "heading": "Our Pillars",
    "items": [
      {
        "title": "DxT Smart Platform",
        "description": "Unified ecosystem connecting CRM, ERP, HR, and AI tools into one enterprise platform.",
        "url": "https://ba-sls.eqho.dev/login",
        "icon": "building",
        "category": "dxt_smart_platform",
        "linkLabel": "Sign in at ba-sls.eqho.dev"
      },
      {
        "title": "DxT Solutions",
        "description": "AI-powered multilingual platforms and automated workflows that help B2B teams scale with precision.",
        "url": "https://www.dxt-solutions.com/",
        "icon": "lightbulb",
        "category": "dxt_solutions",
        "linkLabel": ""
      },
      {
        "title": "DxT AI & Data Management",
        "description": "Tailored data training services and AI model management designed for each business''s unique needs.",
        "url": "https://www.dxt-ai.com/",
        "icon": "brain",
        "category": null,
        "linkLabel": ""
      },
      {
        "title": "DxT Game",
        "description": "End-to-end game localization, cultural adaptation, and scalable services for international markets.",
        "url": null,
        "icon": "gamepad",
        "category": "dxt_game",
        "linkLabel": ""
      }
    ],
    "visit": "Visit {domain}",
    "pipelineLabel": "In the pipeline",
    "emptyText": "No systems in the portal yet",
    "emptyLink": "Talk to DxT",
    "otherHeading": "Other"
  }'::jsonb, '{}'::jsonb),
  ('systems', '{
    "heading": "Systems",
    "subtitle": "Every DxT system in the portal, grouped by business line, with its current status.",
    "signedOutNote": "Sign in to open the systems that are online.",
    "signInCta": "Sign in to open",
    "openCta": "Open",
    "empty": "Systems are being added to the portal.",
    "emptyLink": "Talk to DxT",
    "openAria": "{name}, {status}. Open: {desc} (opens in a new tab)",
    "signInAria": "{name}, {status}. Sign in to open: {desc}",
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
  }'::jsonb, '{}'::jsonb),
  ('contact', '{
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
  }'::jsonb, '{}'::jsonb),
  ('footer', '{
    "copyright": "2026 DxT Corporation Co., Ltd.",
    "links": [],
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
  }'::jsonb, '{}'::jsonb)
ON CONFLICT (section_name) DO NOTHING;
