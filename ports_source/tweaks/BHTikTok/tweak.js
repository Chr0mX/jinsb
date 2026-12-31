// BHTikTok++ for jinsb - runs in the TikTok app ("app" in package.json).
// A port of https://github.com/raulsaeed/BHTikTokPlusPlus (commit 6add794), which builds on BHTikTok by BandarHL.
// The TikTok classes and selectors come from that commit unless a line says otherwise. Upstream names no TikTok version:
// a class or method that the installed build lacks is reported in the log, and that feature does nothing.
// always() works on every thread; hook() only runs when TikTok calls the method on its main thread.

const enabled = key => !!pref(key);
const said = new Set();
function guard(what, fn) {                       // one failing feature does not stop the others; each error is logged once
  try { return fn(); } catch (e) { const line = what + ": " + e; if (!said.has(line)) { said.add(line); log(line); } }
}

// ---------------- methods that only have to say yes, no or nothing ----------------
const GROUPS = {
  refresh: [["AWENewFeedTableViewController", "disablePullToRefreshGestureRecognizer", 1]],
  unsensitive: [["AWEMaskInfoModel", "showMask", 0]],
  warnings: [
    ["AWEPlayInteractionWarningElementView", "warningImage", 0],
    ["AWEPlayInteractionWarningElementView", "warningLabel", 0]],
  live: [
    ["AWEAwemeModel", "live_callInitWithDictyCategoryMethod:", 0],
    ["+AWEAwemeModel", "liveStreamURLJSONTransformer", 0],
    ["+AWEAwemeModel", "relatedLiveJSONTransformer", 0],
    ["+AWEAwemeModel", "rawModelFromLiveRoomModel:", 0],
    ["+AWEAwemeModel", "aweLiveRoom_subModelPropertyKey", 0]],
  uploadhd: [
    ["ACCCreationPublishAction", "is_open_hd", 1],
    ["ACCCreationPublishAction", "is_have_hd", 1]],
};
const switches = {};
function applyAlways() {
  for (const key in GROUPS) {
    if (switches[key]) for (const turn of switches[key]) turn(enabled(key));
    else if (enabled(key)) switches[key] = GROUPS[key].map(([c, sel, value]) => always(c, sel, value));
  }
}

// ---------------- the For You list: ads and recommendation cards ----------------
// The ad hook is the one of jinsb's TikTok Lite. isUserRecommendBigCard is the mark upstream skips cards by.
const marked = (video, name) => { try { return !!video[name](); } catch (e) { return false; } };
hook("AWEHotListDataController", "handleResponseModel:pullType:pullSuccess:", (self, orig, answer, type, ok) => {
  guard("feed list", () => {
    const ads = enabled("noads"), cards = enabled("recommendations");
    const videos = (ads || cards) && answer ? answer.awemeList() : null;
    if (!videos) return;
    const kept = videos.filter(v => !(ads && marked(v, "isAds")) && !(cards && marked(v, "isUserRecommendBigCard")));
    if (kept.length && kept.length < videos.length) { answer.setAwemeList_(kept); log((videos.length - kept.length) + " videos left out"); }
  });
  orig(answer, type, ok);
});

// ---------------- hooks that are only put in when their setting is first switched on ----------------
const installed = {};
function lazy(key, install) { if (enabled(key) && !installed[key]) { installed[key] = true; install(); } }

// A recommendation card that reached the feed anyway is scrolled past.
function hookSkipCards() {
  hook("AWEPlayVideoPlayerController", "containerDidFullyDisplayWithReason:", (self, orig) => {
    orig();
    if (enabled("recommendations")) guard("skip recommendation", () => {
      const feed = cls("AWENewFeedTableViewController"), parent = self.container() && self.container().parentViewController();
      if (feed && parent && parent.isKindOfClass_(feed) && parent.currentAweme() && parent.currentAweme().isUserRecommendBigCard())
        parent.scrollToNextVideo();
    });
  });
}

