import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { LANDING } from '@/app/brand'

import { SIGN_IN_HEADING } from './api'

/** Sign out through the top-bar account menu, whose trigger is named after the user. */
export async function signOutFromAccountMenu(displayName = 'Alice Doe') {
  await userEvent.click(await screen.findByRole('button', { name: displayName }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
}

/**
 * Where a deliberate sign-out lands: the app's landing page when brand.ts sets `LANDING`, else
 * sign-in. Resolves to its main heading. The landing page is a lazy chunk, so the wait is longer.
 */
export function findSignedOutHome() {
  return LANDING
    ? screen.findByRole('heading', { level: 1, name: LANDING.headline }, { timeout: 10000 })
    : screen.findByRole('heading', { name: SIGN_IN_HEADING })
}

/** From the signed-out home (see findSignedOutHome) to the sign-in form. */
export async function continueToSignIn() {
  await findSignedOutHome()
  if (LANDING) await userEvent.click(screen.getByRole('link', { name: 'Sign in' }))
  await screen.findByRole('heading', { name: SIGN_IN_HEADING })
}
