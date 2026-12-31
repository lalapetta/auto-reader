# Chrome Web Store listing (store version, no voice)

Copy these into the developer dashboard. Upload `dist/auto-reader-<version>-store.zip` (made by `node build/package.mjs`).

## Name
Auto Reader

## Summary (132 characters max)
Opens articles in a clean reader view automatically. No ads, pop-ups or clutter, and no ad blocker needed.

## Category
Workflow & Planning (alternative: Tools)

## Description
Auto Reader spots when you open a blog post or news article and shows it in a clean reader view straight away. You don't have to click anything.

You get the words and pictures in a calm, readable layout. You don't get ads, pop-ups, cookie banners, newsletter boxes, autoplay videos or sidebars. It isn't an ad blocker and doesn't block anything: it just shows the article.

• Automatic: articles open in the reader; YouTube, shopping sites, search, social media and web apps are left alone.
• One click back: "← Original" (or Alt+Shift+R) shows the real page any time. Back still takes you where you came from.
• Make it yours: light, sepia or dark; serif or sans-serif; text size and column width.
• Your rules: never or always use the reader on a site, from the toolbar button.
• Open any link in the reader from the right-click menu.
• Private: everything happens on your device. No accounts, no tracking, no data collected.

Open source: https://github.com/lalapetta/auto-reader

## Privacy tab

**Single purpose**
Show web articles in a clean reader view, automatically when a page is an article.

**Permission justifications**
- Host permission `<all_urls>` (content script on all http/https pages): The extension has to look at each page the user opens to decide whether it's an article, and if it is, extract the article text and show it in the reader view. That only works if it can run on any site. Pages are processed locally; nothing is sent anywhere.
- `storage`: Saves the user's settings (theme, text size, sites to skip or always open) and briefly holds the extracted article while the reader page shows it.
- `contextMenus`: Adds "Open link in Reader" and "Open page in Reader" to the right-click menu.

**Remote code**
No, I am not using remote code. All JavaScript is in the package.

**Data usage**
Tick: Website content (the extension reads page text and images to build the reader view). Nothing else.
Certify all three: not sold to third parties; not used or transferred for purposes unrelated to the single purpose; not used or transferred to determine creditworthiness or for lending.

**Privacy policy URL**
https://github.com/lalapetta/auto-reader/blob/main/PRIVACY.md

## Notes for the reviewer (Test instructions tab)
No account needed. Open any blog post or news article, for example https://en.wikipedia.org/wiki/Reading or a post on a personal blog. After it loads, the tab switches to the extension's reader page. "← Original" goes back to the site. The toolbar popup can switch it off or open any page in the reader. Content is processed locally with Mozilla Readability (bundled in lib/). The extension makes no network requests of its own, except fetching a page the user explicitly opens with "Open link in Reader".

## Images to make
- [x] Icon 128×128: `extension/icons/icon128.png`
- [ ] Screenshots 1280×800 (1–5): reader light, reader dark, before/after of an ad-heavy page, toolbar popup
- [ ] Small promo tile 440×280