// TikTok's own "Save video". The videos saved with this tweak's button do not need it.
function hookWatermark() {
  hook("AWEAwemeACLItem", "watermarkType", () => enabled("watermark") ? 1 : undefined);       // undefined: the original's value
  hook("AWEAwemeACLItem", "setWatermarkType:", (self, orig) => { enabled("watermark") ? orig(1) : orig(); });
}

function hookUploadHD() {
  for (const sel of ["setIs_open_hd:", "setIs_have_hd:"])
    hook("ACCCreationPublishAction", sel, (self, orig) => { enabled("uploadhd") ? orig(true) : orig(); });
}

// ---------------- region ----------------
// The table of upstream's Settings/CountryTable.m: name, code, MCC, MNC.
const REGIONS = [
  ["Saudi Arabia", "SA", "420", "01"], ["Taiwan", "TW", "466", "01"], ["Hong Kong", "HK", "454", "00"],
  ["Macao", "MO", "455", "00"], ["Japan", "JP", "440", "00"], ["South Korea", "KR", "450", "05"],
  ["United Kingdom", "GB", "234", "30"], ["United States", "US", "310", "00"], ["Australia", "AU", "505", "02"],
  ["Canada", "CA", "302", "720"], ["Argentina", "AR", "722", "07"], ["Philippines", "PH", "515", "02"],
  ["Laos", "LA", "457", "01"], ["Malaysia", "MY", "502", "13"], ["Thailand", "TH", "520", "18"],
  ["Singapore", "SG", "525", "01"], ["Indonesia", "ID", "510", "01"], ["Vietnam", "VN", "452", "01"],
  ["Anguilla", "AI", "365", "840"], ["Panama", "PA", "714", "04"], ["Germany", "DE", "262", "01"],
  ["Russia", "RU", "250", "01"], ["France", "FR", "208", "10"], ["Finland", "FI", "244", "91"],
  ["Italy", "IT", "222", "10"], ["Pakistan", "PK", "410", "01"], ["Denmark", "DK", "238", "01"],
  ["Norway", "NO", "242", "01"], ["Sudan", "SD", "634", "01"], ["Romania", "RO", "226", "01"],
  ["United Arab Emirates", "AE", "424", "02"], ["Egypt", "EG", "602", "01"], ["Lebanon", "LB", "415", "01"],
  ["Mexico", "MX", "334", "030"], ["Brazil", "BR", "724", "06"], ["Turkey", "TR", "286", "01"],
  ["Kuwait", "KW", "419", "02"], ["Algeria", "DZ", "603", "01"]
];
let region = null;
const low = r => r[1].toLowerCase(), code = r => r[1], name = r => r[0];
const REGION_GETTERS = [
  ["CTCarrier", "mobileCountryCode", r => r[2]],
  ["CTCarrier", "mobileNetworkCode", r => r[3]],
  ["CTCarrier", "isoCountryCode", code],
  ["TTKStoreRegionService", "storeRegion", low],
  ["TTKStoreRegionService", "getStoreRegion", low],
  ["+TIKTOKRegionManager", "systemRegion", code],
  ["+TIKTOKRegionManager", "region", code],
  ["+TIKTOKRegionManager", "mccmnc", r => r[2] + r[3]],
  ["+TIKTOKRegionManager", "storeRegion", code],
  ["+TIKTOKRegionManager", "currentRegionV2", code],
  ["+TIKTOKRegionManager", "localRegion", code],
  ["TTKPassportAppStoreRegionModel", "storeRegion", low],
  ["TTKPassportAppStoreRegionModel", "localizedCountryName", name],
  ["ATSRegionCacheManager", "getRegion", low],
  ["ATSRegionCacheManager", "storeRegionFromCache", low],
  ["ATSRegionCacheManager", "storeRegionFromTTNetNotification:", low],
  ["ATSRegionCacheManager", "region", low],
  ["TTKStoreRegionModel", "storeRegion", code],
  ["TTInstallIDManager", "currentAppRegion", code],
  ["BDInstallGlobalConfig", "currentAppRegion", code],
];
const REGION_SETTERS = [
  ["CTCarrier", "setIsoCountryCode:", code],
  ["TTKStoreRegionService", "setStoreRegion:", low],
  ["TTKPassportAppStoreRegionModel", "setStoreRegion:", low],
  ["TTKPassportAppStoreRegionModel", "setLocalizedCountryName:", name],
  ["ATSRegionCacheManager", "setRegion:", low],
  ["TTKStoreRegionModel", "setStoreRegion:", code],
  ["TTInstallIDManager", "setCurrentAppRegion:", code],
  ["BDInstallGlobalConfig", "setCurrentAppRegion:", code],
];
let regionHooked = false;
function applyRegion() {
  region = REGIONS.find(r => r[0] === pref("region")) || null;
  if (!region || regionHooked) return;
  regionHooked = true;
  for (const [c, sel, value] of REGION_GETTERS) hook(c, sel, () => region ? value(region) : undefined);
  for (const [c, sel, value] of REGION_SETTERS) hook(c, sel, (self, orig) => { region ? orig(value(region)) : orig(); });
}

