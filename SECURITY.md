# Security policy

## Supported versions

Only the latest release of Callnote Local (currently 0.2.x) and the `main` branch get
security fixes.

## Reporting a vulnerability

Please report privately through GitHub's private vulnerability reporting:
https://github.com/asdat/callnote-local/security/advisories/new

Do not open a public issue for a security problem. Please include the Chrome version, the
operating system, the steps or a test page that triggers the problem, and what happened.

## What to expect

- An acknowledgement within a few days.
- An assessment and, for a confirmed issue, a fix in a new release with a regression check
  in `smoke.cjs` where the problem can be tested. Simple fixes usually ship within two weeks.
- Credit in the advisory and the release notes, unless you prefer not to be named.

See [.oss-scanner/threat_model.md](.oss-scanner/threat_model.md) for what is in and out of
scope, and [PRIVACY.md](PRIVACY.md) for permissions and data handling.
