function markAds(allowed) {
  document.documentElement.toggleAttribute("data-cg-ads-allowed", !!allowed);
}

chrome.storage.local.get("adsAllowed").then(function (stored) {
  markAds(stored.adsAllowed);
});

chrome.storage.onChanged.addListener(function (changes) {
  if (changes.adsAllowed) markAds(changes.adsAllowed.newValue);
});
