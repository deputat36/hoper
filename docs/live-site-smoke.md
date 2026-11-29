# Live deployment smoke

The workflow runs after a successful GitHub Pages deployment status in the `github-pages` environment. It can also be started manually from GitHub Actions. It checks the actual custom domain from a GitHub-hosted runner: homepage and representative HTML pages, canonical/title/H1/description, sitemap uniqueness and host, key CSS/JS/data assets, robots.txt and the custom 404 status/content. It retries deployment propagation and transient network errors.

This is a post-deployment monitor, not a pre-deployment test and does not change site files. A failure means the live custom domain did not match the expected release at the time of the check; inspect DNS, TLS, Pages deployment, propagation and response content before assuming a code regression. It samples representative pages and does not crawl all sitemap URLs or validate third-party integrations.
