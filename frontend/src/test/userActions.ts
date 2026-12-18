import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

export async function openUserAction(username: string, action: string) {
  await userEvent.click(await screen.findByRole('button', { name: `More actions for ${username}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}
