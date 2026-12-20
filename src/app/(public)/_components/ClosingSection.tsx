import type { ContactContent } from '@/lib/validations/content'
import DxtWordmark from '@/components/layouts/DxtWordmark'
import ContactForm from './ContactForm'
import ContactSpine from './ContactSpine'
import { CLOSING_HEADING_ID } from './landing-ids'

export interface ClosingSectionProps {
  /** CMS contact section: heading, lead, emailLead, replyTime, privacyUrl and form copy */
  contact: ContactContent
  /** footer.contactEmail: when set, the "Prefer email?" line and the error copy link to it */
  contactEmail?: string
}

/**
 * Closing contact section (Server Component): where the hub's signal ends. A dark charcoal band
 * (the hero and header family) closes the page: the spine's last segment comes down from the mint
 * Systems section across the seam into a large DxT node (the hero core's disc, ring and wordmark;
 * ContactSpine island) beside the heading from 1024, above it below 1024. The page's only contact
 * form is the band's white card, its focal point. From 1024 two columns: heading, lead and the
 * email line on the left, the form card on the right. The email line follows the form in the DOM,
 * so the hero's "Talk to DxT" (focusing the heading) is one Tab from the form's first field. The
 * form gets only CMS copy, never system data. The text outside the card is the dark recipe (the
 * band has no `.light`; the form keeps its own `.light` slot, its notes under the card are `.dk`).
 */
export default function ClosingSection({ contact, contactEmail }: ClosingSectionProps) {
  const email = contactEmail?.trim() ?? ''

  return (
    <section id="contact" className="sp csec" aria-labelledby={CLOSING_HEADING_ID}>
      {/* The spine's last segment and its head (spine-motion); drawn complete without JS */}
      <span aria-hidden="true" className="spn" />
      <span aria-hidden="true" className="spn-h" />
      <ContactSpine>
        <DxtWordmark />
      </ContactSpine>
      <div className="sec cwrap">
        <div className="cin">
          <div className="cintro">
            {/* focusable: the hero's "Talk to DxT" lands here, so the next Tab is the form's first field */}
            <h2 id={CLOSING_HEADING_ID} className="ch" tabIndex={-1}>
              {contact.heading}
            </h2>
            <p className="clead">{contact.lead}</p>
          </div>
          <ContactForm
            source="closing"
            idPrefix="c"
            copy={{
              form: contact.form,
              replyTime: contact.replyTime,
              privacyUrl: contact.privacyUrl,
              contactEmail: email || undefined,
            }}
          />
          {/* Email alternative: only when footer.contact_email is set (the form stays the way in) */}
          {email && (
            <p className="cmail">
              <span>{contact.emailLead}</span>
              <a className="lnk" href={email.indexOf('@') > 0 ? `mailto:${email}` : '#contact'}>
                {email}
              </a>
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