// ---------------- buttons on a video ----------------
const TAG = { menu: 771001, eye: 771002, panel: 771003, flag: 771004, toast: 771005, action: 771010 };
const white = () => cls("UIColor").whiteColor();
const shade = () => cls("UIColor").blackColor().colorWithAlphaComponent_(0.65);
const icon = symbol => cls("UIImage").systemImageNamed_(symbol);

// A script cannot make a class, so a button is its own target: its action is accessibilityActivate, which nothing else
// sends without VoiceOver, and the hook below answers it for this tweak's tags.
function newButton(tag) {
  const button = cls("UIButton").buttonWithType_(1);
  button.setTag_(tag);
  button.setTintColor_(white());
  button.addTarget_action_forControlEvents_(button, "accessibilityActivate", 64);       // touch up inside
  return button;
}
function pin(view, cell, top, width, height) {
  view.setTranslatesAutoresizingMaskIntoConstraints_(false);
  cell.addSubview_(view);
  const safe = cell.safeAreaLayoutGuide();
  cls("NSLayoutConstraint").activateConstraints_([
    view.topAnchor().constraintEqualToAnchor_constant_(safe.topAnchor(), top),
    view.trailingAnchor().constraintEqualToAnchor_constant_(safe.trailingAnchor(), -10),
    view.widthAnchor().constraintEqualToConstant_(width),
    view.heightAnchor().constraintEqualToConstant_(height)]);
}
function label(tag, frame) {
  const l = cls("UILabel").alloc().initWithFrame_(frame);
  l.setTag_(tag);
  l.setTextColor_(white());
  l.setFont_(cls("UIFont").boldSystemFontOfSize_(13));
  return l;
}
function toast(cell, text, seconds) {
  guard("message", () => {
    let l = cell.viewWithTag_(TAG.toast);
    if (!l) {
      l = label(TAG.toast, [0, 0, 260, 34]);
      l.setTextAlignment_(1);
      l.setBackgroundColor_(shade());
      const b = cell.bounds();
      l.setFrame_([(b[2] - 260) / 2, b[3] * 0.62, 260, 34]);
      cell.addSubview_(l);
    }
    l.setText_(text);
    if (seconds) after(seconds, () => guard("message", () => { if (l.text() === text) l.removeFromSuperview(); }));
  });
}

function setElements(cell, hidden) {
  cell.viewController().interactionController().hideAllElements_exceptArray_(hidden, null);
  const eye = cell.viewWithTag_(TAG.eye);
  eye.setAccessibilityValue_(hidden ? "hidden" : "shown");
  eye.setImage_forState_(icon(hidden ? "eye" : "eye.slash"), 0);
}
function closePanel(cell) { const panel = cell.viewWithTag_(TAG.panel); if (panel) panel.removeFromSuperview(); return !!panel; }

