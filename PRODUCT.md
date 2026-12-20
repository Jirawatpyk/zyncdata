# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The public landing page serves two audiences, weighted equally:

- **Employees of DxT client organizations** who come to find and open the systems they work in (for example TINEDY or ENEOS) and to see whether those systems are available. They sign in, with mandatory MFA, before a system opens. *(MFA: from `prd.md` and the product brief.)*
- **Prospective clients and decision-makers** evaluating DxT, who look at the portfolio of systems DxT builds and runs.

Secondary audience, outside the landing page: **DxT CMS admins** who manage systems, landing content, users and branding in `/admin`. *(From the PRD and code.)*

## Product Purpose

zyncdata is DxT Solutions' Enterprise Access Management portal. It gives one URL to reach and monitor DxT systems that otherwise live at scattered URLs, plus an admin CMS so DxT's own team can manage them without a developer. *(From the product brief.)*

The landing page succeeds when visitors leave **impressed**. They should see that DxT runs many real systems and looks after them professionally, enough to sign in or get in touch.

## Positioning

One branded portal that shows DxT's real systems with live health status, managed by DxT's own admins through a CMS. It is not a generic SSO login page or a list of links. *(From the product brief: "Full Enterprise Platform, Not Just a Portal", "Professional Portfolio Showcase".)*

## Operating Context

*(All from code and seed data.)*

- Systems are grouped into categories: DxT Smart Platform, DxT Solutions, DxT Game, plus Other.
- Health checks record each system's status (online, offline, coming soon, or unknown) and its last-checked time.
- Admins edit landing content and the theme in `/admin/content` and manage systems in `/admin/systems`.

## Capabilities and Constraints

- **Binding:** all landing copy comes from the CMS: the hero title, subtitle and description, the pillars (any number of items), the systems heading and subtitle, and the footer. Designs must hold up with longer or shorter text and with more or fewer pillars and systems.
- **Binding:** any new landing copy that a redesign introduces must also become editable in the CMS (added to the content schema and the `/admin/content` editor), never hard-coded. Examples are a secondary call to action, the pillars intro line, pillar link labels, the signed-out note, and empty-state text. Live data such as statuses, counts and check times stays computed, not edited.
- **Current behaviour (from code, not re-confirmed):** logged-out visitors can see systems but cannot open them, and real system URLs are never rendered into the HTML for them (`src/components/patterns/SystemCard.tsx`).
- **Current behaviour (from code, not re-confirmed):** admins choose one of three colour schemes (`dxt-default`, `ocean-blue`, `midnight-purple`) and one of three fonts (Nunito, Inter, Open Sans) (`src/lib/validations/content.ts`).
- **Decided:** the landing redesign adds a way for prospective clients to get in touch with DxT. Nothing exists yet: there is no contact form in the code, and the footer contact email is optional in the CMS. Its copy is CMS-editable like the rest of the page. Still to design: its fields and where messages go. The codebase already depends on `resend` for email, and the CMS has `footer.contact_email`.
- **Scope:** this is a redesign, not a polish pass. Features the landing page needs but doesn't have yet may be added, as long as they respect the constraints above.

## Brand Commitments

*(From code and the product brief; not re-confirmed.)*

- The DxT wordmark, with the "x" in the brand primary colour.
- The DxT AI Brand Board at `docs/DXT AI Brand Board.pdf` and the logo files in `docs/LOGO/`.
- Voice from the brief: "invisible technology", "Technology Solutions with a Purpose".

## Evidence on Hand

- 15 real systems with descriptions and categories, plus the hero and pillar copy: `supabase/seed.sql`.
- System logos: `public/logos/` (TINEDY, ENEOS, BINANCE, rws, VOCA).
- Brand board and logos: `docs/`.
- Not available, so do not fabricate: testimonials, case studies, client logos, uptime figures, pricing on the landing page.

## Product Principles

1. **Show, don't claim.** The portfolio is real systems with real status, not marketing statements.
2. **Serve both audiences on one page.** A client employee should be able to open their system, and a prospective client should be able to get in touch.
3. **Anything an admin can edit in the CMS stays editable.**

## Accessibility & Inclusion

The PRD targets WCAG AA colour contrast and full keyboard navigation (`_bmad-output/planning-artifacts/prd.md`).
