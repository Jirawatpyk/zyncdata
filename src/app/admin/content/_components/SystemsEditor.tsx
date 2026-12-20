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
  systemsInputSchema,
  SYSTEMS_COPY_DEFAULTS as D,
  type SystemsContent,
} from '@/lib/validations/content'
import { useUpdateSection } from '@/lib/admin/mutations/content'
import CopyFieldset, { type CopyFieldDef } from './CopyFieldset'

type Field = CopyFieldDef<SystemsContent>

const SECTION_FIELDS: Field[] = [
  { name: 'heading', label: 'Heading' },
  { name: 'subtitle', label: 'Subtitle', multiline: true },
  { name: 'signedOutNote', label: 'Signed-out note', hint: 'Shown above the list to visitors who are not signed in, next to the Sign in link.' },
  { name: 'signInCta', label: 'Card action when signed out' },
  { name: 'openCta', label: 'Featured card action (signed in)', hint: 'The button on each business line\'s featured system; it opens the system in a new tab.' },
  { name: 'newTab', label: 'New-tab notice (screen readers)' },
]

const EMPTY_FIELDS: Field[] = [
  { name: 'empty', label: 'Message when there are no systems' },
  { name: 'emptyLink', label: 'Contact link text' },
]

const ARIA_FIELDS: Field[] = [
  { name: 'openAria', label: 'Card label when signed in', template: D.openAria, multiline: true },
  { name: 'signInAria', label: 'Card label when signed out', template: D.signInAria, multiline: true },
]

const STATUS_FIELDS: Field[] = [
  { name: 'status.online', label: 'Online' },
  { name: 'status.soon', label: 'Coming soon' },
  { name: 'status.offline', label: 'Offline' },
  { name: 'status.unknown', label: 'Unknown' },
  { name: 'status.checked', label: 'Online, with check time', template: D.status.checked },
  { name: 'status.offChecked', label: 'Offline, with check time', template: D.status.offChecked },
  { name: 'status.one', label: 'Word for one system' },
  { name: 'status.many', label: 'Word for several systems' },
  { name: 'status.catMetaTotal', label: 'Business line total', template: D.status.catMetaTotal },
  { name: 'status.catMetaNone', label: 'Business line total, all coming soon', template: D.status.catMetaNone },
]

const COUNT_FIELDS: Field[] = [
  { name: 'status.count.online', label: 'Online count', template: D.status.count.online },
  { name: 'status.count.offline', label: 'Offline count', template: D.status.count.offline },
  { name: 'status.count.unknown', label: 'Unknown count', template: D.status.count.unknown },
  { name: 'status.count.soon', label: 'Coming soon count', template: D.status.count.soon },
]

interface SystemsEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  content: SystemsContent
}

export default function SystemsEditor({ open, onOpenChange, content }: SystemsEditorProps) {
  const updateSection = useUpdateSection()

  const form = useForm<SystemsContent>({
    resolver: zodResolver(systemsInputSchema) as Resolver<SystemsContent>,
    defaultValues: structuredClone(content),
  })

  useEffect(() => {
    if (open) {
      form.reset(structuredClone(content))
    }
  }, [open, content, form])

  const onSubmit: SubmitHandler<SystemsContent> = async (data) => {
    try {
      await updateSection.mutateAsync({
        section: 'systems',
        content: data as unknown as Record<string, unknown>,
      })
      onOpenChange(false)
    } catch {
      // Error handled by mutation's onError
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-[600px]" data-testid="systems-editor-dialog">
        <DialogHeader>
          <DialogTitle>Edit Systems Section</DialogTitle>
          <DialogDescription>
            Update the copy around the systems list. Systems themselves are managed on the Systems page.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            data-testid="systems-editor-form"
          >
            <CopyFieldset legend="Section" fields={SECTION_FIELDS} testIdPrefix="systems" />
            <CopyFieldset legend="No systems yet" fields={EMPTY_FIELDS} testIdPrefix="systems" collapsible />
            <CopyFieldset
              legend="Status words"
              description="Every status is shown in words, never by colour alone."
              fields={STATUS_FIELDS}
              testIdPrefix="systems"
              collapsible
            />
            <CopyFieldset legend="Status counts" fields={COUNT_FIELDS} testIdPrefix="systems" collapsible />
            <CopyFieldset
              legend="Screen-reader card labels"
              fields={ARIA_FIELDS}
              testIdPrefix="systems"
              collapsible
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                data-testid="systems-cancel-button"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || !form.formState.isDirty}
                data-testid="systems-submit-button"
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