function decorate(cell) {
  closePanel(cell);
  let menu = cell.viewWithTag_(TAG.menu), eye = cell.viewWithTag_(TAG.eye);
  if (enabled("download")) {
    if (!menu) { menu = newButton(TAG.menu); menu.setImage_forState_(icon("arrow.down"), 0); pin(menu, cell, 90, 30, 30); }
    menu.setHidden_(false);
    cell.bringSubviewToFront_(menu);
  } else if (menu) menu.setHidden_(true);
  if (eye && eye.accessibilityValue() === "hidden") guard("show the interface", () => setElements(cell, false));   // a reused cell
  if (enabled("hideui")) {
    if (!eye) { eye = newButton(TAG.eye); eye.setImage_forState_(icon("eye.slash"), 0); pin(eye, cell, 50, 30, 30); }
    eye.setHidden_(false);
    cell.bringSubviewToFront_(eye);
  } else if (eye) eye.setHidden_(true);
}

const cells = [];                                // the last few cells seen, for a change of the settings
function remember(cell) { cells.push(cell); if (cells.length > 8) cells.shift(); }

for (const c of ["AWEFeedViewTemplateCell", "AWEAwemeDetailTableViewCell"])
  for (const sel of ["configWithModel:", "configureWithModel:"])
    hook(c, sel, (self, orig) => { orig(); guard("buttons", () => { remember(self); decorate(self); }); });

// ---------------- download ----------------
// NSData reads the address on a background queue of TikTok (NSInvocationOperation needs no block), a timer waits for it,
// and the share sheet then offers "Save Video" / "Save Image" / "Save to Files".
let queue = null, busy = false;

function urlOf(urlModel) {                       // upstream's choice: the last mp4 / jpeg / mp3 address, else the first one
  const list = urlModel ? urlModel.originURLList() || [] : [];
  return list.filter(u => /video_mp4|\.jpeg|\.mp3/.test(u)).pop() || list[0] || null;
}
function extensionOf(url, otherwise) { const m = String(url).match(/\.(jpe?g|png|heic|webp|mp3|m4a)(\?|$)/i); return m ? m[1].toLowerCase() : otherwise; }
const files = () => cls("NSFileManager").defaultManager();
const temporary = () => String(files().temporaryDirectory().path());

// data -> a file that iOS can really play or show, else null. `extensions` are tried in turn (mp3 / m4a).
function keep(data, stem, extensions, kind) {
  if (!data) return null;
  for (const ext of extensions) {
    const path = temporary() + "/" + stem + "." + ext;
    if (!files().createFileAtPath_contents_attributes_(path, data, null)) continue;
    const url = cls("NSURL").fileURLWithPath_(path);
    const good = kind === "image" ? cls("UIImage").imageWithContentsOfFile_(path) : cls("AVURLAsset").URLAssetWithURL_options_(url, null).isPlayable();
    if (good) return url;
    files().removeItemAtPath_error_(path, null);
  }
  return null;
}
function share(cell, urls) {
  const app = cls("UIApplication").sharedApplication();
  let top = app.keyWindow().rootViewController();
  for (let next; (next = top.presentedViewController()); ) top = next;
  const sheet = cls("UIActivityViewController").alloc().initWithActivityItems_applicationActivities_(urls, null);
  const popover = sheet.popoverPresentationController();                       // iPad
  if (popover) { const b = cell.bounds(); popover.setSourceView_(cell); popover.setSourceRect_([b[2] / 2, b[3] / 2, 1, 1]); }
  top.presentViewController_animated_completion_(sheet, true, null);
}
// items: [{ url, extensions, kind }]
function download(cell, items) {
  if (busy) return toast(cell, "Still downloading", 2);
  if (!items.length || items.some(i => !i.url)) return toast(cell, "No address for this file", 3);
  if (!queue) queue = cls("NSOperationQueue").alloc().init();
  const operations = items.map(item => {
    const op = cls("NSInvocationOperation").alloc().initWithTarget_selector_object_(cls("NSData"), "dataWithContentsOfURL:", cls("NSURL").URLWithString_(item.url));
    queue.addOperation_(op);
    return op;
  });
  busy = true;
  toast(cell, "Downloading…");
  const started = Date.now(), stem = "bhtt_" + started;
  const wait = () => {
    try {
      if (!operations.every(op => op.isFinished())) {
        if (Date.now() - started > 180000) throw new Error("no answer in 3 minutes");
        return after(0.5, wait);
      }
      const saved = operations.map((op, i) => keep(op.result(), stem + "_" + i, items[i].extensions, items[i].kind)).filter(url => url);
      busy = false;
      if (!saved.length) return toast(cell, "Download failed", 3);
      toast(cell, saved.length < items.length ? (items.length - saved.length) + " file(s) failed" : "Downloaded", 2);
      share(cell, saved);
    } catch (e) { busy = false; log("download: " + e); toast(cell, "Download failed", 3); }
  };
  after(0.5, wait);
}

