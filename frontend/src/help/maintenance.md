# Maintenance mode

Maintenance mode keeps everyone except administrators out of the app, for example while data is
corrected or an upgrade is prepared. Only super administrators can switch it.

## Turning it on

1. Open **Control Center → System health → Maintenance**.
2. Optionally write a **Message for users**, such as when you expect to finish. While maintenance
   is off, this is a draft: leaving the section discards it.
3. Switch **Maintenance mode** on and confirm.

While it is on:

- Users who are signed in see a **Down for maintenance** page with your message. It checks every
  30 seconds and returns them to the app as soon as maintenance ends.
- The sign-in page tells everyone that only administrators can sign in.
- Set-password and reset links cannot be used, by anyone, until maintenance ends.
- Administrators keep working and see a yellow banner as a reminder.

You can change the message while maintenance is on with **Update message**.

## Turning it off

Switch **Maintenance mode** off. Users get back in within half a minute, or immediately with
**Check again**.
