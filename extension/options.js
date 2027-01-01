const $ = (id) => document.getElementById(id);
const lines = (t) => t.split("\n").map((l) => l.trim()).filter(Boolean);

(async () => {
  const s = await getSettings();
  $("enabled").checked = s.enabled;
  $("onlyNewTabs").checked = s.onlyNewTabs;
  if ($("readCaptions")) $("readCaptions").checked = s.tts.readCaptions;
  $("reportButton").checked = s.reportButton;
  $("minChars").value = s.minChars;
  $("blocklist").value = s.blocklist.join("\n");
  $("allowlist").value = s.allowlist.join("\n");
})();

$("save").onclick = async () => {
  const { tts } = await getSettings();
  await chrome.storage.sync.set({
    tts: { ...tts, readCaptions: $("readCaptions")?.checked ?? tts.readCaptions },
    enabled: $("enabled").checked,
    onlyNewTabs: $("onlyNewTabs").checked,
    reportButton: $("reportButton").checked,
    minChars: Number($("minChars").value) || 0,
    blocklist: lines($("blocklist").value),
    allowlist: lines($("allowlist").value)
  });
  $("saved").textContent = "Saved";
  setTimeout(() => ($("saved").textContent = ""), 1500);
};

$("reset").onclick = () => ($("blocklist").value = DEFAULT_SETTINGS.blocklist.join("\n"));
