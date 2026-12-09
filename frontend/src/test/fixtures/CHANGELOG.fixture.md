# Changelog

Test fixture for What's new: a made-up app history in Keep a Changelog form. The app's real notes
are in the repository's `CHANGELOG.md`. See [docs/RELEASING.md](docs/RELEASING.md).

## [Unreleased]

### Added

- Saved filters on the requests list.

## [1.3.0] - 2027-02-14

### Added

- **Bulk approval**: administrators can approve several pending requests at once from the review list.
- A "Copy link" button on every request.

### Changed

- The home page shows open requests first.

### Security

- Sessions now end after 12 hours without activity, by default.

## [1.2.1] - 2027-01-20

### Fixed

- Dates in exported reports used the server's time zone instead of yours.
- The requests list kept an old filter after signing out and in as someone else. It now starts
  from the defaults for each person, so nobody sees a view that was set up by the previous user of
  the browser. This was most visible on shared front-desk computers, where several people sign in
  during a day; their lists now always open on "My requests" with every status shown, and the
  search box is empty.

## [1.2.0] - 2026-11-30

### Added

- Personalize: choose light or dark, an accent colour and compact rows.
- What's new, the page you are reading.

### Deprecated

- The old CSV export. Use the new report download instead; the CSV option goes away in 2.0.

### Removed

- The legacy "Print view" button, replaced by the browser's own print.

## [1.0.0] - 2026-09-01

### Added

- First release: sign-in, requests and approvals.

[Unreleased]: https://example.test/compare/v1.3.0...HEAD
[1.3.0]: https://example.test/compare/v1.2.1...v1.3.0
[1.2.1]: https://example.test/compare/v1.2.0...v1.2.1
[1.2.0]: https://example.test/compare/v1.0.0...v1.2.0
[1.0.0]: https://example.test/releases/v1.0.0
