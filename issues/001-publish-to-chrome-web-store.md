# Publish to the Chrome Web Store (unlisted)

**Status:** open
**Why:** Extensions loaded with "Load unpacked" stay on one computer. A Web Store listing (unlisted = only people with the link) lets Chrome sync install it on every computer, keep it updated, and sync settings.

## To do
- [ ] Remove the unneeded `"tabs"` permission from `manifest.json` (host permissions already give tab URLs)
- [ ] Make a 128×128 icon and at least one screenshot
- [ ] Write the store description
- [ ] Write a short privacy policy page: page content is processed locally, nothing is sent, stored remotely or sold
- [ ] Sign up for a Chrome Web Store developer account ($5 one-time)
- [ ] Privacy form: declare "website content" is accessed, certify it isn't sold or transferred
- [ ] Justify `<all_urls>` access: it must check each page to tell whether it's an article
- [ ] Submit as unlisted (broad host access means manual review, usually a few days)

## Notes
- Don't use Chrome/Google branding in the name or icon.
- Readability (Mozilla) is Apache-2.0; its license is in `lib/LICENSE.md`.
