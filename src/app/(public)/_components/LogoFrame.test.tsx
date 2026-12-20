import { describe, it, expect } from 'vitest'
import { render } from '@testing-library/react'
import LogoFrame from './LogoFrame'
import LogoFallback from './LogoFallback'
import { initialOf } from './system-tile'

describe('LogoFrame', () => {
  it('a logo: the img plate (data-logo, for LogoFallback) with the monogram waiting behind it', () => {
    const { container } = render(<LogoFrame name="TINEDY" logo="https://cdn.example.test/tinedy.png" />)
    const frame = container.firstElementChild as HTMLElement
    expect(frame).toHaveClass('lf')
    expect(frame).toHaveAttribute('aria-hidden', 'true')
    const img = frame.querySelector('img')!
    expect(img).toHaveAttribute('src', 'https://cdn.example.test/tinedy.png')
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveAttribute('data-logo')
    expect(img).toHaveClass('lf-img')
    // the monogram is the img's next sibling: hidden by CSS (.lf-img + .lf-mono) until the img fails
    const mono = img.nextElementSibling as HTMLElement
    expect(mono).toHaveClass('lf-mono')
    expect(mono).toHaveTextContent('T')
  })

  it('no logo: only the monogram, with initialOf(name)', () => {
    const { container } = render(<LogoFrame name="qERP" logo={null} />)
    expect(container.querySelector('img')).toBeNull()
    const mono = container.querySelector('.lf-mono')!
    expect(mono.textContent).toBe(initialOf('qERP'))
    expect(mono.textContent).toBe('Q')
  })

  it('the monogram takes the first letter or digit of any name', () => {
    expect(render(<LogoFrame name="  (ELAS)" logo={null} />).container.textContent).toBe('E')
    expect(render(<LogoFrame name="7-Eleven" logo={null} />).container.textContent).toBe('7')
  })

  it('light by default; dark on charcoal surfaces; a size sets --lf', () => {
    const light = render(<LogoFrame name="A" logo={null} />).container.firstElementChild as HTMLElement
    expect(light).not.toHaveClass('lf-dk')
    expect(light.style.getPropertyValue('--lf')).toBe('')
    const dark = render(<LogoFrame name="A" logo={null} surface="dark" size={40} />).container.firstElementChild as HTMLElement
    expect(dark).toHaveClass('lf', 'lf-dk')
    expect(dark.style.getPropertyValue('--lf')).toBe('40px')
  })

  it('a logo that fails to load is hidden by LogoFallback, so the monogram shows', () => {
    const { container } = render(
      <div id="scope">
        <LogoFallback scopeId="scope" />
        <LogoFrame name="ELAS" logo="https://cdn.example.test/broken.png" />
      </div>,
    )
    const img = container.querySelector('img')!
    img.dispatchEvent(new Event('error'))
    expect(img.hidden).toBe(true)
    expect(img.nextElementSibling).toHaveClass('lf-mono')
  })
})
