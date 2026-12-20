import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { axe } from 'jest-axe'
import type { ContactState } from '@/lib/actions/contact'
import { CONTACT_CONTENT_DEFAULTS } from '@/lib/validations/content'
import { CONTACT_HONEYPOT_FIELD } from '@/lib/validations/contact-limits'
import ContactForm, { SENT_SETTLE, type ContactFormProps } from './ContactForm'

// Reduced motion as Motion reports it (the form reads reducedMotionNow when the sent card mounts)
let reduced = false
vi.mock('./motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./motion')>()),
  reducedMotionNow: () => reduced,
}))

// The real useActionState runs; only the server action is replaced
const action = vi.fn<(prev: ContactState, formData: FormData) => Promise<ContactState>>()
vi.mock('@/lib/actions/contact', () => ({
  submitContactAction: (prev: ContactState, formData: FormData) => action(prev, formData),
}))

const form = CONTACT_CONTENT_DEFAULTS.form
const E = form.errors

function deferred() {
  let resolve!: (state: ContactState) => void
  const promise = new Promise<ContactState>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

type Options = Partial<Omit<ContactFormProps, 'copy'>> & { copy?: Partial<ContactFormProps['copy']> }

function renderForm({ copy, ...props }: Options = {}) {
  return render(
    <ContactForm
      source="closing"
      idPrefix="c"
      copy={{ form, replyTime: '', privacyUrl: '', contactEmail: undefined, ...copy }}
      {...props}
    />,
  )
}

async function fillValid(user: ReturnType<typeof userEvent.setup>, p = 'c') {
  await user.type(document.getElementById(`${p}-name`)!, 'Ann Lee')
  await user.type(document.getElementById(`${p}-email`)!, 'ann@example.com')
  await user.type(document.getElementById(`${p}-message`)!, 'We need access for our team.')
}

const submitButton = () => screen.getByRole('button', { name: /send to dxt|sending|try again/i })

beforeEach(() => {
  action.mockReset()
  reduced = false
})

describe('ContactForm', () => {
  describe('markup', () => {
    it('shadcn parts: the form sits in a Card, fields are Input/Textarea/Label, the submit is the dxPrimary Button', () => {
      const { container } = renderForm()
      const card = container.querySelector('[data-slot="card"]')!
      expect(card.querySelector('form')).not.toBeNull()
      expect(card).toHaveClass('rounded-[32px]', 'gap-0', 'py-0')
      for (const id of ['c-name', 'c-email']) {
        const el = document.getElementById(id)!
        expect(el).toHaveAttribute('data-slot', 'input')
        // 16px at every width (no md:text-sm), the shadcn ring off, invalid in #b42318
        expect(el).toHaveClass('text-base', 'md:text-base', 'shadow-none', 'focus-visible:ring-0', 'aria-invalid:border-[#b42318]')
        expect(el).not.toHaveClass('md:text-sm')
        expect(el).not.toHaveClass('fld')
      }
      const msg = document.getElementById('c-message')!
      expect(msg).toHaveAttribute('data-slot', 'textarea')
      expect(msg).toHaveClass('rounded-[22px]', 'resize-none', 'max-h-80', 'min-h-32')
      expect(msg).toHaveAttribute('rows', '4')
      expect(container.querySelector('label[for="c-name"]')).toHaveAttribute('data-slot', 'label')
      const submit = submitButton()
      expect(submit).toHaveAttribute('data-slot', 'button')
      expect(submit).toHaveAttribute('type', 'submit')
      expect(submit).toHaveClass('bg-primary', 'rounded-full', 'h-[52px]', 'focus-visible:ring-0', 'prs')
      expect(submit).not.toHaveClass('fbtn')
      expect(submit).not.toHaveAttribute('disabled')
    })

    it('the Card is the white card on the dark Contact band: no edge, a deep offset shadow, 680px wide (640 from 1024), left-aligned; the submit sits right', () => {
      const { container } = renderForm()
      const card = container.querySelector('[data-slot="card"]')!
      expect(card).toHaveClass('w-full', 'max-w-[680px]', 'lg:max-w-[640px]', 'border-0', 'rounded-[32px]')
      expect(card).toHaveClass('shadow-[0_32px_64px_-28px_rgba(0,0,0,0.7)]')
      expect(card).not.toHaveClass('mx-auto', 'border', 'shadow-none', 'shadow-sm')
      expect(submitButton()).toHaveClass('ml-auto')
    })

    it('has one variant only: no hero bar, heading or h- ids', () => {
      const { container } = renderForm()
      expect(container.querySelector('.fbar, .fslot-h, .fnote-h, #talk, [id^="h-"]')).toBeNull()
      expect(container.firstElementChild).toHaveClass('light', 'fslot-c')
    })

    it('closing: the form is named by #contact-h and has no heading of its own', () => {
      const { container } = renderForm()
      expect(container.querySelector('form')).toHaveAttribute('aria-labelledby', 'contact-h')
      expect(screen.queryByRole('heading')).not.toBeInTheDocument()
      expect(screen.getByLabelText(/^Name/)).toHaveAttribute('id', 'c-name')
    })

    it('sets the length limits, autocomplete and required on the fields', () => {
      renderForm()
      const name = screen.getByLabelText(/^Name/)
      const email = screen.getByLabelText(/^Work email/)
      const message = screen.getByLabelText(/^What do you need/)
      expect(name).toHaveAttribute('maxLength', '100')
      expect(email).toHaveAttribute('maxLength', '255')
      expect(message).toHaveAttribute('maxLength', '5000')
      expect(name).toHaveAttribute('autocomplete', 'name')
      expect(email).toHaveAttribute('type', 'email')
      for (const field of [name, email, message]) expect(field).toBeRequired()
    })

    it('posts a hidden source and a honeypot that people, autofill and assistive tech skip', () => {
      const { container } = renderForm()
      expect(container.querySelector('input[type=hidden][name=source]')).toHaveValue('closing')
      expect(container.querySelector('input[name=company]')).toBeNull()
      const trap = container.querySelector(`input[name=${CONTACT_HONEYPOT_FIELD}]`)!
      expect(trap).toHaveAttribute('tabindex', '-1')
      // not a profile autocomplete token, and password managers are told to skip it
      expect(trap).toHaveAttribute('autocomplete', 'new-password')
      expect(trap).toHaveAttribute('data-1p-ignore')
      expect(trap).toHaveAttribute('data-lpignore', 'true')
      expect(trap).toHaveAttribute('data-bwignore')
      // display:none (the hidden attribute), which autofill does not fill
      expect(trap.parentElement).toHaveAttribute('hidden')
    })

    it('turns off browser validation bubbles (errors are drawn inline)', () => {
      const { container } = renderForm()
      expect(container.querySelector('form')).toHaveAttribute('novalidate')
    })
  })

  describe('notes', () => {
    it('hides the reply note while contact.replyTime is empty', () => {
      renderForm()
      expect(screen.getByText('* Required')).toBeInTheDocument()
      expect(screen.queryByText(/We reply within/)).not.toBeInTheDocument()
    })

    it('shows the reply note with the reply time filled in', () => {
      renderForm({ copy: { replyTime: '2 working days' } })
      expect(screen.getByText('We reply within 2 working days.')).toBeInTheDocument()
      // the notes sit on the dark Contact band outside the card: the dark recipe (.dk: light ink,
      // white links, the accent focus ring) inside the form's .light slot
      const notes = screen.getByText('We reply within 2 working days.').closest('p')!
      expect(notes).toHaveClass('dk', 'fnote')
      expect(notes.closest('.light')).toHaveClass('fslot-c')
    })

    it('shows the privacy lead and link only with both a URL and link text', () => {
      const { unmount } = renderForm({
        copy: { privacyUrl: 'https://dxt.example/privacy', form: { ...form, privacyLinkText: 'Privacy policy' } },
      })
      expect(screen.getByText(/How we use your details:/)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', 'https://dxt.example/privacy')
      unmount()

      renderForm({ copy: { privacyUrl: 'https://dxt.example/privacy' } }) // link text '' (seed)
      expect(screen.queryByText(/How we use your details/)).not.toBeInTheDocument()
    })

    it.each(['javascript:alert(1)', '//evil.example/privacy'])(
      'hides the privacy line when the URL fails the CMS link rule (%s)',
      (privacyUrl) => {
        renderForm({ copy: { privacyUrl, form: { ...form, privacyLinkText: 'Privacy policy' } } })
        expect(screen.queryByRole('link', { name: 'Privacy policy' })).not.toBeInTheDocument()
        expect(screen.queryByText(/How we use your details/)).not.toBeInTheDocument()
      },
    )

    it('hides the privacy line when the URL is empty', () => {
      renderForm({ copy: { form: { ...form, privacyLinkText: 'Privacy policy' } } })
      expect(screen.queryByRole('link', { name: 'Privacy policy' })).not.toBeInTheDocument()
    })

    it('closing: draws no notes line when the reply and privacy lines are both hidden', () => {
      const { container } = renderForm()
      expect(container.querySelector('.fnote')).not.toBeInTheDocument()
      // the required note sits inside the card instead
      expect(within(container.querySelector('form')!).getByText('* Required')).toBeInTheDocument()
    })
  })

  describe('client validation', () => {
    it('an empty submit shows every inline error, focuses Name and never calls the action', async () => {
      const user = userEvent.setup()
      renderForm()
      await user.click(submitButton())

      const name = screen.getByLabelText(/^Name/)
      expect(name).toHaveAttribute('aria-invalid', 'true')
      expect(name).toHaveAttribute('aria-describedby', 'c-name-err')
      expect(document.getElementById('c-name-err')).toHaveTextContent(E.name)
      expect(document.getElementById('c-email-err')).toHaveTextContent(E.emailEmpty)
      expect(document.getElementById('c-message-err')).toHaveTextContent(E.message)
      await waitFor(() => expect(name).toHaveFocus())
      expect(action).not.toHaveBeenCalled()
    })

    it('rejects a malformed email and a message under 10 characters, focusing the first', async () => {
      const user = userEvent.setup()
      renderForm()
      await user.type(screen.getByLabelText(/^Name/), 'Ann')
      await user.type(screen.getByLabelText(/^Work email/), 'ann@example')
      await user.type(screen.getByLabelText(/^What do you need/), 'Too short')
      await user.click(submitButton())

      expect(screen.getByLabelText(/^Name/)).toHaveAttribute('aria-invalid', 'false')
      expect(document.getElementById('c-email-err')).toHaveTextContent(E.emailFormat)
      expect(document.getElementById('c-message-err')).toHaveTextContent(E.message)
      await waitFor(() => expect(screen.getByLabelText(/^Work email/)).toHaveFocus())
      expect(action).not.toHaveBeenCalled()
    })

    it('treats whitespace-only fields as empty', async () => {
      const user = userEvent.setup()
      renderForm()
      await user.type(screen.getByLabelText(/^Name/), '   ')
      await user.click(submitButton())
      expect(document.getElementById('c-name-err')).toHaveTextContent(E.name)
      expect(action).not.toHaveBeenCalled()
    })

    it('clears a message as soon as the field is fixed', async () => {
      const user = userEvent.setup()
      renderForm()
      await user.click(submitButton())
      expect(document.getElementById('c-name-err')).toBeInTheDocument()
      await user.type(screen.getByLabelText(/^Name/), 'A')
      expect(document.getElementById('c-name-err')).not.toBeInTheDocument()
      expect(screen.getByLabelText(/^Name/)).not.toHaveAttribute('aria-describedby')
    })

    it('checks a field on blur once it has been typed in (not before)', async () => {
      const user = userEvent.setup()
      renderForm()
      await user.click(screen.getByLabelText(/^Work email/))
      await user.tab()
      expect(document.getElementById('c-email-err')).not.toBeInTheDocument()

      await user.type(screen.getByLabelText(/^Work email/), 'ann@')
      await user.tab()
      expect(document.getElementById('c-email-err')).toHaveTextContent(E.emailFormat)
    })
  })

  describe('sending', () => {
    it('posts the fields, source and honeypot once; the button is aria-disabled and says Sending…', async () => {
      const user = userEvent.setup()
      const pending = deferred()
      action.mockReturnValueOnce(pending.promise)
      renderForm()
      await fillValid(user)
      await user.click(submitButton())

      await waitFor(() => expect(submitButton()).toHaveAttribute('aria-disabled', 'true'))
      expect(submitButton()).toHaveTextContent(form.sending)
      expect(submitButton()).not.toBeDisabled() // focus stays on it
      expect(screen.getByLabelText(/^Name/)).toHaveAttribute('readonly')
      expect(screen.getByLabelText(/^Name/)).toHaveAttribute('aria-disabled', 'true')
      expect(document.querySelector('[aria-live=polite]')).toHaveTextContent(form.sending)

      // Clicks and Enter while sending are ignored
      await user.click(submitButton())
      await user.type(screen.getByLabelText(/^Name/), '{Enter}')
      expect(action).toHaveBeenCalledTimes(1)

      const data = action.mock.calls[0][1]
      expect(data.get('name')).toBe('Ann Lee')
      expect(data.get('email')).toBe('ann@example.com')
      expect(data.get('message')).toBe('We need access for our team.')
      expect(data.get('source')).toBe('closing')
      expect(data.get(CONTACT_HONEYPOT_FIELD)).toBe('')

      await act(async () => pending.resolve({ status: 'error', values: { name: 'Ann Lee', email: 'ann@example.com', message: 'We need access for our team.' } }))
    })
  })

  describe('sent', () => {
    const sentValues = { name: 'Ann Lee', email: 'ann@example.com', message: 'We need access for our team.' }

    async function send(options: Options = {}, result: ContactState = { status: 'success', values: sentValues }) {
      const user = userEvent.setup()
      action.mockResolvedValueOnce(result)
      const utils = renderForm(options)
      await fillValid(user, options.idPrefix ?? 'c')
      await user.click(submitButton())
      const card = await screen.findByRole('group')
      return { user, card, ...utils }
    }

    it('replaces the form with the sent card and focuses it', async () => {
      const { card } = await send()
      expect(card).toHaveAttribute('id', 'c-sent')
      expect(card).toHaveAttribute('aria-labelledby', 'c-sent-t')
      expect(card).toHaveAccessibleName("Thanks, Ann Lee. Your message is with the DxT team.")
      expect(screen.queryByRole('form')).not.toBeInTheDocument()
      await waitFor(() => expect(card).toHaveFocus())
      expect(card.querySelector('.ck')).toBeInTheDocument()
    })

    it('the sent card is the form card\'s white on the dark band (.sc-c: its radius and shadow)', async () => {
      const { card } = await send()
      expect(card).toHaveClass('scard', 'sc', 'sc-c')
      // its own entrance (landing.css .sc-c: the white never fades), not the generic fade-in .pop
      expect(card).not.toHaveClass('pop')
    })

    it('says when we reply once contact.replyTime is set', async () => {
      const { card } = await send({ copy: { replyTime: '2 working days' } })
      expect(card).toHaveTextContent("We'll reply to ann@example.com within 2 working days.")
    })

    it('uses sentTitleNoName and sentBodyNoEmail when the echoed values are empty', async () => {
      const { card } = await send(
        { copy: { replyTime: '2 working days' } },
        { status: 'success', values: { name: '', email: '', message: '' } },
      )
      expect(card).toHaveAccessibleName(
        "Thanks. Your message is with the DxT team. We'll reply to the email you gave within 2 working days.",
      )
    })

    it('dispatches a bubbling dx:sent event with the source', async () => {
      const onSent = vi.fn()
      document.addEventListener('dx:sent', onSent)
      await send()
      document.removeEventListener('dx:sent', onSent)
      expect(onSent).toHaveBeenCalledTimes(1)
      expect((onSent.mock.calls[0][0] as CustomEvent).detail).toEqual({ source: 'closing' })
    })

    it('"Send another message" brings back an empty form and focuses Name', async () => {
      const { user } = await send()
      const again = screen.getByRole('button', { name: form.sendAnother })
      // the dx link Button (no hand-written .again)
      expect(again).toHaveAttribute('data-slot', 'button')
      expect(again).toHaveAttribute('type', 'button')
      expect(again).not.toHaveClass('again')
      await user.click(again)
      const name = screen.getByLabelText(/^Name/)
      expect(name).toHaveValue('')
      expect(screen.getByLabelText(/^Work email/)).toHaveValue('')
      expect(screen.getByLabelText(/^What do you need/)).toHaveValue('')
      expect(submitButton()).toHaveTextContent(form.submit)
      await waitFor(() => expect(name).toHaveFocus())
    })

    describe('the settle from the form to the sent card', () => {
      type FakeAnimation = { cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null }
      let anims: FakeAnimation[]
      const animate = vi.fn<(frames: Keyframe[], timing: KeyframeAnimationOptions) => FakeAnimation>(() => {
        const anim: FakeAnimation = { cancel: vi.fn(), onfinish: null }
        anims.push(anim)
        return anim
      })

      beforeEach(() => {
        anims = []
        animate.mockClear()
        Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: animate })
        // Layout: the slot is 421.625px while the form shows (card 300px + its notes), 96px around the sent card
        const real = Element.prototype.getBoundingClientRect
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
          if (this.classList.contains('light')) {
            return new DOMRect(0, 0, 640, this.querySelector('#c-sent') ? 96 : 421.625)
          }
          if (this.getAttribute('data-slot') === 'card') return new DOMRect(0, 0, 640, 300)
          return real.call(this)
        })
      })

      afterEach(() => {
        vi.restoreAllMocks()
        // @ts-expect-error test stub cleanup
        delete Element.prototype.animate
      })

      const slotOf = (container: HTMLElement) => container.querySelector<HTMLElement>('.light')!

      it('animates the slot once, from the exact sending height to the sent card\'s, on the card\'s ease-out', async () => {
        const { container, card } = await send()
        const slot = slotOf(container)
        expect(animate).toHaveBeenCalledTimes(1)
        expect(animate.mock.contexts[0]).toBe(slot)
        const [frames, timing] = animate.mock.calls[0]
        // fractional, not rounded: a rounded-up start would grow the section by a pixel
        expect(frames).toEqual([{ height: '421.625px' }, { height: '96px' }])
        expect(timing).toEqual({ duration: SENT_SETTLE.ms, easing: 'cubic-bezier(.16,1,.3,1)' })
        expect(timing.fill).toBeUndefined()
        // nothing holds the slot open: no min-height, and the animation keeps no fill
        expect(slot.style.minHeight).toBe('')
        await waitFor(() => expect(card).toHaveFocus())
      })

      it('while it settles the white layer runs from the form card\'s height (300) to the sent card\'s (96)', async () => {
        const { container } = await send()
        const slot = slotOf(container)
        expect(slot).toHaveClass('fslot-settle')
        const k = Number(slot.style.getPropertyValue('--sk'))
        const c = parseFloat(slot.style.getPropertyValue('--sc'))
        // height = k * slot height + c: the form card's at the start, the sent card's at the end
        expect(k * 421.625 + c).toBeCloseTo(300, 6)
        expect(k * 96 + c).toBeCloseTo(96, 6)
      })

      it('after it finishes the slot is the card\'s: no settle layer, no min-height, nothing held', async () => {
        const { container } = await send()
        const slot = slotOf(container)
        act(() => anims[0].onfinish!())
        expect(slot).not.toHaveClass('fslot-settle')
        expect(slot.style.minHeight).toBe('')
        expect(slot.style.getPropertyValue('--sk')).toBe('')
        expect(slot.style).toHaveLength(0)
      })

      it('reduced motion: no animation, the sent card\'s height at once', async () => {
        reduced = true
        const { container, card } = await send()
        expect(animate).not.toHaveBeenCalled()
        const slot = slotOf(container)
        expect(slot).not.toHaveClass('fslot-settle')
        expect(slot.style).toHaveLength(0)
        await waitFor(() => expect(card).toHaveFocus())
      })

      it('.rm on the page: no animation either', async () => {
        const user = userEvent.setup()
        action.mockResolvedValueOnce({ status: 'success', values: sentValues })
        render(
          <div className="dx rm">
            <ContactForm source="closing" idPrefix="c" copy={{ form, replyTime: '', privacyUrl: '' }} />
          </div>,
        )
        await fillValid(user)
        await user.click(submitButton())
        await screen.findByRole('group')
        expect(animate).not.toHaveBeenCalled()
      })

      it('a new width mid-settle cancels it and lets the card size the slot; the same width does not', async () => {
        const { container } = await send()
        const slot = slotOf(container)
        act(() => {
          window.dispatchEvent(new Event('resize'))
        })
        expect(anims[0].cancel).not.toHaveBeenCalled()
        const width = window.innerWidth
        act(() => {
          window.innerWidth = width + 40
          window.dispatchEvent(new Event('resize'))
        })
        window.innerWidth = width
        expect(anims[0].cancel).toHaveBeenCalledTimes(1)
        expect(slot).not.toHaveClass('fslot-settle')
      })

      it('"Send another" mid-settle cancels it', async () => {
        const { user, container } = await send()
        await user.click(screen.getByRole('button', { name: form.sendAnother }))
        expect(anims[0].cancel).toHaveBeenCalledTimes(1)
        expect(slotOf(container)).not.toHaveClass('fslot-settle')
        expect(screen.getByLabelText(/^Name/)).toBeInTheDocument()
      })

      it('unmounting mid-settle cancels it', async () => {
        const { unmount } = await send()
        unmount()
        expect(anims[0].cancel).toHaveBeenCalledTimes(1)
      })
    })

    it('announces the send instead of moving focus when the visitor has moved on', async () => {
      const user = userEvent.setup()
      const pending = deferred()
      action.mockReturnValueOnce(pending.promise)
      render(
        <>
          <button type="button">Elsewhere</button>
          <ContactForm source="closing" idPrefix="c" copy={{ form, replyTime: '', privacyUrl: '' }} />
        </>,
      )
      await fillValid(user)
      await user.click(submitButton())
      screen.getByRole('button', { name: 'Elsewhere' }).focus()
      await act(async () => pending.resolve({ status: 'success', values: sentValues }))

      expect(screen.getByRole('button', { name: 'Elsewhere' })).toHaveFocus()
      expect(document.querySelector('[aria-live=polite]')).toHaveTextContent(
        'Thanks, Ann Lee. Your message is with the DxT team.',
      )
    })
  })

  describe('server results', () => {
    async function submitWith(result: ContactState, options: Options = {}) {
      const user = userEvent.setup()
      action.mockResolvedValueOnce(result)
      renderForm(options)
      await fillValid(user)
      await user.click(submitButton())
      await waitFor(() => expect(submitButton()).toHaveAttribute('aria-disabled', 'false'))
      return user
    }

    it('maps server error keys to the CMS copy and focuses the first invalid field', async () => {
      await submitWith({
        status: 'invalid',
        fieldErrors: { email: 'invalidEmail', message: 'tooShort' },
        values: { name: 'Ann Lee', email: 'ann@bad', message: 'short' },
      })
      expect(document.getElementById('c-name-err')).not.toBeInTheDocument()
      expect(document.getElementById('c-email-err')).toHaveTextContent(E.emailFormat)
      expect(document.getElementById('c-message-err')).toHaveTextContent(E.message)
      await waitFor(() => expect(screen.getByLabelText(/^Work email/)).toHaveFocus())
      // the fields are refilled from the echoed values
      expect(screen.getByLabelText(/^Work email/)).toHaveValue('ann@bad')
      expect(screen.getByLabelText(/^What do you need/)).toHaveValue('short')
    })

    it('maps required to each field’s empty copy and tooLong to the field’s own copy', async () => {
      await submitWith({
        status: 'invalid',
        fieldErrors: { name: 'tooLong', email: 'required', message: 'tooLong' },
        values: { name: 'x', email: '', message: 'y' },
      })
      expect(document.getElementById('c-name-err')).toHaveTextContent(E.name)
      expect(document.getElementById('c-email-err')).toHaveTextContent(E.emailEmpty)
      expect(document.getElementById('c-message-err')).toHaveTextContent(E.message)
    })

    it('error with a contact email: the sentence links the address; the button says Try again', async () => {
      await submitWith(
        { status: 'error', values: { name: 'Ann Lee', email: 'ann@example.com', message: 'We need access for our team.' } },
        { copy: { contactEmail: 'hello@dxt.example' } },
      )
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent("We couldn't send your message. Try again, or email us at hello@dxt.example.")
      expect(within(alert).getByRole('link', { name: 'hello@dxt.example' })).toHaveAttribute(
        'href',
        'mailto:hello@dxt.example',
      )
      expect(submitButton()).toHaveTextContent(form.retry)
      expect(screen.getByLabelText(/^What do you need/)).toHaveValue('We need access for our team.')
    })

    it('error without a contact email: the no-email sentence and no link', async () => {
      await submitWith({ status: 'error', values: { name: 'Ann', email: 'ann@example.com', message: 'We need access.' } })
      const alert = screen.getByRole('alert')
      expect(alert).toHaveTextContent(form.errorNoEmail)
      expect(within(alert).queryByRole('link')).not.toBeInTheDocument()
    })

    it('rate limited with a contact email', async () => {
      await submitWith(
        { status: 'rateLimited', values: { name: 'Ann', email: 'ann@example.com', message: 'We need access.' } },
        { copy: { contactEmail: 'hello@dxt.example' } },
      )
      expect(screen.getByRole('alert')).toHaveTextContent(
        "You've sent several messages in a short time. Wait a few minutes and try again, or email us at hello@dxt.example.",
      )
      expect(screen.getByRole('link', { name: 'hello@dxt.example' })).toBeInTheDocument()
    })

    it('rate limited without a contact email', async () => {
      await submitWith({ status: 'rateLimited', values: { name: 'Ann', email: 'ann@example.com', message: 'We need access.' } })
      expect(screen.getByRole('alert')).toHaveTextContent(form.rateLimitedNoEmail)
      expect(screen.queryByRole('link')).not.toBeInTheDocument()
    })

    describe('a failed request (the action rejects)', () => {
      async function submitRejected(options: Options = {}) {
        const user = userEvent.setup()
        action.mockRejectedValueOnce(new TypeError('Failed to fetch'))
        renderForm(options)
        await fillValid(user)
        await user.click(submitButton())
        await waitFor(() => expect(submitButton()).toHaveAttribute('aria-disabled', 'false'))
        return user
      }

      it('with a contact email: shows the error sentence, refills the fields and offers Try again', async () => {
        await submitRejected({ copy: { contactEmail: 'hello@dxt.example' } })
        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent("We couldn't send your message. Try again, or email us at hello@dxt.example.")
        expect(within(alert).getByRole('link', { name: 'hello@dxt.example' })).toHaveAttribute(
          'href',
          'mailto:hello@dxt.example',
        )
        expect(screen.getByRole('form')).toBeInTheDocument()
        expect(screen.getByLabelText(/^Name/)).toHaveValue('Ann Lee')
        expect(screen.getByLabelText(/^Work email/)).toHaveValue('ann@example.com')
        expect(screen.getByLabelText(/^What do you need/)).toHaveValue('We need access for our team.')
        expect(submitButton()).toHaveTextContent(form.retry)
      })

      it('without a contact email: the no-email sentence, and the retry can still send', async () => {
        const user = await submitRejected()
        const alert = screen.getByRole('alert')
        expect(alert).toHaveTextContent(form.errorNoEmail)
        expect(within(alert).queryByRole('link')).not.toBeInTheDocument()
        expect(screen.getByLabelText(/^What do you need/)).toHaveValue('We need access for our team.')
        expect(submitButton()).toHaveTextContent(form.retry)

        action.mockResolvedValueOnce({ status: 'success', values: { name: 'Ann Lee', email: 'ann@example.com', message: 'We need access for our team.' } })
        await user.click(submitButton())
        expect(await screen.findByRole('group')).toHaveAttribute('id', 'c-sent')
        expect(action).toHaveBeenCalledTimes(2)
      })
    })

    it('hides the error while the retry is sending', async () => {
      const user = await submitWith({ status: 'error', values: { name: 'Ann', email: 'ann@example.com', message: 'We need access.' } })
      const pending = deferred()
      action.mockReturnValueOnce(pending.promise)
      await user.click(submitButton())
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
      await act(async () => pending.resolve({ status: 'success', values: { name: 'Ann', email: 'ann@example.com', message: 'We need access.' } }))
    })
  })

  describe('accessibility', () => {
    it('has no axe violations: idle, invalid and sent', async () => {
      const user = userEvent.setup()
      action.mockResolvedValueOnce({ status: 'success', values: { name: 'Ann', email: 'ann@example.com', message: 'We need access.' } })
      const { container } = render(
        <main>
          <h2 id="contact-h">Contact DxT</h2>
          <ContactForm source="closing" idPrefix="c" copy={{ form, replyTime: '', privacyUrl: '' }} />
        </main>,
      )
      expect(await axe(container)).toHaveNoViolations()

      await user.click(submitButton())
      expect(await axe(container)).toHaveNoViolations()

      await fillValid(user)
      await user.click(submitButton())
      await screen.findByRole('group')
      expect(await axe(container)).toHaveNoViolations()
    })
  })
})
