# Changelog

## [Unreleased]

### Added

- Start a local TCP assessment from React, follow live counts and progress,
  cancel cooperatively and retrieve a completed report without manual import.
- Provide a Python standard-library HTTP service on 127.0.0.1 with a fixed
  loopback target, bounded local work, origin checks and separate progress
  and report responses. Show recovery instructions if it is unavailable.
- Display educational finding cards with optional observation, impact and
  uncertainty fields while retaining legacy messages and recommendations.
- Group existing recommendations by priority, link them to the original
  findings and keep unclassified actions in pending review.
- Explore a bundled synthetic report offline from the viewer and download
  formatted JSON with a suggested filename based on target and scan date.
- Document both startup paths, verification boundaries and a Spanish
  architecture study guide in Markdown and PDF.

### Changed

- Make local analysis the main action, keep JSON import secondary and move
  the example to the footer. Distinguish simulated and real scan dates.
- Normalize English and Spanish risk labels for display without rewriting
  exported values, alert order, timestamps or the demo flag.
- Allow more time for local TCP refusals observed on Windows. Full-range
  performance has not been measured.

### Fixed

- Distinguish explicit connection refusals from unexpected error codes and
  timed-out waits instead of counting all nonzero codes as closed.
