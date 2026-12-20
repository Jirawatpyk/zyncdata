import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useForm, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Form } from '@/components/ui/form'
import CopyFieldset, { type CopyFieldDef } from './CopyFieldset'

const schema = z.object({
  title: z.string().min(1, 'Title is required'),
  group: z.object({ note: z.string() }),
})
type Values = z.infer<typeof schema>

const FIELDS: CopyFieldDef<Values>[] = [
  { name: 'title', label: 'Title', template: 'Hello {name}, {name}', hint: 'Shown at the top.' },
  { name: 'group.note', label: 'Note', multiline: true },
]

function Harness({ collapsible, initial }: { collapsible?: boolean; initial: Values }) {
  const form = useForm<Values>({
    resolver: zodResolver(schema) as Resolver<Values>,
    defaultValues: initial,
  })
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(() => {})}>
        <CopyFieldset legend="Copy group" fields={FIELDS} testIdPrefix="t" collapsible={collapsible} />
        <button type="submit">Save</button>
      </form>
    </Form>
  )
}

describe('CopyFieldset', () => {
  it('renders a labelled fieldset with one input per field, nested names as dashed test ids', () => {
    render(<Harness initial={{ title: 'Hi', group: { note: 'N' } }} />)

    expect(screen.getByRole('group', { name: 'Copy group' })).toBeInTheDocument()
    expect(screen.getByLabelText('Title')).toHaveValue('Hi')
    expect(screen.getByTestId('t-group-note-input')).toHaveValue('N')
    expect(screen.getByTestId('t-group-note-input').tagName).toBe('TEXTAREA')
  })

  it('lists each template placeholder once, followed by the hint', () => {
    render(<Harness initial={{ title: 'Hi', group: { note: '' } }} />)

    expect(screen.getByTestId('t-title-input')).toHaveAccessibleDescription(
      'Keep {name}: filled in on the page. Shown at the top.',
    )
  })

  it('renders collapsed as a disclosure and opens itself when a field in it is invalid', async () => {
    const user = userEvent.setup()
    render(<Harness collapsible initial={{ title: 'Hi', group: { note: '' } }} />)

    const group = screen.getByTestId('t-group-copy-group')
    expect(group.tagName).toBe('DETAILS')
    expect(group).not.toHaveAttribute('open')

    await user.clear(screen.getByTestId('t-title-input'))
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() => {
      expect(group).toHaveAttribute('open')
    })
    expect(screen.getByText('Title is required')).toBeInTheDocument()

    // Stays open once the error is fixed
    await user.type(screen.getByTestId('t-title-input'), 'Fixed')
    await waitFor(() => {
      expect(screen.queryByText('Title is required')).not.toBeInTheDocument()
    })
    expect(group).toHaveAttribute('open')
  })
})
