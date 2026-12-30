importScripts("settings.js");

// Tabs opened recently, for the "only new tabs" option. Kept in session storage
// because the service worker can be stopped at any time.
chrome.tabs.onCreated.addListener(async (tab) => {
  const { fresh = {} } = await chrome.storage.session.get("fresh");
  fresh[tab.id] = Date.now();
  await chrome.storage.session.set({ fresh });
});

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  handle(msg, sender).then(reply);
  return true;
});

async function handle(msg, sender) {
  const tabId = sender.tab?.id;
  if (msg.type === "check") {
    const { fresh = {}, bypass = {} } = await chrome.storage.session.get(["fresh", "bypass"]);
    const freshTab = !!fresh[tabId] && Date.now() - fresh[tabId] < 60000;
    delete fresh[tabId];
    const skip = bypass[tabId] === msg.url;
    if (skip) delete bypass[tabId];
    await chrome.storage.session.set({ fresh, bypass });
    return { freshTab, bypass: skip };
  }
  if (msg.type === "store") {
    const id = crypto.randomUUID();
    const all = await chrome.storage.session.get(null);
    const old = Object.keys(all).filter((k) => k.startsWith("a:")).sort((a, b) => all[a].t - all[b].t);
    if (old.length > 30) await chrome.storage.session.remove(old.slice(0, old.length - 30));
    await chrome.storage.session.set({ ["a:" + id]: { t: Date.now(), article: msg.article } });
    return { id };
  }
  if (msg.type === "get") {
    const key = "a:" + msg.id;
    return (await chrome.storage.session.get(key))[key]?.article || null;
  }
  if (msg.type === "bypass") {
    // Let the next load of this URL in this tab show the original page.
    const { bypass = {} } = await chrome.storage.session.get("bypass");
    bypass[tabId] = msg.url;
    await chrome.storage.session.set({ bypass });
    return true;
  }
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const { fresh = {}, bypass = {} } = await chrome.storage.session.get(["fresh", "bypass"]);
  delete fresh[tabId];
  delete bypass[tabId];
  await chrome.storage.session.set({ fresh, bypass });
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.session.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" });
  chrome.contextMenus.create({ id: "open-link", title: "Open link in Reader", contexts: ["link"] });
  chrome.contextMenus.create({ id: "open-page", title: "Open page in Reader", contexts: ["page"] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "open-link") {
    chrome.tabs.create({ url: chrome.runtime.getURL("reader.html") + "?url=" + encodeURIComponent(info.linkUrl), index: tab.index + 1 });
  } else if (info.menuItemId === "open-page") {
    forceReader(tab);
  }
});

chrome.commands.onCommand.addListener(async (cmd, tab) => {
  if (cmd !== "toggle-reader" || !tab) return;
  if (tab.url?.startsWith(chrome.runtime.getURL("reader.html"))) {
    chrome.runtime.sendMessage({ type: "show-original", tabId: tab.id }).catch(() => {});
  } else {
    forceReader(tab);
  }
});

function forceReader(tab) {
  chrome.tabs.sendMessage(tab.id, { type: "force-reader" }).catch(() => {});
}
