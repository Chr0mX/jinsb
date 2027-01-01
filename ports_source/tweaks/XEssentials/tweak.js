// X Essentials for jinsb - runs in the X app ("app" in package.json).
// A small cut of the NeoFreeBird port next to it (https://github.com/NeoFreeBird/app, commit 04a0c26, GPL-3.0; built on
// BHTwitter by BandarHL): no ads, no sponsored posts, video download, no sensitive media warnings. This script is GPL-3.0 too.
// The X classes, selectors and feature switch names come from that commit unless a line says otherwise.
// A class or method that the installed X lacks is reported in the log, and that feature does nothing.
// always() works on every thread; hook() only runs when X calls the method on its main thread.

const off = value => value === undefined || value === null || value === false || value === "" || value === "Off";
const enabled = key => !off(pref(key));
const said = new Set();
function guard(what, fn) {                       // one failing feature does not stop the others; each error is logged once
  try { return fn(); } catch (e) { const line = what + ": " + e; if (!said.has(line)) { said.add(line); log(line); } }
}

// ---------------- methods that only have to say yes, no or nothing ----------------
const INTERSTITIALS = ["TFNTwitterStatus", "URTTimelineStatusItemViewModel", "T1TwitterCoreStatusViewModelAdapter"];
const ALWAYS = {
  noads: [                                       // X is told not to ask for promoted content, and has no video ads
    ["TFNTwitterAPICommandContext", "allowPromotedContent", 0],
    ["TFNTwitterAccount", "isVideoDynamicAdEnabled", 0]],
  sensitive: [
    ["TFNTwitterAccount", "isSensitiveTweetWarningsComposeEnabled", 0],
    ["TFNTwitterAccount", "isSensitiveTweetWarningsConsumeEnabled", 0],
    ["TFSTwitterSettings", "showSensitiveMedia", 1],
    ["+HFHealthSafetyFeature", "isTweetMedialInterstitialEnabled:", 0],
    ...INTERSTITIALS.flatMap(c => [[c, "hasImageInterstitial", 0], [c, "imageInterstitial", 0], [c, "innerImageInterstitial", 0],
      [c, "isPossiblySensitiveViewModelForAccount:", 0]])],
};
const replaced = {};
function applyAlways() {
  for (const key in ALWAYS) {
    if (replaced[key]) for (const turn of replaced[key]) turn(enabled(key));
    else if (enabled(key)) replaced[key] = ALWAYS[key].map(([c, sel, value]) => always(c, sel, value));
  }
}

// ---------------- messages on screen ----------------
const keyWindow = () => cls("UIApplication").sharedApplication().keyWindow();
let toastLabel = null;
function toast(text, seconds) {
  guard("message", () => {
    if (toastLabel) toastLabel.removeFromSuperview();
    const window = keyWindow(), b = window.bounds();
    const l = cls("UILabel").alloc().initWithFrame_([(b[2] - 280) / 2, b[3] * 0.7, 280, 36]);
    l.setTextAlignment_(1);
    l.setTextColor_(cls("UIColor").whiteColor());
    l.setBackgroundColor_(cls("UIColor").blackColor().colorWithAlphaComponent_(0.75));
    l.setFont_(cls("UIFont").boldSystemFontOfSize_(14));
    l.setText_(text);
    window.addSubview_(l);
    toastLabel = l;
    if (seconds) after(seconds, () => guard("message", () => { if (toastLabel === l) { l.removeFromSuperview(); toastLabel = null; } }));
  });
}

// ---------------- what a class can answer, asked once per class ----------------
const answers = {}, reported = new Set();
function can(item, name, selector) {
  const known = answers[name] || (answers[name] = {});
  return selector in known ? known[selector] : (known[selector] = !!item.respondsToSelector_(selector));
}
const ask = (item, name, selector) => can(item, name, selector) ? item[selector]() : undefined;
// The post (TFNTwitterStatus) that a view model holds, when it has a `status` getter. Upstream also reads an ivar of that name;
// a script cannot tell that such an ivar exists without dumping the whole object (_ivarDescription prints every value, and
// valueForKey: on a missing key ends the app), so only the getter is used.
function postBehind(item, name) {
  const post = ask(item, name, "status");
  return post && typeof post === "object" ? post : null;
}

