'use client'

import { useEffect, useRef } from 'react'
import { get, useFormContext, useFormState, type FieldPath, type FieldValues } from 'react-hook-form'
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'

export interface CopyFieldDef<T extends FieldValues> {
  name: FieldPath<T>
  label: string
  /** Approved default copy; the {token} placeholders in it are listed as a hint */
  template?: string
  /** Extra guidance shown under the input */
  hint?: string
  multiline?: boolean
}

interface CopyFieldsetProps<T extends FieldValues> {
  legend: string
  description?: string
  fields: CopyFieldDef<T>[]
  /** Prefix for input test ids: `${testIdPrefix}-${name with dots as dashes}-input` */
  testIdPrefix: string
  /** Render as a closed disclosure (opens by itself when a field in it has an error) */
  collapsible?: boolean
}

function placeholderHint(template?: string): string | null {
  const tokens = template?.match(/\{\w+\}/g)
  if (!tokens) return null
  return `Keep ${[...new Set(tokens)].join(', ')}: filled in on the page.`
}

/**
 * A titled group of plain-text CMS copy fields. Reads the form from context, so
 * it must render inside the shadcn `<Form>` provider of an editor dialog.
 */
export default function CopyFieldset<T extends FieldValues>({
  legend,
  description,
  fields,
  testIdPrefix,
  collapsible = false,
}: CopyFieldsetProps<T>) {
  const { control } = useFormContext<T>()
  const { errors } = useFormState({ control })
  const hasError = fields.some((field) => get(errors, field.name) !== undefined)
  const detailsRef = useRef<HTMLDetailsElement>(null)

  // Open a collapsed group that holds an error. Never close it from here, so it
  // does not snap shut while the admin is fixing the field.
  useEffect(() => {
    if (hasError && detailsRef.current) detailsRef.current.open = true
  }, [hasError])

  const groupId = `${testIdPrefix}-group-${legend.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  const body = (
    <div className="space-y-3">
      {description && <p className="text-sm text-muted-foreground">{description}</p>}
      {fields.map((def) => {
        const hints = [placeholderHint(def.template), def.hint].filter(Boolean).join(' ')
        const testId = `${testIdPrefix}-${def.name.replaceAll('.', '-')}-input`
        return (
          <FormField
            key={def.name}
            control={control}
            name={def.name}
            render={({ field }) => {
              const inputProps = {
                name: field.name,
                ref: field.ref,
                onBlur: field.onBlur,
                onChange: field.onChange,
                disabled: field.disabled,
                value: (field.value as string | undefined) ?? '',
                'data-testid': testId,
              }
              return (
                <FormItem>
                  <FormLabel>{def.label}</FormLabel>
                  <FormControl>
                    {def.multiline ? <Textarea rows={2} {...inputProps} /> : <Input {...inputProps} />}
                  </FormControl>
                  {hints && <FormDescription>{hints}</FormDescription>}
                  <FormMessage />
                </FormItem>
              )
            }}
          />
        )
      })}
    </div>
  )

  if (collapsible) {
    return (
      <details ref={detailsRef} className="rounded-lg border" data-testid={groupId}>
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium">
          {legend}
          <span className="ml-2 font-normal text-muted-foreground">({fields.length})</span>
        </summary>
        <div role="group" aria-label={legend} className="border-t px-4 py-4">
          {body}
        </div>
      </details>
    )
  }

  return (
    <fieldset className="space-y-3 rounded-lg border p-4" data-testid={groupId}>
      <legend className="px-1 text-sm font-medium">{legend}</legend>
      {body}
    </fieldset>
  )
}
