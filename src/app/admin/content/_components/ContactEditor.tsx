'use client'

import { useEffect } from 'react'
import { useForm, type SubmitHandler, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Form } from '@/components/ui/form'
import { Button } from '@/components/ui/button'
import { Loader2 } from 'lucide-react'
import {
  contactInputSchema,
  CONTACT_CONTENT_DEFAULTS,
  type ContactContent,
} from '@/lib/validations/content'
import { useUpdateSection } from '@/lib/admin/mutations/content'
import CopyFieldset, { type CopyFieldDef } from './CopyFieldset'

type Field = CopyFieldDef<ContactContent>

const F = CONTACT_CONTENT_DEFAULTS.form

const FACT_FIELDS: Field[] = [
  {
    name: 'replyTime',
    label: 'Reply time',
    hint: 'For example "2 working days". Lines that mention the reply time stay hidden while this is empty.',
  },
  {
    name: 'privacyUrl',
    label: 'Privacy policy URL',
    hint: 'A full https:// address. A privacy link appears only when this URL and its link text are both set: fill in "Privacy link text" under Form labels and notes, and in the Footer section.',
  },
]

const SECTION_FIELDS: Field[] = [
  { name: 'heading', label: 'Heading' },
  { name: 'lead', label: 'Lead', multiline: true },
  {
    name: 'emailLead',
    label: 'Email lead-in',
    hint: 'Followed by the contact email from the Footer section; hidden when no email is set.',
  },
]

// form.heading is not listed: it named the hero's form, and the landing now has one form, in the
// closing section (named by the section heading). It stays in the schema and is kept on save.
const FORM_FIELDS: Field[] = [
  { name: 'form.nameLabel', label: 'Name label' },
  { name: 'form.emailLabel', label: 'Email label' },
  { name: 'form.messageLabel', label: 'Message label' },
  { name: 'form.namePlaceholder', label: 'Name placeholder', hint: 'Optional.' },
  { name: 'form.emailPlaceholder', label: 'Email placeholder', hint: 'Optional.' },
  { name: 'form.messagePlaceholder', label: 'Message placeholder', hint: 'Optional.' },
  { name: 'form.submit', label: 'Send button' },
  { name: 'form.sending', label: 'Send button while sending' },
  { name: 'form.retry', label: 'Send button after an error' },
  { name: 'form.requiredNote', label: 'Required-fields note' },
  { name: 'form.replyNote', label: 'Reply-time note', template: F.replyNote },
  { name: 'form.privacyLead', label: 'Privacy lead-in' },
  { name: 'form.privacyLinkText', label: 'Privacy link text', hint: 'Shown only when the privacy policy URL is set.' },
]

const SENT_FIELDS: Field[] = [
  { name: 'form.sentTitle', label: 'Title', template: F.sentTitle },
  { name: 'form.sentTitleNoName', label: 'Title without a name' },
  { name: 'form.sentBody', label: 'Body', template: F.sentBody, multiline: true },
  { name: 'form.sentBodyNoEmail', label: 'Body without an email', template: F.sentBodyNoEmail, multiline: true },
  { name: 'form.sendAnother', label: 'Send another link' },
]

const ERROR_FIELDS: Field[] = [
  { name: 'form.error', label: 'Send failed', template: F.error, multiline: true },
  { name: 'form.rateLimited', label: 'Too many messages', template: F.rateLimited, multiline: true },
  {
    name: 'form.errorNoEmail',
    label: 'Send failed (no contact email set)',
    multiline: true,
  },
  {
    name: 'form.rateLimitedNoEmail',
    label: 'Too many messages (no contact email set)',
    multiline: true,
  },
]

const FIELD_ERROR_FIELDS: Field[] = [
  { name: 'form.errors.name', label: 'Name missing' },
  { name: 'form.errors.emailEmpty', label: 'Email missing' },
  { name: 'form.errors.emailFormat', label: 'Email not valid' },
  { name: 'form.errors.message', label: 'Message missing' },
]

interface ContactEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  content: ContactContent
}

export default function ContactEditor({ open, onOpenChange, content }: ContactEditorProps) {
  const updateSection = useUpdateSection()

  const form = useForm<ContactContent>({
    resolver: zodResolver(contactInputSchema) as Resolver<ContactContent>,
    defaultValues: structuredClone(content),
  })

  useEffect(() => {
    if (open) {
      form.reset(structuredClone(content))
    }
  }, [open, content, form])

  const onSubmit: SubmitHandler<ContactContent> = async (data) => {
    try {
      await updateSection.mutateAsync({
        section: 'contact',
        content: data as unknown as Record<string, unknown>,
      })
      onOpenChange(false)
    } catch {
      // Error handled by mutation's onError
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-[600px]" data-testid="contact-editor-dialog">
        <DialogHeader>
          <DialogTitle>Edit Contact Section</DialogTitle>
          <DialogDescription>
            Update the contact form and the closing contact section. The contact email is set in the Footer section.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            data-testid="contact-editor-form"
          >
            <CopyFieldset legend="Facts" fields={FACT_FIELDS} testIdPrefix="contact" />
            <CopyFieldset legend="Closing section" fields={SECTION_FIELDS} testIdPrefix="contact" />
            <CopyFieldset legend="Form labels and notes" fields={FORM_FIELDS} testIdPrefix="contact" collapsible />
            <CopyFieldset legend="After sending" fields={SENT_FIELDS} testIdPrefix="contact" collapsible />
            <CopyFieldset legend="Send errors" fields={ERROR_FIELDS} testIdPrefix="contact" collapsible />
            <CopyFieldset
              legend="Field errors"
              description="Shown under a field when it is empty or not valid."
              fields={FIELD_ERROR_FIELDS}
              testIdPrefix="contact"
              collapsible
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                data-testid="contact-cancel-button"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || !form.formState.isDirty}
                data-testid="contact-submit-button"
              >
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
