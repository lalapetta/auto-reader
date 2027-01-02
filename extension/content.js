(async () => {
  if (window.top !== window) return;
  if (document.contentType && document.contentType !== "text/html") return;

  const settings = await getSettings();
  const host = location.hostname;
  const forced = hostMatches(host, settings.allowlist);

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "force-reader") openReader(true);
  });

  if (!settings.enabled) return;
  if (!forced && hostMatches(host, settings.blocklist)) return;

  const status = await chrome.runtime.sendMessage({ type: "check", url: location.href });
  if (status.bypass) return;
  if (settings.onlyNewTabs && !status.freshTab && !forced) return;

  if (forced || looksLikeArticle()) openReader(forced);

  function looksLikeArticle() {
    const path = location.pathname.replace(/\/+$/, "");
    if (!path) return false; // home pages
    // Sign-in pages. Many articles also carry a hidden sign-in popup, so only a box you can see counts.
    const passwords = [...document.querySelectorAll("input[type=password]")];
    if (passwords.some((el) => el.checkVisibility({ checkVisibilityCSS: true }))) return false;
    if (!isProbablyReaderable(document, { minContentLength: 140, minScore: 20 })) return false;

    let score = 0;
    const meta = (sel) => document.querySelector(sel)?.content?.toLowerCase() || "";
    if (meta('meta[property="og:type"]') === "article") score += 2;
    if (document.querySelector('meta[property="article:published_time"], meta[name="date"], time[datetime]')) score += 1;
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      if (/"@type"\s*:\s*"(Article|BlogPosting|NewsArticle|TechArticle|Report|ScholarlyArticle)"/i.test(s.textContent)) {
        score += 2;
        break;
      }
    }
    if (document.querySelector("article")) score += 1;
    if (/\/(posts?|blog|articles?|news|stories|p|essays?|writing|notes)\/|\/\d{4}\/\d{1,2}\//i.test(location.pathname + "/")) score += 1;
    if (path.split("/").pop().split("-").length >= 3) score += 1; // slug-like-url
    return score >= 2;
  }

  async function openReader(force) {
    const clone = document.cloneNode(true);
    const article = readArticle(clone, { charThreshold: 300 });
    if (!article) return;
    if (!force && (article.length || 0) < settings.minChars) return;
    const lang = document.documentElement.lang || "";
    const { id } = await chrome.runtime.sendMessage({
      type: "store",
      snapshot: settings.reportButton ? snapshotHTML(document) : null,
      article: {
        title: article.title || document.title,
        byline: article.byline,
        siteName: article.siteName || host,
        published: article.publishedTime,
        content: article.content,
        length: article.length,
        dir: article.dir,
        lang,
        url: location.href
      }
    });
    // replace() so Back goes to where you came from, not to the original page.
    location.replace(chrome.runtime.getURL("reader.html") + "?id=" + id + "&url=" + encodeURIComponent(location.href));
  }
})();