// ---------------- the timelines ----------------
// Items are removed from the lists before they reach the screen (home, profile, search, replies), so no gaps are left.
const FILTERS = ["noads", "sponsored"];
const nameOfClass = object => String(object.class());
function unwrap(item) {
  if (!item || typeof item.class !== "function") return [item, ""];
  let name = nameOfClass(item);
  if (name === "TFNDataViewItem" && can(item, name, "item")) { item = item.item(); name = nameOfClass(item); }
  return [item, name];
}
const isGoogleAd = name => name.includes("GoogleNativeAd");
function isSponsored(item, name) {
  if (ask(item, name, "isPromoted")) return true;
  const post = postBehind(item, name);
  if (post && post.isPromoted()) return true;
  if (name === "TwitterURT.URTTimelineTrendViewModel" || name === "TwitterURT.URTTimelineEventSummaryViewModel") {
    const info = ask(item, name, "scribeItem");
    return !!(info && (info.promoted_id || (info.objectForKey_ && info.objectForKey_("promoted_id"))));
  }
  return false;
}
function hidden(item, name, on) {
  return (on.noads && isGoogleAd(name)) || (on.sponsored && !isGoogleAd(name) && isSponsored(item, name));
}

const verdicts = new Map();                      // entryID -> hidden, for one combination of settings
let verdictsFor = "";
const HEADER = "TwitterURT.URTModuleHeaderViewModel", FOOTER = "TwitterURT.URTModuleFooterViewModel";
// The sections without what is hidden, or null when nothing is.
function filtered(sections) {
  const on = {};
  for (const key of FILTERS) on[key] = enabled(key);
  if (!sections || !sections.length || !FILTERS.some(key => on[key])) return null;
  const signature = JSON.stringify(on);
  if (signature !== verdictsFor || verdicts.size > 4000) { verdicts.clear(); verdictsFor = signature; }

  let gone = 0;
  const kept = [];
  for (const section of sections) {
    if (!Array.isArray(section)) { kept.push(section); continue; }
    const rows = section.map(unwrap);
    const drop = rows.map(([item, name]) => guard("filtering " + name, () => {
      const entry = ask(item, name, "entryID");
      if (entry && verdicts.has(entry)) return verdicts.get(entry);
      const verdict = hidden(item, name, on);
      if (entry) verdicts.set(entry, verdict);
      return verdict;
    }) === true);
    for (let i = 0; i < rows.length; i++) {      // a module whose content is all gone loses its header and footer
      if (drop[i] || rows[i][1] !== HEADER) continue;
      let j = i + 1, content = 0, all = true;
      for (; j < rows.length && rows[j][1] !== HEADER && rows[j][1] !== FOOTER; j++) { content++; all = all && drop[j]; }
      if (content && all) { drop[i] = true; if (j < rows.length && rows[j][1] === FOOTER) drop[j] = true; }
    }
    const rest = section.filter((_, i) => !drop[i]);
    gone += section.length - rest.length;
    if (rest.length) kept.push(rest);
  }
  return gone ? kept : null;
}
function hookTimelines() {
  hook("TFNItemsDataViewController", "setSections:restoreScrollPosition:", (self, orig, sections, restore) => {
    const rest = guard("timeline", () => filtered(sections));
    rest ? orig(rest, restore) : orig();
  });
  hook("TFNItemsDataViewController", "updateSections:reconfigureItemIdentifiers:withRowAnimation:completion:",
    (self, orig, sections, ids, animation, done) => {
      const rest = guard("timeline", () => filtered(sections));
      rest ? orig(rest, ids, animation, done) : orig();
    });
}
function filterScreen() {                        // the timeline on screen was filled before the tweak came in
  guard("timeline on screen", () => {
    const Items = cls("TFNItemsDataViewController"), seen = new Set();
    if (!Items) return;
    for (const list of views("UICollectionView").concat(views("UITableView")))
      for (let r = list.nextResponder(); r; r = r.nextResponder())
        if (r.isKindOfClass_(Items)) {
          const id = String(r);
          if (!seen.has(id)) { seen.add(id); r.setSections_restoreScrollPosition_(r.sections(), true); }
          break;
        }
  });
}