// ---------------- what the panel does ----------------
const video = model => [{ url: urlOf(model.video().playURL()), extensions: ["mp4"], kind: "video" }];
// The HD file comes from tikwm.com, a third party that is given the id of the video (as upstream does).
const videoHD = model => [{ url: "https://tikwm.com/video/media/hdplay/" + model.itemID() + ".mp4", extensions: ["mp4"], kind: "video" }];
const musicURL = model => model.music() ? urlOf(model.music().playURL()) : null;
function music(model) {                          // upstream saved the video's address as "mp3"; this is the music's own address
  const url = musicURL(model), first = extensionOf(url, "mp3");
  return [{ url, extensions: [first, first === "mp3" ? "m4a" : "mp3"], kind: "audio" }];
}
const photo = p => { const url = urlOf(p.originPhotoURL()); return { url, extensions: [extensionOf(url, "jpg")], kind: "image" }; };
const photosOf = model => guard("photo album", () => { const album = model.photoAlbum(); return album && album.photos(); }) || [];     // none: a video
function photoOnScreen(cell) {
  const vc = cell.viewController();
  if (!String(vc._ivarDescription()).includes("_photoAlbumController")) return -1;       // valueForKey: would end the app
  const index = vc.valueForKey_("_photoAlbumController").currentIndexPath();
  return index ? index.row() : -1;
}

// Upstream copied music_songName (the name of the song) as the description. The two names tried here are NOT from
// upstream and not confirmed: when neither answers, the log lists the model's methods with "desc" in them, and one of
// those goes into the setting "Description method".
function descriptionOf(model) {
  for (const getter of [String(pref("descriptionmethod") || "").trim(), "descriptionString", "desc"]) {
    if (!getter || !model.respondsToSelector_(getter)) continue;
    const text = model[getter]();
    if (typeof text === "string" && text) return text;
  }
  log("no description found. Methods with 'desc': " + String(model._shortMethodDescription()).split("\n").filter(l => /desc/i.test(l)).join(" | "));
  return null;
}
function copy(cell, text, what) {
  if (!text) return toast(cell, "No " + what + " to copy", 3);
  cls("UIPasteboard").generalPasteboard().setString_(text);
  toast(cell, "Copied: " + what, 2);
}

const ACTIONS = [
  { title: "Save video", on: "video", run: (cell, m) => download(cell, video(m)) },
  { title: "Save HD video", on: "video", run: (cell, m) => download(cell, videoHD(m)) },
  { title: "Save this photo", on: "photos", run: (cell, m) => {
      const i = photoOnScreen(cell), all = photosOf(m);
      if (i < 0 || i >= all.length) return toast(cell, "Current photo unknown: use Save all", 3);
      download(cell, [photo(all[i])]);
    } },
  { title: "Save all photos", on: "photos", run: (cell, m) => download(cell, photosOf(m).map(photo)) },
  { title: "Save music", run: (cell, m) => download(cell, music(m)) },
  { title: "Copy video link", on: "video", run: (cell, m) => copy(cell, urlOf(m.video().playURL()), "video link") },
  { title: "Copy music link", run: (cell, m) => copy(cell, musicURL(m), "music link") },
  { title: "Copy description", run: (cell, m) => copy(cell, descriptionOf(m), "description") },
];

