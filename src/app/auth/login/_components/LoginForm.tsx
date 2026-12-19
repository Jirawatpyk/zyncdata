'use client'

import { useActionState, useState } from 'react'
import { useFormStatus } from 'react-dom'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { loginAction } from '@/lib/actions/auth'
import type { LoginState } from '@/lib/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { safeNextPath } from '@/lib/auth/safe-next'

const initialState: LoginState = { error: null, rateLimited: false }

function SubmitButton() {
  const { pending } = useFormStatus()

  return (
    <Button
      type="submit"
      disabled={pending}
      data-testid="login-submit"
      className={cn(
        'w-full bg-dxt-primary text-white hover:bg-dxt-primary/90',
        'focus-visible:ring-2 focus-visible:ring-dxt-primary',
      )}
    >
      {pending ? 'Signing in...' : 'Sign in'}
    </Button>
  )
}

const URL_ERROR_MESSAGES: Record<string, string> = {
  account_disabled: 'Account disabled. Contact your administrator.',
}

export default function LoginForm() {
  const [state, formAction] = useActionState(loginAction, initialState)
  const [showPassword, setShowPassword] = useState(false)
  const searchParams = useSearchParams()
  const urlError = searchParams.get('error')
  const urlErrorMessage = urlError ? URL_ERROR_MESSAGES[urlError] ?? null : null
  // Return target (e.g. a landing system card): passed on only when safe; loginAction re-checks it
  const next = safeNextPath(searchParams.get('next'))

  return (
    <div className="w-full max-w-sm rounded-xl bg-gradient-to-br from-dxt-primary/25 via-white/10 to-dxt-secondary/25 p-px shadow-xl shadow-dxt-primary/10 motion-safe:animate-fade-up">
    <div className="rounded-xl bg-white/95 p-8 backdrop-blur-sm space-y-6">
      <div className="space-y-4 text-center">
        <Link
          href="/"
          className="mx-auto flex w-fit flex-col items-center gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dxt-primary focus-visible:ring-offset-4"
          aria-label="DxT Smart Platform & Solutions - Home"
          data-testid="login-home-link"
        >
          <span className="text-2xl tracking-tight">
            <span className="font-bold text-gray-800">D</span>
            <span className="font-bold text-dxt-primary">x</span>
            <span className="font-bold text-gray-800">T</span>
          </span>
          <span className="text-sm font-medium text-muted-foreground">
            Smart Platform &amp; Solutions
          </span>
        </Link>
        <h1 className="sr-only">Sign in</h1>
      </div>

      <form action={formAction} className="space-y-4">
        {next && <input type="hidden" name="next" value={next} data-testid="login-next" />}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-label="Email address"
            data-testid="login-email"
            className="focus-visible:ring-2 focus-visible:ring-dxt-primary"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              aria-label="Password"
              data-testid="login-password"
              className="pr-10 focus-visible:ring-2 focus-visible:ring-dxt-primary"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              data-testid="toggle-password"
              className={cn(
                'absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted-foreground',
                'hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dxt-primary',
              )}
            >
              {showPassword ? (
                <EyeOff size={16} aria-hidden="true" />
              ) : (
                <Eye size={16} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {urlErrorMessage && !state.error && (
          <div
            role="alert"
            aria-live="polite"
            data-testid="url-error"
            className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
          >
            {urlErrorMessage}
          </div>
        )}

        {state.error && (
          <div
            role="alert"
            aria-live="polite"
            data-testid="login-error"
            className={cn(
              'rounded-md p-3 text-sm',
              state.rateLimited
                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                : 'bg-destructive/10 text-destructive',
            )}
          >
            {state.error}
          </div>
        )}

        <SubmitButton />
      </form>
    </div>
    </div>
  )
}
