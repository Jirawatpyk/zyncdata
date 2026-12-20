import { describe, it, expect, vi } from 'vitest'
import { render } from '@testing-library/react'

const useEditor = vi.fn<(options: Record<string, unknown>) => null>(() => null)
vi.mock('@tiptap/react', () => ({
  useEditor: (options: Record<string, unknown>) => useEditor(options),
  EditorContent: () => null,
}))

import { TipTapEditor } from './TipTapEditor'

describe('TipTapEditor under Next', () => {
  it('creates the editor after mount (immediatelyRender: false), so dev does not throw on SSR detection', () => {
    render(<TipTapEditor content="<p>x</p>" />)
    expect(useEditor).toHaveBeenCalled()
    expect(useEditor.mock.calls[0][0]).toMatchObject({ immediatelyRender: false })
  })
})
