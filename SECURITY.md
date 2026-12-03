# Security policy

These plugins are pre-1.0 community software. Security fixes target the latest
published version; older releases do not have a separate support branch.

Report suspected vulnerabilities using this repository's **Security → Report a
vulnerability** form. Do not include exploit details or credentials in public
issues. If private reporting is unavailable, open an issue asking maintainers
for a private reporting channel without disclosing the vulnerability.

Include the plugin/server versions, impact, and a minimal reproduction with
synthetic data. Never send live cookies, tokens, webhook URLs, server config,
database dumps, private channel messages, or unredacted logs.

Install only reviewed bundles on a backed-up server. Go plugins run on the
Mattermost server; administrators should review source and dependencies.
Do not disable plugin signature enforcement to install an unsigned build.
Require a properly signed build when your deployment requires signatures.

Our public repositories do not contain production configuration, credentials,
or private infrastructure history. Dependency licenses remain their own.