function openPanel(cell) {
  if (closePanel(cell)) return;                  // a second tap closes it
  const model = cell.viewController().model();
  const kind = photosOf(model).length ? "photos" : "video";
  const shown = ACTIONS.map((action, i) => [action, i]).filter(([action]) => !action.on || action.on === kind);
  const panel = cls("UIView").alloc().initWithFrame_([0, 0, 170, shown.length * 34]);
  panel.setTag_(TAG.panel);
  shown.forEach(([action, i], row) => {
    const button = newButton(TAG.action + i);
    button.setTitle_forState_(action.title, 0);
    button.setBackgroundColor_(shade());
    button.setFrame_([0, row * 34, 170, 30]);
    panel.addSubview_(button);
  });
  pin(panel, cell, 130, 170, shown.length * 34);
}

hook("UIButton", "accessibilityActivate", self => {
  const tag = self.tag();
  if (tag !== TAG.menu && tag !== TAG.eye && !(tag >= TAG.action && tag < TAG.action + ACTIONS.length)) return;      // not ours: the original
  guard("button " + tag, () => {
    if (tag === TAG.menu) return openPanel(self.superview());
    if (tag === TAG.eye) return setElements(self.superview(), self.accessibilityValue() !== "hidden");
    const cell = self.superview().superview(), model = cell.viewController().model();
    closePanel(cell);
    ACTIONS[tag - TAG.action].run(cell, model);
  });
  return true;
});

// ---------------- upload region: a flag before the author's name ----------------
const flagOf = country => String.fromCodePoint(...[...country.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65));
function hookFlag() {
  hook("AWEPlayInteractionAuthorView", "layoutSubviews", (self, orig) => {
    orig();
    guard("upload region", () => {
      let l = self.viewWithTag_(TAG.flag);
      const controller = enabled("uploadregion") ? self.yy_viewController() : null, model = controller && controller.model();
      const country = String((model && model.region()) || "");
      if (!/^[A-Za-z]{2}$/.test(country)) { if (l) l.removeFromSuperview(); return; }
      const stack = cls("UIStackView");
      for (const part of self.subviews()) {
        if (!part.isKindOfClass_(stack)) continue;
        const f = part.frame();
        if (f[0] !== 39.5) part.setFrame_([39.5, f[1], f[2], f[3]]);
      }
      if (!l) { l = label(TAG.flag, [0, 2, 39.5, 20.5]); self.addSubview_(l); }
      const text = flagOf(country) + " •";
      if (l.text() !== text) { l.setText_(text); l.sizeToFit(); }      // only on a change: this method runs often
    });
  });
}

// ---------------- start, settings, switch ----------------
function apply() {
  applyAlways();
  applyRegion();
  lazy("recommendations", hookSkipCards);
  lazy("watermark", hookWatermark);
  lazy("uploadhd", hookUploadHD);
  lazy("uploadregion", hookFlag);
}
apply();
onPrefs(() => { apply(); for (const cell of cells) guard("buttons", () => decorate(cell)); });
onSwitch(state => {
  busy = false;
  for (const cell of cells) guard("buttons", () => {
    if (state) return decorate(cell);
    closePanel(cell);
    const eye = cell.viewWithTag_(TAG.eye), menu = cell.viewWithTag_(TAG.menu);
    if (eye && eye.accessibilityValue() === "hidden") setElements(cell, false);
    for (const button of [eye, menu]) if (button) button.setHidden_(true);
  });
});

// Downloads of an earlier run, and the video that was on screen before the tweak came in.
guard("old downloads", () => {
  const names = files().contentsOfDirectoryAtPath_error_(temporary(), null) || [];
  for (const file of names) if (String(file).startsWith("bhtt_")) files().removeItemAtPath_error_(temporary() + "/" + file, null);
});
guard("buttons at start", () => {
  const kinds = ["AWEFeedViewTemplateCell", "AWEAwemeDetailTableViewCell"].map(c => cls(c)).filter(c => c);
  if (!kinds.length) return log("no video cell class found: the buttons will not appear on this build");
  for (const cell of views("UITableViewCell")) if (kinds.some(k => cell.isKindOfClass_(k))) { remember(cell); decorate(cell); }
});
log("BHTikTok++ on iOS " + device.system + " ready");