// ---------------- download ----------------
// A long press on a post's share button. (Upstream adds a menu entry, which needs a block, and re-muxes with FFmpeg.)
// Every video and GIF of the post is saved in its highest mp4 quality; the share sheet then offers "Save Video".
let queue = null, busy = false, took = false;

function statusOf(model) {
  const name = nameOfClass(model);
  if (can(model, name, "entities")) return model;
  const post = postBehind(model, name);
  if (post && can(post, nameOfClass(post), "entities")) return post;
  if (!reported.has(name)) {                    // once per class: what it could offer instead
    reported.add(name);
    log("download: no post found behind " + name + ". Methods that may hold it: " +
      String(model._shortMethodDescription()).split("\n").filter(l => /status|entit|media/i.test(l)).slice(0, 20).join(" | "));
  }
  return null;
}
function videosOf(button) {
  const row = cls("TTAStatusInlineActionsView");
  let view = button;
  for (let depth = 0; view && row && !view.isKindOfClass_(row) && depth < 6; depth++) view = view.superview();
  const model = view && row && view.isKindOfClass_(row) ? view.viewModel() : null;
  const status = model ? statusOf(model) : null;
  const entities = status && status.entities();
  const media = (entities && entities.media()) || [];
  const urls = [];
  for (const m of media) {
    if (!m.respondsToSelector_("mediaType") || (m.mediaType() !== 2 && m.mediaType() !== 3)) continue;     // 2 GIF, 3 video
    let best = null, pixels = -1;
    for (const variant of m.videoInfo().variants() || []) {
      const url = String(variant.url() || "");
      if (!url || variant.contentType() !== "video/mp4") continue;
      const size = url.match(/\/(\d+)x(\d+)\//), area = size ? size[1] * size[2] : 0;
      if (area > pixels) { pixels = area; best = url; }
    }
    if (best) urls.push(best);
  }
  return urls;
}
const files = () => cls("NSFileManager").defaultManager();
const temporary = () => String(files().temporaryDirectory().path());
function keep(data, name) {                      // data -> a file that iOS can play, else null
  if (!data) return null;
  const path = temporary() + "/" + name;
  if (!files().createFileAtPath_contents_attributes_(path, data, null)) return null;
  const url = cls("NSURL").fileURLWithPath_(path);
  if (cls("AVURLAsset").URLAssetWithURL_options_(url, null).isPlayable()) return url;
  files().removeItemAtPath_error_(path, null);
  return null;
}
function share(urls) {
  const window = keyWindow();
  let top = window.rootViewController();
  for (let next; (next = top.presentedViewController()); ) top = next;
  const sheet = cls("UIActivityViewController").alloc().initWithActivityItems_applicationActivities_(urls, null);
  const popover = sheet.popoverPresentationController();                       // iPad
  if (popover) { const b = window.bounds(); popover.setSourceView_(window); popover.setSourceRect_([b[2] / 2, b[3] / 2, 1, 1]); }
  top.presentViewController_animated_completion_(sheet, true, null);
}
function download(urls) {
  if (busy) return toast("Still downloading", 2);
  if (!queue) queue = cls("NSOperationQueue").alloc().init();
  const operations = urls.map(url => {             // NSData reads the address on a background queue of X
    const op = cls("NSInvocationOperation").alloc().initWithTarget_selector_object_(cls("NSData"), "dataWithContentsOfURL:", cls("NSURL").URLWithString_(url));
    queue.addOperation_(op);
    return op;
  });
  busy = true;
  toast("Downloading…");
  const started = Date.now();
  const wait = () => {
    try {
      if (!operations.every(op => op.isFinished())) {
        if (Date.now() - started > 180000) throw new Error("no answer in 3 minutes");
        return after(0.5, wait);
      }
      const saved = operations.map((op, i) => keep(op.result(), "xe_" + started + "_" + i + ".mp4")).filter(url => url);
      busy = false;
      if (!saved.length) return toast("Download failed", 3);
      toast(saved.length < urls.length ? (urls.length - saved.length) + " video(s) failed" : "Downloaded", 2);
      share(saved);
    } catch (e) { busy = false; log("download: " + e); toast("Download failed", 3); }
  };
  after(0.5, wait);
}

// ---------------- hooks that are only put in when their setting is first switched on ----------------
const HOOKS = {
  sponsored: () => hook("TFNTwitterStatus", "isCardHidden", self => enabled("sponsored") && self.isPromoted() ? true : undefined),
  sensitive: () => {
    hook("XDSSensitiveMediaOverlay", "setHidden:", (self, orig) => { enabled("sensitive") ? orig(true) : orig(); });
    hook("XDSSensitiveMediaOverlay", "didMoveToWindow", (self, orig) => { orig(); if (enabled("sensitive")) self.setHidden_(true); });
  },
  download: () => hook("TTAStatusInlineShareButton", "didLongPressActionButton:", (self, orig, gesture) => {
    const state = gesture.state();
    if (state === 1) {                             // the press has just begun
      const urls = enabled("download") ? guard("download", () => videosOf(self)) || [] : [];
      took = urls.length > 0;
      if (took) guard("download", () => download(urls));
    }
    if (!took) orig();
    if (state >= 3) took = false;
  }),
};

// ---------------- X's own ad features ----------------
// Upstream switches these off through X's feature switch table (FeatureSwitchRules.m, "hide_promoted"). X reads that table
// very often, and each read on the main thread goes through the script: scrolling can get slower, so it is a setting.
const AD_SWITCHES = new Set(["ssp_ads_spotlight", "ssp_ads_spotlight_client_only_integration", "ssp_ads_spotlight_client_only_integration_preload",
  "ssp_ads_home_enabled", "ssp_ads_home_client_only_integration", "ssp_ads_profile", "ssp_ads_profile_client_only_integration_enabled",
  "ssp_ads_immersive", "ssp_ads_immersive_client_only_integration", "ssp_ads_tweet_details", "ssp_ads_tweet_details_client_only_integration"]);
function hookAdSwitches() {
  const answer = (self, orig, key) => enabled("adfeatures") && AD_SWITCHES.has(key) ? false : undefined;
  for (const c of ["TFSFeatureSwitches", "TFSInstrumentedFeatureSwitches"])
    for (const sel of ["boolForKey:", "unsafePeekBoolForKey:", "numberForKey:", "rawValueForKey:"]) hook(c, sel, answer);
}

// ---------------- start, settings, switch ----------------
const once = {};
function put(key, install) { if (!once[key]) { once[key] = true; install(); } }
function apply() {
  applyAlways();
  for (const key in HOOKS) if (enabled(key)) put("hook " + key, HOOKS[key]);
  if (enabled("adfeatures")) put("adfeatures", hookAdSwitches);
  if (FILTERS.some(enabled)) put("timelines", hookTimelines);
}
apply();
onPrefs(() => { apply(); if (once.timelines) filterScreen(); });
onSwitch(() => { busy = false; took = false; });

guard("old downloads", () => {
  const names = files().contentsOfDirectoryAtPath_error_(temporary(), null) || [];
  for (const file of names) if (String(file).startsWith("xe_")) files().removeItemAtPath_error_(temporary() + "/" + file, null);
});
if (once.timelines) filterScreen();
log("X Essentials on iOS " + device.system + " ready");
