# Managing users

Open **Control Center → Users**. Administrators manage ordinary user accounts;
super administrators manage every account and are the only ones who can grant administrator
roles.

## Finding users

Type a name, username or email address; the results update after you pause typing. Use **Status** to show only active,
inactive or locked accounts; super administrators also get a **Role** filter. **Clear filters**
removes them all. Choose a column heading (Name, Username, Role, Last signed in or Created) to sort
by it; choose it again to reverse the order. While **Updating results…** is shown, the previous
results remain visible until the new list arrives.

The filters, sort and page are kept in the address, so reloading, going back or sharing the link
shows the same list. Some columns are hidden on narrow screens. **Last signed in** shows how long
ago; point at it for the exact time. **Never** means the account has not signed in yet.

## Adding a user

Choose **Add user**, then enter a username, display name and, ideally, an email address. Decide
how the person gets their password:

- **Email a set-password link** (when the server can send email): they choose their own password
  from a one-time link. This needs an email address.
- **Set a temporary password**: tell it to them in person or by phone. They must change it at their
  first sign-in.

## Editing a user

Open **More actions** (the ⋯ button) and choose **Edit** to change the display name, email address, role, or whether the account is
active. Making an account inactive stops it signing in. You cannot change your own role or
deactivate your own account; ask another administrator. Adding, editing and resetting open in a
dialog; **Cancel** or Escape closes it without saving.

Each row's **More actions** menu contains its available account actions.

## Resetting a password

Choose **Reset password** from **More actions**, then choose one of:

- **Email a reset link**: their current password keeps working until they use the link.
- **Set a temporary password**: this signs them out everywhere, and they must change it at their
  next sign-in.

## Locked accounts

A **Locked** badge appears after repeated wrong passwords. Short locks end by themselves and show
when they end. **Needs admin unlock** means the lock does not expire: check with the person that it
was really them, then choose **Unlock** from **More actions**. Unlock is only available while the account
is locked.

## Sessions

Choose **Sessions** from **More actions** to see where the user is signed in. **Sign out everywhere** ends all of their
sessions at once, for example when a device was lost or someone leaves the team.

## Deleting a user

Choose **Delete** from **More actions**, or **Delete user** in the edit dialog, then confirm. What happens
depends on the account:

- An account that **never signed in** is removed completely.
- An account **with history** is anonymised: its name and email address are cleared and it can no
  longer sign in. The audit log keeps what it did.

Deleting cannot be undone. If you only want to stop someone signing in for now, deactivate the
account instead. You cannot delete your own account, and the last active super administrator
cannot be deleted or deactivated.

## Changing several users at once

Tick the box at the start of each row, or the box in the heading to select every account on the
page. A bar then shows how many are selected, with **Activate**, **Deactivate**, **Sign out
everywhere** and **Delete**. Each asks you to confirm first. Your own account cannot be selected.

Afterwards a message says how many accounts changed. If some could not be changed, a list shows each
one with the reason; those stay selected so you can try again. Changing the filters, sort or page
clears the selection.

## Exporting the list

Choose **Export**, then **CSV** or **Excel (.xlsx)**. The file contains every account that matches
the current search, filters and sort, not just the page you see. Up to 10,000 accounts can be
exported at once; narrow the filters if more match.
