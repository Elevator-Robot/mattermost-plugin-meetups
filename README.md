# Business Meetups for Mattermost

[![CI](https://github.com/Elevator-Robot/mattermost-plugin-meetups/actions/workflows/ci.yml/badge.svg)](https://github.com/Elevator-Robot/mattermost-plugin-meetups/actions/workflows/ci.yml)

Find in-person founder mixers and business networking from a Mattermost sidebar.
Community-maintained, MIT licensed, **pre-1.0**; not an official Mattermost product
or Marketplace-approved plugin. Not affiliated with Meetup or listing providers.

## Install and use

1. Get the `.tar.gz` and `.sha256` from [Releases](https://github.com/Elevator-Robot/mattermost-plugin-meetups/releases).
2. Run `sha256sum -c com.elevatorrobot.meetups-0.1.1.tar.gz.sha256`.
3. Back up and test on a non-production server. Upload through **System Console →
   Plugins → Plugin Management**, then enable.
4. Reload Mattermost; select **Business Meetups** from the main menu or 🤝 header
   button. No API key or bot account is required.

An administrator must allow uploads server-side, then restore the previous policy.
Bundles are unsigned: do not disable signature enforcement; obtain a properly
signed build where required. Checksums are integrity checks, not signatures.

Default: **Austin, TX**, Central time. Change city, US state and display time zone,
then **Find meetups**. Filter date, category, venue, text, and published price.
Tech-focused events are initially hidden. **Share** explicitly posts to the
current channel as the signed-in user, subject to normal posting permissions.
The plugin never RSVPs or posts automatically.

## Data, privacy, and limitations

The Mattermost server fetches public JSON-LD event listings from Meetup search
and Local Business Calendars (Austin, Dallas, Houston, San Antonio). These are
public listings, not authenticated or guaranteed APIs; source changes/throttling
can break results. Honor the providers' terms and confirm details on their sites.

Browser-local location/time-zone preferences are keyed by user ID and do not sync
between devices. No browser geolocation is requested. Fetching listings transmits
the selected location and server IP to providers. There are no account tokens,
analytics, or secret settings. The server permits only fixed upstream hosts and
validates city/state inputs; source errors and stale cached results are explicit.

Only dated, upcoming, non-online, non-cancelled events within 90 days are shown.
Cache lifetime is 30 minutes; last good results may be used up to six hours.
City/metro coverage and keyword classification are imperfect; missing prices
remain **not listed**, never assumed free. No registration, paid API, or comprehensive
event coverage is promised. Published ticket/eligibility details may change.

## Compatibility and development

Target: Mattermost **11.7+**, Linux **amd64/arm64**, web/desktop clients.
Native mobile plugin panels unsupported. Earlier private builds ran on Mattermost
11.7; public source has unit/simulated browser tests, not a broad live-server matrix.
The host supplies React and theme colors.

Go **1.26.11+**, Node.js **24**, npm, make and tar:

```sh
make setup
npx playwright install chromium
make test
make dist
```

For a system browser use `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/usr/bin/chromium`.
Build output and checksum are in `dist/`. Tests use synthetic data, not live sources.
Optional `tests/live-smoke.mjs` must only run against your own authorized server;
never put credentials in command arguments, issues, screenshots, or the repository.

Back up before upgrading, retain the previous bundle, and disable the plugin to
pause it. No private production deployment scripts/history are included.

See [contributing](CONTRIBUTING.md), [security](SECURITY.md),
[changelog](CHANGELOG.md), and [MIT license](LICENSE).
