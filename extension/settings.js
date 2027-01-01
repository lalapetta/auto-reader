// Shared by the content script, popup, options and background.
const DEFAULT_SETTINGS = {
  enabled: true,
  onlyNewTabs: false,
  minChars: 1200,
  reportButton: false,
  blocklist: [
    "google.*", "youtube.com", "youtu.be", "amazon.*", "ebay.*", "bing.com", "duckduckgo.com",
    "news.ycombinator.com", "reddit.com", "twitter.com", "x.com", "facebook.com", "instagram.com",
    "tiktok.com", "linkedin.com", "threads.net", "bsky.app", "github.com", "gitlab.com",
    "stackoverflow.com", "stackexchange.com", "netflix.com", "twitch.tv", "spotify.com",
    "discord.com", "slack.com", "notion.so", "figma.com", "chatgpt.com", "claude.ai",
    "localhost", "127.0.0.1"
  ],
  allowlist: [],
  reader: { theme: "light", font: "serif", size: 20, width: 680 },
  tts: { voice: "af_heart", speed: 1, readCaptions: false }
};

async function getSettings() {
  const s = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  s.reader = Object.assign({}, DEFAULT_SETTINGS.reader, s.reader);
  s.tts = Object.assign({}, DEFAULT_SETTINGS.tts, s.tts);
  return s;
}

// "google.*" matches google.com, google.co.uk...; "github.com" also matches gist.github.com.
function hostMatches(host, list) {
  host = host.toLowerCase().replace(/^www\./, "");
  return list.some((raw) => {
    const entry = raw.trim().toLowerCase().replace(/^www\./, "");
    if (!entry) return false;
    const esc = entry.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
    const pattern = esc.endsWith("\\.*") ? esc.slice(0, -3) + "\\.[a-z.]+" : esc.replace(/\*/g, "[^.]*");
    return new RegExp("(^|\\.)" + pattern + "$").test(host);
  });
}

// The page as the reader saw it, for problem reports. Scripts (except the article
// metadata), form values and security tokens are left out.
function snapshotHTML(doc) {
  const copy = doc.cloneNode(true).documentElement;
  copy.querySelectorAll('script:not([type="application/ld+json"]), meta[name*="csrf" i], meta[name*="token" i]').forEach((n) => n.remove());
  copy.querySelectorAll("input").forEach((n) => n.removeAttribute("value"));
  copy.querySelectorAll("textarea").forEach((n) => (n.textContent = ""));
  return "<!DOCTYPE html>\n" + copy.outerHTML;
}
