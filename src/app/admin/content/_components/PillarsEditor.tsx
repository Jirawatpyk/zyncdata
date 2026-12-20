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
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Loader2, Plus, Trash2 } from 'lucide-react'
import {
  pillarsInputSchema,
  PILLARS_COPY_DEFAULTS,
  PILLAR_ICONS,
  type PillarIcon,
  type PillarsContent,
} from '@/lib/validations/content'
import { SYSTEM_CATEGORIES, CATEGORY_LABELS } from '@/lib/validations/system'
import { useUpdateSection } from '@/lib/admin/mutations/content'
import CopyFieldset, { type CopyFieldDef } from './CopyFieldset'

/** The icons the landing draws (PillarIcon); anything else stored draws as the building */
const ICON_LABELS: Record<PillarIcon, string> = {
  building: 'Building',
  lightbulb: 'Lightbulb',
  brain: 'Brain',
  gamepad: 'Gamepad',
}
const isPillarIcon = (value: unknown): value is PillarIcon => (PILLAR_ICONS as readonly unknown[]).includes(value)

/** Select value for "no category" (Radix Select items cannot use an empty value) */
const NO_CATEGORY = 'none'

const SECTION_COPY_FIELDS: CopyFieldDef<PillarsContent>[] = [
  { name: 'pipelineLabel', label: 'Coming-soon label', hint: 'Shown above the coming-soon systems of a business line.' },
  { name: 'emptyText', label: 'Message for a business line with no systems' },
  { name: 'emptyLink', label: 'Contact link text for that message' },
  {
    name: 'otherHeading',
    label: 'Heading for other systems',
    hint: 'Systems whose category is not linked to a pillar are listed last, under this heading.',
  },
  {
    name: 'visit',
    label: 'Default pillar link text',
    template: PILLARS_COPY_DEFAULTS.visit,
    hint: "A pillar's own link text replaces it.",
  },
]

interface PillarsEditorProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  content: PillarsContent
}

export default function PillarsEditor({ open, onOpenChange, content }: PillarsEditorProps) {
  const updateSection = useUpdateSection()

  const form = useForm<PillarsContent>({
    resolver: zodResolver(pillarsInputSchema) as Resolver<PillarsContent>,
    defaultValues: structuredClone(content),
  })

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
  })

  useEffect(() => {
    if (open) {
      form.reset(structuredClone(content))
    }
  }, [open, content, form])

  const onSubmit: SubmitHandler<PillarsContent> = async (data) => {
    try {
      await updateSection.mutateAsync({
        section: 'pillars',
        content: data as unknown as Record<string, unknown>,
      })
      onOpenChange(false)
    } catch {
      // Error handled by mutation's onError
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-[600px]" data-testid="pillars-editor-dialog">
        <DialogHeader>
          <DialogTitle>Edit Pillars Section</DialogTitle>
          <DialogDescription>
            Update the pillars content. At least one pillar is required.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-4"
            data-testid="pillars-editor-form"
          >
            <FormField
              control={form.control}
              name="heading"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Section heading</FormLabel>
                  <FormControl>
                    <Input
                      data-testid="pillars-heading-input"
                      {...field}
                      value={field.value ?? ''}
                    />
                  </FormControl>
                  <FormDescription>Not shown on the page. Optional; kept for the content overview.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <CopyFieldset
              legend="Business line copy"
              description="Each pillar heads a row of systems on the landing page."
              fields={SECTION_COPY_FIELDS}
              testIdPrefix="pillars"
              collapsible
            />

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-medium">Pillar Items</h3>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => append({ title: '', description: '', url: null, icon: 'building', category: null, linkLabel: '' })}
                  data-testid="add-pillar-button"
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add Pillar
                </Button>
              </div>

              {form.formState.errors.items?.root && (
                <p className="text-[0.8rem] font-medium text-destructive">
                  {form.formState.errors.items.root.message}
                </p>
              )}

              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="space-y-3 rounded-lg border p-4"
                  data-testid={`pillar-item-${index}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Pillar {index + 1}</span>
                    {fields.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => remove(index)}
                        data-testid={`remove-pillar-${index}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                        <span className="sr-only">Remove pillar {index + 1}</span>
                      </Button>
                    )}
                  </div>

                  <FormField
                    control={form.control}
                    name={`items.${index}.title`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Title *</FormLabel>
                        <FormControl>
                          <Input placeholder="Pillar title" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={`items.${index}.description`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Description *</FormLabel>
                        <FormControl>
                          <Textarea placeholder="Pillar description" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={`items.${index}.url`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>URL</FormLabel>
                        <FormControl>
                          <Input
                            placeholder="https://example.com"
                            value={field.value ?? ''}
                            onChange={(e) => field.onChange(e.target.value || null)}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={`items.${index}.linkLabel`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Link text</FormLabel>
                        <FormControl>
                          <Input
                            placeholder={PILLARS_COPY_DEFAULTS.visit}
                            data-testid={`pillar-link-label-${index}`}
                            {...field}
                            value={field.value ?? ''}
                          />
                        </FormControl>
                        <FormDescription>Leave empty to use the default pillar link text.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={`items.${index}.category`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>System category</FormLabel>
                        <Select
                          onValueChange={(value) => field.onChange(value === NO_CATEGORY ? null : value)}
                          value={field.value ?? NO_CATEGORY}
                        >
                          <FormControl>
                            <SelectTrigger data-testid={`pillar-category-${index}`}>
                              <SelectValue placeholder="None" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value={NO_CATEGORY}>None</SelectItem>
                            {SYSTEM_CATEGORIES.map((category) => (
                              <SelectItem key={category} value={category}>
                                {CATEGORY_LABELS[category]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormDescription>
                          Systems in this category are listed under this pillar. Each category can be linked to one pillar.
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name={`items.${index}.icon`}
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Icon</FormLabel>
                        <Select
                          onValueChange={field.onChange}
                          // Unset, or an icon the landing does not draw, shows as the building it falls back to
                          value={isPillarIcon(field.value) ? field.value : 'building'}
                        >
                          <FormControl>
                            <SelectTrigger data-testid={`pillar-icon-${index}`}>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {PILLAR_ICONS.map((icon) => (
                              <SelectItem key={icon} value={icon}>
                                {ICON_LABELS[icon]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                data-testid="pillars-cancel-button"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || !form.formState.isDirty}
                data-testid="pillars-submit-button"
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
