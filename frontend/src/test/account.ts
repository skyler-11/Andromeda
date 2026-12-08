import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/** Sign out through the top-bar account menu, whose trigger is named after the user. */
export async function signOutFromAccountMenu(displayName = 'Alice Doe') {
  await userEvent.click(await screen.findByRole('button', { name: displayName }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
}
