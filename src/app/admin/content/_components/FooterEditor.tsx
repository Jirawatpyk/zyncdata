'use client'

import { useEffect } from 'react'
import { useForm, useFieldArray, type SubmitHandler, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import {
  footerInputSchema,
  type FooterContent,
  type FooterInput,
} from '@/lib/validations/content'
import { useUpdateSection } from '@/lib/admin/mutations/content'
import CopyFieldset, { type CopyFieldDef } from './CopyFieldset'

type Field = CopyFieldDef<FooterInput>

const BRAND_FIELDS: Field[] = [
  { name: 'descriptor', label: 'Text beside the DxT wordmark', hint: 'Shown in the header and the footer.' },
]

const NAV_FIELDS: Field[] = [
  { name: 'nav.systems', label: 'Systems link' },
  { name: 'nav.contact', label: 'Contact link' },
  { name: 'nav.signIn', label: 'Sign in link', hint: 'Keep it short (about 14 characters) so the header fits on phones.' },
  { name: 'nav.mySystems', label: 'Your systems link (signed in)', hint: 'Keep it short (about 14 characters).' },
]

const HELP_FIELDS: Field[] = [
  { name: 'signInHelp', label: 'Sign-in help', hint: 'Followed by the contact email.' },
  { name: 'signInHelpNoEmail', label: 'Sign-in help (no contact email set)' },
  { name: 'signInHelpLink', label: 'Link to the contact form (no contact email set)' },
  {
    name: 'privacyLinkText',
    label: 'Privacy link text',
    hint: 'Shown only when the privacy policy URL is set in the Contact section.',
  },
]

/** Form values: the app shape with contactEmail as '' when not set */
function toFormValues(content: FooterContent): FooterInput {
  return { ...structuredClone(content), contactEmail: content.contactEmail ?? '' }
}

interface FooterEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  content: FooterContent
}

export default function FooterEditor({ open, onOpenChange, content }: FooterEditorProps) {
  const updateSection = useUpdateSection()

  const form = useForm<FooterInput>({
    resolver: zodResolver(footerInputSchema) as Resolver<FooterInput>,
    defaultValues: toFormValues(content),
  })

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'links',
  })

  useEffect(() => {
    if (open) {
      form.reset(toFormValues(content))
    }
  }, [open, content, form])

  const onSubmit: SubmitHandler<FooterInput> = async (data) => {
    try {
      // Send camelCase to API — API route handles reverse transform to snake_case for DB
      await updateSection.mutateAsync({
        section: 'footer',
        content: {
          ...data,
          contactEmail: data.contactEmail || undefined,
        },
      })
      onOpenChange(false)
    } catch {
      // Error handled by mutation's onError
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-[600px]" data-testid="footer-editor-dialog">
        <DialogHeader>
          <DialogTitle>Edit Footer Section</DialogTitle>
          <DialogDescription>
            Update the footer, the header navigation labels and the contact email.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            data-testid="footer-editor-form"
          >
            <FormField
              control={form.control}
              name="copyright"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Copyright *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="2026 zyncdata. All rights reserved."
                      data-testid="footer-copyright-input"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="contactEmail"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Contact Email</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      placeholder="contact@example.com"
                      data-testid="footer-email-input"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    Used on the page for &quot;Prefer email?&quot;, error messages and sign-in help. Leave empty to hide those lines.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <CopyFieldset legend="Brand" fields={BRAND_FIELDS} testIdPrefix="footer" />
            <CopyFieldset legend="Navigation labels" fields={NAV_FIELDS} testIdPrefix="footer" collapsible />
            <CopyFieldset legend="Sign-in help and privacy" fields={HELP_FIELDS} testIdPrefix="footer" collapsible />

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Links</h3>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => append({ label: '', url: '' })}
                  data-testid="add-link-button"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add Link
                </Button>
              </div>

              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="flex items-start gap-2"
                  data-testid={`link-item-${index}`}
                >
                  <FormField
                    control={form.control}
                    name={`links.${index}.label`}
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormControl>
                          <Input placeholder="Label" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`links.${index}.url`}
                    render={({ field }) => (
                      <FormItem className="flex-1">
                        <FormControl>
                          <Input placeholder="https://… or /path" data-testid={`footer-link-url-${index}`} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => remove(index)}
                    className="mt-1"
                    data-testid={`remove-link-${index}`}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                    <span className="sr-only">Remove link {index + 1}</span>
                  </Button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                data-testid="footer-cancel-button"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || !form.formState.isDirty}
                data-testid="footer-submit-button"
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
