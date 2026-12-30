(async () => {
  const s = await getSettings();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = "";
  try { host = new URL(tab.url).hostname.replace(/^www\./, ""); } catch {}
  const web = /^https?:/.test(tab.url || "");

  for (const key of ["enabled", "onlyNewTabs"]) {
    const box = document.getElementById(key);
    box.checked = s[key];
    box.onchange = () => chrome.storage.sync.set({ [key]: box.checked });
  }

  const now = document.getElementById("now");
  const never = document.getElementById("never");
  const always = document.getElementById("always");
  if (!web) { now.disabled = never.disabled = always.disabled = true; return; }

  document.getElementById("host").textContent = host;
  const refresh = () => {
    never.textContent = hostMatches(host, s.blocklist) ? "Allow on this site again" : "Never on this site";
    always.textContent = hostMatches(host, s.allowlist) ? "Stop forcing on this site" : "Always on this site";
  };
  refresh();

  now.onclick = () => { chrome.tabs.sendMessage(tab.id, { type: "force-reader" }); window.close(); };
  never.onclick = () => toggle("blocklist");
  always.onclick = () => toggle("allowlist");

  async function toggle(listName) {
    const list = s[listName];
    if (hostMatches(host, list)) s[listName] = list.filter((e) => !hostMatches(host, [e]));
    else list.push(host);
    await chrome.storage.sync.set({ [listName]: s[listName] });
    refresh();
  }
})();
