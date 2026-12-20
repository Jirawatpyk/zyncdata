'use client'

import { useActionState, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { submitContactAction, type ContactState, type ContactValues } from '@/lib/actions/contact'
import type { ContactField, ContactSource } from '@/lib/validations/contact'
import { CONTACT_HONEYPOT_FIELD, CONTACT_LIMITS } from '@/lib/validations/contact-limits'
import type { ContactContent } from '@/lib/validations/content'
import { fillTemplate, fillTemplateSentences } from '@/lib/content/fill-template'
import { safeLinkHref } from '@/lib/content/safe-link'
import {
  checkContactField,
  checkContactFields,
  firstInvalidField,
  mapServerFieldErrors,
  type FieldErrors,
} from './contact-validation'
import { CONTACT_SENT_EVENT, type ContactSentDetail } from './motion'
import { CLOSING_HEADING_ID, HERO_FORM_HEADING_ID } from './landing-ids'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { dxButton } from './dx-button'

/**
 * The landing's field look on shadcn Input/Textarea: a 48px pill on the pale field colour, a 1.5px
 * edge, 16px text at every width (no iOS zoom), the shadcn ring off (the landing's outline and
 * --btn edge show focus, landing.css), and invalid in #b42318.
 */
const FIELD =
  'h-12 min-h-12 rounded-full border-[1.5px] border-(--fldb) bg-(--fldbg) px-4 py-0 text-base md:text-base text-[#1b2329] caret-(--btn) shadow-none focus-visible:ring-0 aria-invalid:ring-0 aria-invalid:border-[#b42318] aria-invalid:bg-[#fff6f5] aria-invalid:focus-visible:border-[#b42318] aria-disabled:opacity-60'
/** The message: a 22px-radius box that grows with its text (field-sizing) up to 320px, no grip */
const AREA = 'h-auto rounded-[22px] py-3 leading-normal min-h-32 max-h-80 resize-none'
/**
 * The hero bar's message: 72px (80 from 640), then one line beside the button from 1024
 * (48px, up to 168px), its height fixed where the browser cannot size it to its text
 */
const HERO_AREA =
  'min-h-[72px] sm:min-h-20 lg:min-h-12 lg:h-12 lg:py-[11px] lg:max-h-[168px] lg:supports-[field-sizing:content]:h-auto'
/** The DxT form surface: shadcn Card without its default gap, padding, edge and shadow */
const SURFACE = 'rounded-[32px] border-0 gap-0 py-0 shadow-none text-left'

const INITIAL_STATE: ContactState = { status: 'idle' }

/** What the visitor typed, read back from the submitted FormData (anything but a string reads as empty) */
function readValues(formData: FormData): ContactValues {
  const read = (key: ContactField) => {
    const value = formData.get(key)
    return typeof value === 'string' ? value : ''
  }
  return { name: read('name'), email: read('email'), message: read('message') }
}

/**
 * The server action, but a failed request (offline, dropped connection, a stale action id after a
 * deploy, a 5xx) becomes the form's error state instead of a rejected promise, which useActionState
 * would rethrow into the route error boundary. The typed values come back so the fields refill.
 */
async function submitContact(prev: ContactState, formData: FormData): Promise<ContactState> {
  try {
    return await submitContactAction(prev, formData)
  } catch {
    return { status: 'error', values: readValues(formData) }
  }
}

export interface ContactFormCopy {
  /** contact.form.* (labels, buttons, notes, sent card, errors) */
  form: ContactContent['form']
  /** contact.replyTime: '' hides every sentence that uses {replyTime} */
  replyTime: string
  /** contact.privacyUrl: '' (or empty link text) hides the privacy lead and link */
  privacyUrl: string
  /** footer.contactEmail: unset switches the error copy to its no-email variants */
  contactEmail?: string
}

export interface ContactFormProps {
  /** Sent with the message (hidden `source` field) and in the `dx:sent` event */
  source: ContactSource
  /** Id prefix, exactly as the comp: #h-name, #h-sent (hero) / #c-name, #c-sent (closing) */
  idPrefix: 'h' | 'c'
  /** hero: the compact bar with its #talk heading; closing: the stacked card (labelled by #contact-h) */
  variant: 'hero' | 'closing'
  copy: ContactFormCopy
  /** Extra classes for the slot wrapper */
  className?: string
}

/**
 * Focus without the browser's scroll; then scroll (instantly, the least distance) only if the
 * target is out of view under the sticky header (comp `focusId`).
 */
function focusId(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  try {
    el.focus({ preventScroll: true })
  } catch {
    el.focus()
    return
  }
  const rect = el.getBoundingClientRect()
  const header = document.querySelector<HTMLElement>('.hdr')
  const top = header ? header.offsetHeight : 0
  if (rect.top < top || rect.bottom > window.innerHeight) {
    el.scrollIntoView?.({ block: 'nearest', behavior: 'instant' })
  }
}

/**
 * The landing contact form (hero bar and closing card), with every state of the comp:
 * interactive, invalid (inline errors, first invalid field focused), sending (aria-disabled,
 * no double submit), sent (card focused, "Send another" back to Name), error and rate-limited
 * (with and without a contact email).
 *
 * Inputs are uncontrolled. Client checks run before the server action (so an invalid submit never
 * spends a rate-limit token); the action's `values` refill the fields after a round trip. The slot
 * wrapper keeps the form's height while the sent card shows (no layout jump under the success
 * light) and dispatches a bubbling `dx:sent` event ({ source }) when the message is sent.
 */
export default function ContactForm({ source, idPrefix, variant, copy, className }: ContactFormProps) {
  const [state, formAction, isPending] = useActionState(submitContact, INITIAL_STATE)
  const { form } = copy
  const hero = variant === 'hero'
  const id = (suffix: string) => `${idPrefix}-${suffix}`

  // "Send another message" returns to an empty form: the action state cannot go back to idle,
  // so remember which result was dismissed and treat it as idle.
  const [dismissed, setDismissed] = useState<ContactState | null>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [slotHeight, setSlotHeight] = useState(0)
  const [announce, setAnnounce] = useState(false)
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const touched = useRef(new Set<ContactField>())
  const handled = useRef<ContactState>(INITIAL_STATE)
  const submitting = useRef(false)

  const current = state === dismissed ? INITIAL_STATE : state
  const busy = isPending
  const sent = !busy && current.status === 'success'
  const failed = !busy && (current.status === 'error' || current.status === 'rateLimited')
  const values = current.values

  // One pass per new action result (a ref guard, so dev StrictMode never doubles the event)
  useEffect(() => {
    if (handled.current === state) return
    handled.current = state
    submitting.current = false
    const root = rootRef.current
    if (state.status === 'invalid') {
      const mapped = mapServerFieldErrors(state.fieldErrors, form.errors)
      setErrors(mapped)
      const first = firstInvalidField(mapped)
      if (first) setFocusRequest({ id: id(first) })
    } else if (state.status === 'success' && root) {
      // The form has unmounted: focus the sent card unless the visitor has already moved on,
      // in which case the polite line announces the send instead
      const active = document.activeElement
      const mine = !active || active === document.body || root.contains(active)
      if (mine) setFocusRequest({ id: id('sent') })
      else setAnnounce(true)
      root.dispatchEvent(
        new CustomEvent<ContactSentDetail>(CONTACT_SENT_EVENT, { bubbles: true, detail: { source } }),
      )
    }
    // id/form/source are stable per mount; only a new action result matters here
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  useEffect(() => {
    if (!focusRequest) return
    if (focusRequest.id.endsWith('-sent')) focusId(focusRequest.id)
    else document.getElementById(focusRequest.id)?.focus()
  }, [focusRequest])

  // Keep the slot's height for the sent card (no layout jump under the success light). Measured
  // once the sending render has committed: inline errors and an earlier error alert are gone by then.
  // The exact fractional height: offsetHeight rounds, and a rounded-up slot grows the hero.
  useLayoutEffect(() => {
    if (isPending && rootRef.current) setSlotHeight(rootRef.current.getBoundingClientRect().height)
  }, [isPending])

  // A new width reflows the slot: let the sent card size it
  useEffect(() => {
    if (!slotHeight) return
    const width = window.innerWidth
    const onResize = () => {
      if (window.innerWidth !== width) setSlotHeight(0)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [slotHeight])

  function readFields(formEl: HTMLFormElement): Record<ContactField, string> {
    const read = (field: ContactField) => {
      const el = formEl.elements.namedItem(field)
      return el && 'value' in el && typeof el.value === 'string' ? el.value : ''
    }
    return { name: read('name'), email: read('email'), message: read('message') }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Sending: clicks and Enter are ignored (the button is aria-disabled, not disabled, so focus stays)
    if (busy || submitting.current) {
      event.preventDefault()
      return
    }
    const next = checkContactFields(readFields(event.currentTarget), form.errors)
    const first = firstInvalidField(next)
    if (first) {
      event.preventDefault()
      setErrors(next)
      setFocusRequest({ id: id(first) })
      return
    }
    // Valid: let React run the action
    submitting.current = true
    setErrors({})
    setAnnounce(false)
  }

  const onInput = (field: ContactField) => (event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    touched.current.add(field)
    const value = event.currentTarget.value
    // Clear the message as soon as it is fixed
    setErrors((prev) => (prev[field] ? { ...prev, [field]: checkContactField(field, value, form.errors) } : prev))
  }

  const onBlur = (field: ContactField) => (event: FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (!touched.current.has(field)) return
    const message = checkContactField(field, event.currentTarget.value, form.errors)
    setErrors((prev) => (prev[field] === message ? prev : { ...prev, [field]: message }))
  }

  function sendAnother() {
    setDismissed(state)
    setErrors({})
    touched.current.clear()
    setSlotHeight(0)
    setAnnounce(false)
    setFocusRequest({ id: id('name') })
  }

  // ── Copy ──────────────────────────────────────────────────────────────
  const sentName = values?.name.trim() ?? ''
  const sentEmail = values?.email.trim() ?? ''
  const sentTitle = sentName ? fillTemplate(form.sentTitle, { name: sentName }) : form.sentTitleNoName
  const sentBody = sentEmail
    ? fillTemplateSentences(form.sentBody, { email: sentEmail, replyTime: copy.replyTime })
    : fillTemplateSentences(form.sentBodyNoEmail, { replyTime: copy.replyTime })
  const replyNote = fillTemplateSentences(form.replyNote, { replyTime: copy.replyTime })
  // The CMS link rule, as in the footer: the stored value is https-only, this is the backstop
  const privacyHref = safeLinkHref(copy.privacyUrl)
  const showPrivacy = privacyHref !== null && form.privacyLinkText.trim() !== ''

  const contactEmail = copy.contactEmail?.trim() ?? ''
  const contactHref = contactEmail.indexOf('@') > 0 ? `mailto:${contactEmail}` : '#contact'
  const errorTemplate = current.status === 'rateLimited' ? form.rateLimited : form.error
  // The error sentence names the contact email as a link (the recovery path): split around {contact}
  const errorParts = contactEmail && errorTemplate.includes('{contact}') ? errorTemplate.split('{contact}') : null
  const errorText = contactEmail
    ? fillTemplate(errorTemplate, { contact: contactEmail })
    : current.status === 'rateLimited'
      ? form.rateLimitedNoEmail
      : form.errorNoEmail

  const buttonLabel = busy ? form.sending : failed ? form.retry : form.submit
  const live = busy ? form.sending : sent && announce ? [sentTitle, sentBody].filter(Boolean).join(' ') : ''
  const keepHeight = sent && slotHeight > 0

  // ── Markup ────────────────────────────────────────────────────────────
  const field = (name: ContactField, cls?: string) => {
    const fieldId = id(name)
    const error = errors[name] ?? ''
    const shared = {
      id: fieldId,
      name,
      required: true,
      'aria-invalid': !!error,
      'aria-describedby': error ? `${fieldId}-err` : undefined,
      readOnly: busy,
      'aria-disabled': busy,
      defaultValue: values?.[name] ?? '',
      onInput: onInput(name),
      onBlur: onBlur(name),
    }
    const label = name === 'name' ? form.nameLabel : name === 'email' ? form.emailLabel : form.messageLabel
    const placeholder =
      (name === 'name' ? form.namePlaceholder : name === 'email' ? form.emailPlaceholder : form.messagePlaceholder) ||
      undefined
    return (
      <div className={cn('fcol', cls)}>
        <Label htmlFor={fieldId} className="block text-sm leading-[1.4] font-bold text-[#3b4a52]">
          {label}
          <span aria-hidden="true"> *</span>
        </Label>
        {name === 'message' ? (
          <Textarea
            {...shared}
            className={cn(FIELD, AREA, hero && HERO_AREA)}
            rows={hero ? 2 : 4}
            maxLength={CONTACT_LIMITS.messageMax}
            placeholder={placeholder}
          />
        ) : (
          <Input
            {...shared}
            className={FIELD}
            type={name === 'email' ? 'email' : 'text'}
            autoComplete={name}
            maxLength={name === 'email' ? CONTACT_LIMITS.emailMax : CONTACT_LIMITS.nameMax}
            placeholder={placeholder}
          />
        )}
        {error && (
          <p id={`${fieldId}-err`} className="ferr">
            {error}
          </p>
        )}
      </div>
    )
  }

  // Submit: the DxT primary pill (full width in the phone bar); aria-disabled, never disabled
  const button = (
    <Button
      type="submit"
      className={dxButton({ className: cn('prs', hero ? 'w-full sm:w-auto' : 'ml-auto') })}
      aria-disabled={busy}
    >
      {busy && <span className="spin fspin" aria-hidden="true" />}
      {buttonLabel}
    </Button>
  )

  const hidden = (
    <>
      <input type="hidden" name="source" value={source} />
      {/*
        Honeypot: only bots fill it in. `hidden` (display:none) keeps it out of autofill, which
        skips undisplayed fields, and out of assistive tech; a non-profile autocomplete token and
        the password-manager ignore flags guard it further.
      */}
      <div hidden>
        <input
          type="text"
          name={CONTACT_HONEYPOT_FIELD}
          tabIndex={-1}
          autoComplete="new-password"
          data-1p-ignore=""
          data-lpignore="true"
          data-bwignore=""
          data-form-type="other"
          defaultValue=""
        />
      </div>
    </>
  )

  const replySpan = replyNote ? <span>{replyNote}</span> : null
  const privacySpan = showPrivacy ? (
    <span>
      {form.privacyLead}{' '}
      <a className="lnk fnl" href={privacyHref ?? undefined}>
        {form.privacyLinkText}
      </a>
    </span>
  ) : null

  return (
    <div
      ref={rootRef}
      className={cn('light', hero ? 'fslot-h' : 'fslot-c', keepHeight && 'fslot-sent', className)}
      style={keepHeight ? { minHeight: slotHeight } : undefined}
    >
      {!sent && (
        <>
          <Card className={cn(SURFACE, hero ? 'fw' : 'mx-auto w-full max-w-[680px]')}>
            <form
              className={hero ? 'fbar' : 'cform'}
              aria-labelledby={hero ? HERO_FORM_HEADING_ID : CLOSING_HEADING_ID}
              action={formAction}
              onSubmit={handleSubmit}
              noValidate
            >
              {hero && (
                <h2 id={HERO_FORM_HEADING_ID} className="fh fht">
                  {form.heading}
                </h2>
              )}
              {hero ? (
                <>
                  {field('name')}
                  {field('email', 'f2')}
                  {field('message', 'f3')}
                  {hidden}
                  <div className="fa">{button}</div>
                </>
              ) : (
                <>
                  <div className="cgrid">
                    {field('name')}
                    {field('email')}
                  </div>
                  {field('message')}
                  {hidden}
                  <div className="cact">
                    {form.requiredNote && <span className="creq">{form.requiredNote}</span>}
                    {button}
                  </div>
                </>
              )}
            </form>
          </Card>
          {failed && (
            <p role="alert" className={cn('pop falert', hero ? 'fw' : 'falert-c')}>
              {errorParts ? (
                <>
                  {errorParts[0]}
                  <a className="lnk" href={contactHref}>
                    {contactEmail}
                  </a>
                  {errorParts.slice(1).join('{contact}')}
                </>
              ) : (
                errorText
              )}
            </p>
          )}
          {hero ? (
            <p className="fw dk fnote fnote-h">
              {form.requiredNote && <span>{form.requiredNote}</span>}
              {replySpan}
              {privacySpan}
            </p>
          ) : (
            (replySpan || privacySpan) && (
              <p className="dk fnote">
                {replySpan}
                {privacySpan}
              </p>
            )
          )}
        </>
      )}
      {sent && (
        <div
          id={id('sent')}
          role="group"
          aria-labelledby={id('sent-t')}
          tabIndex={-1}
          className={cn('pop scard sc', hero ? 'fw' : 'sc-c')}
        >
          <span aria-hidden="true" className="ck ckm">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1B2329" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </span>
          <span id={id('sent-t')} className="stx">
            <strong>{sentTitle}</strong>
            {sentBody && ` ${sentBody}`}
          </span>
          <Button
            type="button"
            variant="link"
            className={dxButton({ variant: 'link', className: 'prs underline' })}
            onClick={sendAnother}
          >
            {form.sendAnother}
          </Button>
        </div>
      )}
      <p aria-live="polite" className="sr">
        {live}
      </p>
    </div>
  )
}
