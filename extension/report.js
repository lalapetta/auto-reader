// "⚑ Looks off": saves everything needed to reproduce a bad render into one file.
// Only set up when the "Show the report button" setting is on.
function setupReport() {
  const button = $("report"), panel = $("report-panel"), status = $("report-status");
  let screenshot = null;
  button.hidden = false;

  button.onclick = async () => {
    // Taken before the panel opens, so it shows the page as you saw it.
    if (panel.hidden) screenshot = await chrome.tabs.captureVisibleTab({ format: "jpeg", quality: 80 }).catch(() => null);
    panel.hidden = false;
    status.textContent = "";
    $("report-note").focus();
  };
  $("report-cancel").onclick = () => (panel.hidden = true);
  panel.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await saveReport($("report-note").value.trim(), screenshot);
      $("report-note").value = "";
      panel.hidden = true;
      // A tick on the flag for a moment, so you know it saved.
      button.textContent = "✓";
      setTimeout(() => (button.textContent = "⚑"), 2000);
    } catch (err) {
      console.error(err);
      status.textContent = "Couldn't save: " + err.message;
    }
  };
}

async function saveReport(note, screenshot) {
  const url = article?.url || params.get("url") || "";
  let originalPage = fetchedPage, source = fetchedPage && "download";
  if (!originalPage && (originalPage = await storedPage())) source = "page";
  if (!originalPage && url && (originalPage = await downloadPage(url))) source = "downloaded for this report";
  const report = {
    created: new Date().toISOString(),
    version: chrome.runtime.getManifest().version,
    note,
    url,
    // "page": as it looked in the tab. Otherwise fetched again, so it may differ.
    originalPageSource: source || null,
    environment: await environment(),
    settings: { reader: settings.reader, minChars: settings.minChars, forced: url ? hostMatches(new URL(url).hostname, settings.allowlist) : false },
    article: article && { ...article, content: undefined },
    extractedHTML: article?.content || null,
    renderedHTML: $("page").outerHTML,
    originalPage,
    screenshot
  };
  const host = url ? new URL(url).hostname.replace(/^www\./, "") : "unknown";
  const stamp = report.created.slice(0, 19).replace(/[:T]/g, "-");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 1)], { type: "application/json" }));
  link.download = `auto-reader-report-${stamp}-${host}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return link.download;
}

async function storedPage() {
  const id = params.get("id");
  const gz = id && (await chrome.runtime.sendMessage({ type: "get-snapshot", id }));
  if (!gz) return null;
  const bytes = Uint8Array.from(atob(gz), (c) => c.charCodeAt(0));
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}

async function downloadPage(url) {
  try {
    const res = await fetch(url, { credentials: "include" });
    return res.ok ? snapshotHTML(new DOMParser().parseFromString(await res.text(), "text/html")) : null;
  } catch {
    return null;
  }
}

async function environment() {
  const ua = await navigator.userAgentData
    ?.getHighEntropyValues(["platformVersion", "architecture", "bitness", "model", "fullVersionList"])
    .catch(() => null);
  return {
    userAgent: navigator.userAgent,
    // Browser names and versions, operating system and chip.
    client: ua || null,
    language: navigator.language,
    cpuCores: navigator.hardwareConcurrency,
    memoryGB: navigator.deviceMemory,
    screen: { width: screen.width, height: screen.height, pixelRatio: devicePixelRatio },
    window: { width: innerWidth, height: innerHeight, scrollY: Math.round(scrollY) }
  };
}
