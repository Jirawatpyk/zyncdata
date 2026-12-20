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
import { Loader2 } from 'lucide-react'
import { heroInputSchema, HERO_COPY_DEFAULTS as D, type HeroContent } from '@/lib/validations/content'
import { useUpdateSection } from '@/lib/admin/mutations/content'
import { Textarea } from '@/components/ui/textarea'
import { toPlainText } from '@/lib/content/plain-text'
import CopyFieldset, { type CopyFieldDef } from './CopyFieldset'

type Field = CopyFieldDef<HeroContent>

const HEADLINE_FIELDS: Field[] = [
  {
    name: 'statement',
    label: 'Headline (H1)',
    hint: 'The main sentence at the top of the landing page.',
    multiline: true,
  },
]

// legend.total is retired from the page (the line leads with the online count); its value stays
// in the stored row, with no input here
const LEGEND_FIELDS: Field[] = [
  { name: 'legend.lastCheck', label: 'Last check', template: D.legend.lastCheck },
  {
    name: 'legend.stale',
    label: 'Last check, when out of date',
    template: D.legend.stale,
    hint: 'Replaces the last check once the newest check is more than 12 hours old.',
  },
  { name: 'legend.liveNone', label: 'Message when no system is live' },
]

const HUB_FIELDS: Field[] = [
  {
    name: 'hub.more',
    label: 'More systems',
    template: D.hub.more,
    hint: 'Shown in the last place of the hub when more systems exist than fit. It links to the Systems list.',
  },
]

const HUB_SR_FIELDS: Field[] = [
  { name: 'arc.label', label: 'Hub label', multiline: true },
  { name: 'arc.focusText', label: 'Focused system', template: D.arc.focusText, multiline: true },
  { name: 'hub.moreAria', label: 'More systems', template: D.hub.moreAria, multiline: true },
]

// The hero's two actions (one primary, one secondary). hero.mine.* is retired from the page (the
// signed-in panel left the hero): its stored values stay in the row, with no inputs here
const ACTION_FIELDS: Field[] = [
  {
    name: 'actions.signIn',
    label: 'Sign in',
    hint: 'Shown to visitors who are not signed in; goes to the sign-in page.',
  },
  {
    name: 'actions.mySystems',
    label: 'Your systems',
    hint: 'Shown to signed-in visitors; goes to the Systems list.',
  },
  { name: 'actions.talk', label: 'Talk to DxT', hint: 'Goes to the contact form.' },
]

/** The form's starting values: a description saved as rich text (older rows) opens as its text */
function editable(content: HeroContent): HeroContent {
  return { ...structuredClone(content), description: toPlainText(content.description) }
}

interface HeroEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  content: HeroContent
}

export default function HeroEditor({ open, onOpenChange, content }: HeroEditorProps) {
  const updateSection = useUpdateSection()

  const form = useForm<HeroContent>({
    resolver: zodResolver(heroInputSchema) as Resolver<HeroContent>,
    defaultValues: editable(content),
  })

  useEffect(() => {
    if (open) {
      form.reset(editable(content))
    }
  }, [open, content, form])

  const onSubmit: SubmitHandler<HeroContent> = async (data) => {
    try {
      await updateSection.mutateAsync({
        section: 'hero',
        content: data as unknown as Record<string, unknown>,
      })
      onOpenChange(false)
    } catch {
      // Error handled by mutation's onError
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-[600px]" data-testid="hero-editor-dialog">
        <DialogHeader>
          <DialogTitle>Edit Hero Section</DialogTitle>
          <DialogDescription>
            Update the hero banner content. Changes are saved as a draft until you publish.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            data-testid="hero-editor-form"
          >
            <CopyFieldset legend="Headline" fields={HEADLINE_FIELDS} testIdPrefix="hero" />

            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Site name (browser tab and link previews) *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="zyncdata"
                      data-testid="hero-title-input"
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Not shown on the page itself.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="subtitle"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Subtitle *</FormLabel>
                  <FormControl>
                    <Input
                      placeholder="Smart Platform & Solutions"
                      data-testid="hero-subtitle-input"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Description *</FormLabel>
                  <FormControl>
                    <Textarea
                      rows={3}
                      placeholder="Enter hero description..."
                      data-testid="hero-description-input"
                      disabled={form.formState.isSubmitting}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>Plain text. Runs on after the bold subtitle under the headline.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <CopyFieldset
              legend="Status line"
              description="The line under the headline that sums up the systems."
              fields={LEGEND_FIELDS}
              testIdPrefix="hero"
              collapsible
            />
            <CopyFieldset
              legend="Hero buttons"
              description="The two buttons under the status line."
              fields={ACTION_FIELDS}
              testIdPrefix="hero"
              collapsible
            />
            <CopyFieldset
              legend="System hub"
              description="The logos of the systems around the DxT core."
              fields={HUB_FIELDS}
              testIdPrefix="hero"
              collapsible
            />
            <CopyFieldset
              legend="System hub (screen readers)"
              fields={HUB_SR_FIELDS}
              testIdPrefix="hero"
              collapsible
            />

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                data-testid="hero-cancel-button"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || !form.formState.isDirty}
                data-testid="hero-submit-button"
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
