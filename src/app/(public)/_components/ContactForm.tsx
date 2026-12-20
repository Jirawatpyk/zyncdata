'use client'

import { useActionState, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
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
import { CONTACT_SENT_EVENT, EASE_OUT, reducedMotionNow, type ContactSentDetail } from './motion'
import { CLOSING_HEADING_ID } from './landing-ids'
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
 * The DxT form surface: shadcn Card without its default gap and padding. The white card on the
 * Contact band's charcoal: no edge (the white is the edge), a deep offset shadow under it (the sent
 * card matches it, landing.css `.sc-c`)
 */
const SURFACE =
  'w-full max-w-[680px] lg:max-w-[640px] rounded-[32px] border-0 gap-0 py-0 shadow-[0_32px_64px_-28px_rgba(0,0,0,0.7)] text-left'

const INITIAL_STATE: ContactState = { status: 'idle' }

/** The sent settle: the slot from the form's height to the sent card's, as the card's own entrance (.sc-c dx-sent) */
export const SENT_SETTLE = { ms: 300, easing: EASE_OUT } as const

/** The white layer behind the settling card: its height is `k * slot height + c` (landing.css .fslot-settle) */
type Settle = { k: number; c: number }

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
  /**
   * Sent with the message (hidden `source` field) and in the `dx:sent` event. The landing has one
   * form, in the closing section ('hero' stays a stored value of older messages only).
   */
  source: Extract<ContactSource, 'closing'>
  /** Id prefix, exactly as the comp: #c-name, #c-sent (the form is labelled by #contact-h) */
  idPrefix: 'c'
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
 * The landing contact form (the closing card, the page's only form), with every state of the comp:
 * interactive, invalid (inline errors, first invalid field focused), sending (aria-disabled,
 * no double submit), sent (card focused, "Send another" back to Name), error and rate-limited
 * (with and without a contact email).
 *
 * Inputs are uncontrolled. Client checks run before the server action (so an invalid submit never
 * spends a rate-limit token); the action's `values` refill the fields after a round trip. When the
 * message is sent the slot wrapper dispatches a bubbling `dx:sent` event ({ source }) and settles
 * once from the form's height to the sent card's (the white shrinks into the card; reduced motion and
 * `.rm`: the card's own height at once).
 */
export default function ContactForm({ source, idPrefix, copy, className }: ContactFormProps) {
  const [state, formAction, isPending] = useActionState(submitContact, INITIAL_STATE)
  const { form } = copy
  const id = (suffix: string) => `${idPrefix}-${suffix}`

  // "Send another message" returns to an empty form: the action state cannot go back to idle,
  // so remember which result was dismissed and treat it as idle.
  const [dismissed, setDismissed] = useState<ContactState | null>(null)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [settle, setSettle] = useState<Settle | null>(null)
  const [announce, setAnnounce] = useState(false)
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const touched = useRef(new Set<ContactField>())
  const handled = useRef<ContactState>(INITIAL_STATE)
  const submitting = useRef(false)
  /** The slot's and the form card's heights as the send started (what the sent state settles from) */
  const sendingBox = useRef<{ slot: number; card: number } | null>(null)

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

  // The heights the sent state settles from. Measured once the sending render has committed (inline
  // errors and an earlier error alert are gone by then), exact and fractional (offsetHeight rounds).
  useLayoutEffect(() => {
    const slot = rootRef.current
    if (!isPending || !slot) return
    const card = slot.querySelector('[data-slot="card"]')
    const height = slot.getBoundingClientRect().height
    sendingBox.current = { slot: height, card: card ? card.getBoundingClientRect().height : height }
  }, [isPending])

  // Sent: the slot settles once, before the first sent frame paints, from the form's height to the
  // sent card's, so what follows (the email line, the band's bottom) moves with it instead of
  // jumping or leaving an empty band. The white layer behind the card (.fslot-settle) runs from the
  // form card's height to the sent card's on the same animation. Nothing is held afterwards (no fill,
  // no min-height): the card sizes the slot. Reduced motion, .rm, no WAAPI or nothing to settle: the
  // card's height at once. A new width mid-settle cancels it (the card reflows and sizes the slot).
  useLayoutEffect(() => {
    const from = sendingBox.current
    sendingBox.current = null
    const slot = rootRef.current
    if (!sent || !from || !slot || typeof slot.animate !== 'function') return
    if (reducedMotionNow() || slot.closest('.rm')) return
    const to = slot.getBoundingClientRect().height
    if (from.slot - to <= 1) return
    const k = (from.card - to) / (from.slot - to)
    setSettle({ k, c: to * (1 - k) })
    const anim = slot.animate([{ height: `${from.slot}px` }, { height: `${to}px` }], {
      duration: SENT_SETTLE.ms,
      easing: SENT_SETTLE.easing,
    })
    let done = false
    const end = () => {
      if (done) return
      done = true
      window.removeEventListener('resize', onResize)
      setSettle(null)
    }
    const width = window.innerWidth
    const onResize = () => {
      if (window.innerWidth === width) return
      anim.cancel()
      end()
    }
    anim.onfinish = end
    window.addEventListener('resize', onResize)
    return () => {
      anim.onfinish = null
      anim.cancel()
      end()
    }
    // the sending heights are read from the ref: only the switch to the sent card matters here
  }, [sent])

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
  const settling = sent && settle !== null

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
            className={cn(FIELD, AREA)}
            rows={4}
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

  // Submit: the DxT primary pill; aria-disabled, never disabled
  const button = (
    <Button
      type="submit"
      className={dxButton({ className: 'prs ml-auto' })}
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
      className={cn('light fslot-c', settling && 'fslot-settle', className)}
      style={settling ? ({ '--sk': settle.k, '--sc': `${settle.c}px` } as CSSProperties) : undefined}
    >
      {!sent && (
        <>
          <Card className={SURFACE}>
            <form
              className="cform"
              aria-labelledby={CLOSING_HEADING_ID}
              action={formAction}
              onSubmit={handleSubmit}
              noValidate
            >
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
            </form>
          </Card>
          {failed && (
            <p role="alert" className="pop falert falert-c">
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
          {(replySpan || privacySpan) && (
            <p className="dk fnote">
              {replySpan}
              {privacySpan}
            </p>
          )}
        </>
      )}
      {sent && (
        <div
          id={id('sent')}
          role="group"
          aria-labelledby={id('sent-t')}
          tabIndex={-1}
          className="scard sc sc-c"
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
