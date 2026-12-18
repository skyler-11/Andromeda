# Changelog

All notable changes to this app are recorded here. Changes to the Andromeda template are in
[ANDROMEDA_CHANGELOG.md](ANDROMEDA_CHANGELOG.md).

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/). See [docs/RELEASING.md](docs/RELEASING.md).

> **Starting a new app?** These notes describe the Andromeda template this app was built from.
> Replace them with your app's own history: keep an empty `## [Unreleased]` heading, delete the
> releases below it and record your own changes from there.

## [Unreleased]

## [0.4.0] - 2026-12-18

### Added

- **Excel imports** (when enabled): download a template, upload your workbook and review
  every row before saving. Filter by Ready or Problems and use the original Excel row numbers
  to find corrections. You can also skip problem rows and import the rest.
- **Shared calendar** (when enabled): see events and working days. Administrators can set up
  annual events and move or cancel a single occurrence without changing the whole series.

### Changed

- **Control Center** brings administration pages together. Search for users as you type and
  open individual System Health sections directly, including alerts, logs and backups.
- **Audit log and Email** keep the previous results visible while new results load. Paging
  and email retries pause until the update finishes.
- **Reconnecting**: if the service goes offline, the app checks for recovery and reopens
  automatically when the service is available again.

### Fixed

- **Import retries**: if the confirmation never arrives, retry from the same review to get
  the original result without saving twice. Uploading the file again starts a new import.
- **Calendar edits**: if another administrator changes an event or the working week while
  you're reviewing it, the app asks you to refresh instead of overwriting their changes.

## [0.3.0] - 2026-12-09

### Added

- **Managing users**: filter accounts by status (super administrators also by role), sort by any
  column, see when each person last signed in, change or delete several accounts at once, and
  export the list to CSV or Excel. Deleting an account that was never used removes it; other
  accounts are anonymised so the audit log keeps what they did. Selected rows are highlighted.
- **Page names in browser tabs** and a new app icon, so open tabs are easy to tell apart.
- The welcome page shows what's new in the latest release.
- **Subtle animations** that make pages feel smoother; they switch off when your device asks for
  reduced motion.
- **Compact layout** now tightens lists, tables, cards and the navigation.

- **Session ending warning**: a minute before your session ends, a message counts
  down the time left and lets you stay signed in. When the session can't be extended, it says when
  it ends. Clicking, typing and scrolling keep your session going, so the warning only appears
  after about 10 minutes without using the app.
- **Signing out in one tab signs you out in your other tabs** of the same browser, and signing in
  brings your other open tabs back in.
- **Signed-in devices**: see every browser where you are signed in, and sign out the ones you
  don't use, or all of them except this one (account menu).
- **Home** greets you and shows the numbers that matter to you, with quick links to the pages you
  can open.
- **Personalize** (top bar): light, dark or system theme; the brand colour, six ready-made colours
  or your own; the navigation in a sidebar or in the top bar; and a comfortable or compact layout.
  Your choices follow you to other devices, and colours you pick are adjusted so text stays
  readable.
- **Help**: searchable help pages, with topics for administrators shown only to them.
- **What's new**: these release notes, grouped by month, with search and a mark for what is new
  since your last visit.
- **Welcome page**: people who are not signed in see a short introduction to the app with a
  **Sign in** button.
- **Managing users** (administrators): find people, create accounts, change names, roles and
  status, unlock accounts, reset passwords and see or end a person's sessions.
- **Set-password links**: when email is set up, administrators can send a new or locked-out user
  a link to choose their own password, instead of passing on a temporary one. The link works once
  and expires after 24 hours.
- **Requests** (an example feature): submit a request and cancel it while it is open;
  administrators approve or reject other people's requests, and you get an email about the
  decision when email is set up.
- **Audit log** (administrators, when switched on): who signed in or out, changed a password or
  changed an account, and when, with filters. Super administrators can export it to CSV or Excel.
- **Email** (administrators, when switched on): the list of emails the app sent or is still
  sending, with a retry for failed ones and a test email.
- **System health** (super administrators): live traffic, errors, response times and an overall
  rating; alerts when something goes wrong; charts of the last hour; the server log, live or
  exported; the latest backup; and a maintenance mode with a message for everyone else.
- **Clearer error pages**: a page that doesn't exist, a page you may not open, a crash or
  maintenance each get their own page. When something fails, the message includes a reference
  you can copy and send to support.

### Changed

- **A new look**: dark by default, with a light theme, a calmer layout, clearer tabs and pages that
  use the full width of large screens.
- The top bar's colour follows the accent you choose in **Personalize**.
- **A new sign-in page**: the app's name and icon on a large brand panel, with the sign-in form
  beside it. Setting a password and the maintenance page use the same layout.

### Fixed

- After you signed out, the next person to sign in on the same browser was taken to the page you
  had been on. Each person now starts at their own Home.
- Changes to the same account by two administrators at the same moment are now applied one after
  the other.

### Security

- Repeated wrong passwords lock the account for a short time that grows with each new lock. After
  several locks, an administrator has to unlock it.
- Signing in, password changes and other sensitive actions are limited to a few tries per minute.
- When your session expires, the app keeps the page you were on only for you; anyone else who
  signs in on that browser starts at Home.
- The link that takes you back after signing in can no longer lead to another website.

## [0.2.0] - 2026-11-19

### Added

- **Sign in** with your username and password, and **sign out** from the account menu.
- After signing in you go straight to the page you asked for.
- **Change your password** from the account menu. When an administrator gives you a temporary
  password, you choose your own the first time you sign in.
- **Roles**: users, administrators and super administrators each see and do only what their role
  allows.
- You are signed out after a while without activity, and after a maximum time in any case.

### Security

- An account is locked for a while after too many wrong passwords.

## [0.1.0] - 2026-11-19

### Added

- The first version of the app: its web address opens the app, and the server reports whether it
  is running and which version it is.
