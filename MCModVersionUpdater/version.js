for (const node of document.querySelectorAll("[data-extension-version]")) {
  node.textContent = `v${chrome.runtime.getManifest().version}`;
}

for (const node of document.querySelectorAll("[data-extension-update]")) {
  chrome.runtime.sendMessage({ type: "CHECK_FOR_UPDATE" }, (response) => {
    if (chrome.runtime.lastError || !response?.result) return;
    const link = document.createElement("a");
    link.href = response.result.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = `Update available: v${response.result.version}`;
    node.append(link);
  });
}
