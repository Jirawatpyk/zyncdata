import { describe, it, expect } from 'vitest'
import { fireEvent, render } from '@testing-library/react'
import LogoFallback from './LogoFallback'

describe('LogoFallback', () => {
  it('hides a system logo that fails to load, so its initial tile shows; other images are left alone', () => {
    const { container } = render(
      <section id="sc">
        <LogoFallback scopeId="sc" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img data-logo="" alt="" src="/broken.svg" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt="" src="/other.svg" className="plain" />
      </section>,
    )
    const logo = container.querySelector('img[data-logo]') as HTMLImageElement
    const plain = container.querySelector('img.plain') as HTMLImageElement
    fireEvent.error(logo)
    fireEvent.error(plain)
    expect(logo.hidden).toBe(true)
    expect(plain.hidden).toBe(false)
  })

  it('renders nothing', () => {
    const { container } = render(<LogoFallback scopeId="nowhere" />)
    expect(container).toBeEmptyDOMElement()
  })
})
