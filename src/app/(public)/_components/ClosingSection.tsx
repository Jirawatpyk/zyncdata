import type { ContactContent } from '@/lib/validations/content'
import ClosingBowl from './ClosingBowl'
import ContactForm from './ContactForm'
import { CLOSING_HEADING_ID } from './landing-ids'

export interface ClosingSectionProps {
  /** CMS contact section: heading, lead, emailLead, replyTime, privacyUrl and form copy */
  contact: ContactContent
  /** footer.contactEmail: when set, the "Prefer email?" line and the error copy link to it */
  contactEmail?: string
}

/**
 * Closing contact section (Server Component): the gateway's other side. A sage band holding a
 * charcoal panel; the AI arc returns as a bowl under the contact form (ClosingBowl island). The
 * form gets only CMS copy, never system data.
 */
export default function ClosingSection({ contact, contactEmail }: ClosingSectionProps) {
  const email = contactEmail?.trim() ?? ''

  return (
    <section id="contact" className="light sp csec" aria-labelledby={CLOSING_HEADING_ID}>
      <div aria-hidden="true" className="cdots" />
      <div className="sec cwrap">
        <ClosingBowl>
          <div className="cbody">
            <h2 id={CLOSING_HEADING_ID} className="ch">
              {contact.heading}
            </h2>
            <p className="clead">{contact.lead}</p>
            <ContactForm
              source="closing"
              idPrefix="c"
              variant="closing"
              copy={{
                form: contact.form,
                replyTime: contact.replyTime,
                privacyUrl: contact.privacyUrl,
                contactEmail: email || undefined,
              }}
            />
            {/* Email alternative: only when footer.contact_email is set (the form stays the way in) */}
            {email && (
              <p className="dk cmail">
                <span>{contact.emailLead}</span>
                <a className="lnk" href={email.indexOf('@') > 0 ? `mailto:${email}` : '#contact'}>
                  {email}
                </a>
              </p>
            )}
          </div>
        </ClosingBowl>
      </div>
    </section>
  )
}
