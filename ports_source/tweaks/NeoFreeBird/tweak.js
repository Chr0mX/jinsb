// NeoFreeBird for jinsb - runs in the X app ("app" in package.json).
// A port of https://github.com/NeoFreeBird/app (commit 04a0c26, GPL-3.0; built on BHTwitter by BandarHL); this script is
// GPL-3.0 too. The X classes, selectors and feature switch names come from that commit unless a line says otherwise.
// A class or method that the installed X lacks is reported in the log, and that feature does nothing.
// always() works on every thread; hook() only runs when X calls the method on its main thread.

const off = value => value === undefined || value === null || value === false || value === "" || value === "Off";
const enabled = key => !off(pref(key));
const said = new Set();
function guard(what, fn) {                       // one failing feature does not stop the others; each error is logged once
  try { return fn(); } catch (e) { const line = what + ": " + e; if (!said.has(line)) { said.add(line); log(line); } }
}
const when = (key, value) => () => enabled(key) ? value : undefined;        // a hook's answer; undefined: the original's

// ---------------- methods that only have to say yes, no or nothing ----------------
const INTERSTITIALS = ["TFNTwitterStatus", "URTTimelineStatusItemViewModel", "T1TwitterCoreStatusViewModelAdapter"];
const ALWAYS = {
  noads: [
    ["TFNTwitterAPICommandContext", "allowPromotedContent", 0],
    ["TFNTwitterAccount", "isVideoDynamicAdEnabled", 0]],
  premiumoffer: [["T1ProfileSummaryView", "shouldShowGetVerifiedButton", 0]],
  sensitive: [
    ["TFNTwitterAccount", "isSensitiveTweetWarningsComposeEnabled", 0],
    ["TFNTwitterAccount", "isSensitiveTweetWarningsConsumeEnabled", 0],
    ["TFSTwitterSettings", "showSensitiveMedia", 1],
    ["+HFHealthSafetyFeature", "isTweetMedialInterstitialEnabled:", 0],
    ...INTERSTITIALS.flatMap(c => [[c, "hasImageInterstitial", 0], [c, "imageInterstitial", 0], [c, "innerImageInterstitial", 0],
      [c, "isPossiblySensitiveViewModelForAccount:", 0]])],
  quality: [
    ["T1ImageDisplayView", "_tfn_shouldUseHighestQualityImage", 1],
    ["T1ImageDisplayView", "_tfn_shouldUseHighQualityImage", 1],
    ["TAVTechnologicalPlayerInternalState", "allowsRaisedMaximumResolution", 1],
    ["TFNTwitterAccount", "isDoubleMaxZoomFor4KImagesEnabled", 1]],
  uploadhd: [
    ["T1VideoQualityUploadSettings", "shouldAllowFullHdVideoUpload:", 1],
    ["T1LongerVideoUploadEnabledConfig", "isUploadFullHDVideoEnabled", 1],
    ["T1LongerVideoUploadEnabledConfig", "isUploadFullHDVideoEnabledByDefault", 1]],
  grokcreate: [
    ["T1TweetComposeViewController", "photoEditorCanEditWithGrok:", 0],
    ["T1StatusPhotoEditorHandler", "photoEditorCanEditWithGrok:", 0]],
  blueverified: [
    ...["TFSTwitterUser", "TFSTwitterUserSource", "TFSTwitterTypeaheadUser"].flatMap(c => [[c, "isBlueVerified", 0], [c, "verified", 0]]),
    ["T1TwitterCoreStatusViewModelAdapter", "isFromUserBlueVerified", 0],
    ["T1TwitterCoreStatusViewModelAdapter", "isFromUserVerified", 0]],
  nohistory: [["TTSRecentSearchesDatastore", "_tse_setRecentSearch:", 0]],
  madeonx: [["T1StatusEditedOnXLabelAdapter", "shouldBeVisibleForViewModel:", 0]],
  spaces: [
    ["T1FleetLineHeaderController", "_t1_shouldShowFleetLine", 0],
    ["_TtC14T1TwitterSwift28FleetLineAccessoryController", "isHidden", 1],
    ["_TtC14T1TwitterSwift28FleetLineAccessoryController", "accessoryView", 0]],
  typing: [["Subsystem_ios_iosArm64_mainXChatConnectionManagerImpl", "onMeTypingConversationId:", 0]],
  screencapture: [["UIScreen", "isCaptured", 0]],
  focus: [
    ["TFNTwitterAccount", "shouldJumpBackToHomeWithActiveTimeStamp:inactiveTimeStamp:", 0],
    ["T1ViewControllerScribeEventObserver", "viewControllerApplicationDidBecomeActive:", 0]],
  blocktracking: [
    ["+TNUTalonUtilities", "sendTalonRequestForAnalytics:", 0],
    ["TFNTwitterAdsTPMIdSyncManager", "shouldCreateRedirectURLForURL:", 0]],
  docking: [["T1ImmersiveViewController", "isCurrentCardDockEligible", 0]],
  immersivescroll: [
    ["T1ImmersiveViewController", "allowsUpwardSwipeToDismiss", 0],
    ["T1ImmersiveViewControllerV2", "allowsUpwardSwipeToDismiss", 0]],
  scrollbar: [["+TFSAccountFeatureSwitches", "isShowsVerticalScrollIndicatorEnabled", 1]],
  fastblock: [
    ["TFNTwitterAccount", "isXDSAlertBlockUserEnabled", 0],
    ["TFNTwitterAccount", "shouldDisplayUserMuteConfirmationAlert", 0],
    ["TUIFollowButtonV2", "confirmBlock", 0]],
  undo: ["hasAccessToUndoSend", "isUndoSendTurnedOnForOriginalTweets", "isUndoSendTurnedOnForReplyTweets",
    "isUndoSendTurnedOnForQuoteTweets", "isUndoSendTurnedOnForTweetstormTweets", "isUndoSendTurnedOnForPollTweets"]
    .map(sel => ["T1UndoSendConfig", sel, 1]),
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

// Upstream asks with an alert, whose buttons need blocks; a script has none. Here the same tap has to come twice.
let armed = null;
function confirmed(key, what) {
  const now = Date.now();
  if (armed && armed.key === key && now - armed.at < 3000) { armed = null; return true; }
  armed = { key, at: now };
  toast("Tap again to " + what, 3);
  return false;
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
const FILTERS = ["noads", "premiumoffer", "trendvideos", "whotofollow", "prompts", "verified", "blockedrt", "retweets", "quotes", "ai", "paid"];
const nameOfClass = object => String(object.class());
function unwrap(item) {
  if (!item || typeof item.class !== "function") return [item, ""];
  let name = nameOfClass(item);
  if (name === "TFNDataViewItem" && can(item, name, "item")) { item = item.item(); name = nameOfClass(item); }
  return [item, name];
}
function isAd(item, name) {
  if (name.includes("GoogleNativeAd")) return true;
  if (ask(item, name, "isPromoted")) return true;
  const post = postBehind(item, name);
  if (post && post.isPromoted()) return true;
  if (name === "TwitterURT.URTTimelineTrendViewModel" || name === "TwitterURT.URTTimelineEventSummaryViewModel") {
    const info = ask(item, name, "scribeItem");
    return !!(info && (info.promoted_id || (info.objectForKey_ && info.objectForKey_("promoted_id"))));
  }
  return false;
}

// Where a list is shown: the classes of its controller and of everything above it.
const PLACES = {
  conversation: ["T1ConversationContainerViewController"], profile: ["T1ProfileViewController"],
  search: ["TTSSearchContainerViewController", "TTSSearchContainerViewControllerV2"],
  notifications: ["T1NotificationsViewController"], interactions: ["T1PostInteractionsViewController"],
  list: ["T1ListDetailsViewController", "_TtC33TwitterListsFeatureImplementation32ListDetailsContentViewController"],
};
function placeOf(controller) {
  const place = {}, kinds = Object.keys(PLACES).map(key => [key, PLACES[key].map(c => cls(c)).filter(c => c)]);
  for (let c = controller, depth = 0; c && depth < 12; depth++) {
    for (const [key, classes] of kinds) if (!place[key] && classes.some(k => c.isKindOfClass_(k))) place[key] = true;
    c = c.parentViewController() || c.navigationController() || c.presentingViewController();
  }
  return place;
}
function myUserID() {
  return guard("account", () => cls("T1HostViewController").sharedHostViewController().currentAccount().userID()) || 0;
}
// User ids are 64-bit and a script's numbers keep 53 bits; they are only compared with each other here.
const authorID = (item, name) => { const user = ask(item, name, "fromUser"); return user ? user.userID() : 0; };
const own = (item, name, mine) => mine !== 0 && authorID(item, name) === mine;
const relationState = (user, getter) => {
  if (!user || !user.respondsToSelector_("relationship")) return 0;
  const relationship = user.relationship();
  return relationship && relationship.respondsToSelector_(getter) ? relationship[getter]() : 0;
};

function conversationFacts(sections) {           // who started the thread, and whom they answered in it
  let root = 0;
  const answered = new Set(), items = [];
  for (const section of sections) if (Array.isArray(section)) for (const wrapped of section) items.push(unwrap(wrapped));
  const isReply = (item, name) => String(ask(item, name, "entryID") || "").includes("conversationthread");
  for (const [item, name] of items) if (!root && !isReply(item, name)) root = ask(item, name, "representedFromUserID") || 0;
  if (root) for (const [item, name] of items) {
    if (isReply(item, name) && ask(item, name, "representedFromUserID") === root) {
      const to = ask(item, name, "inReplyToUserID");
      if (to) answered.add(to);
    }
  }
  return { root, answered };
}
function hideVerified(item, name, context) {
  if (!ask(item, name, "isFromUserVerified") || ask(item, name, "displayAsBookmarked")) return false;
  const social = ask(item, name, "isReplyAndShouldShowSocialContext");
  if (context.place.conversation) {
    if (!String(ask(item, name, "entryID") || "").includes("conversationthread")) return false;
    const { root, answered } = context.thread;
    const user = ask(item, name, "representedFromUserID") || 0;
    if (root && (user === root || answered.has(user))) return false;
  } else if (social) return false;
  return ask(item, name, "representedFromUserFollowedByCurrentAccountState") !== 1;       // 1: you follow them
}
function hidden(item, name, context) {
  const on = context.on, place = context.place;
  if (on.noads && isAd(item, name)) return true;
  if (on.premiumoffer && name === "TwitterURT.URTTimelineMessageItemViewModel") return true;
  if (on.trendvideos && context.location === "OTHER" && name === "T1TwitterSwift.URTTimelineCarouselViewModel") return true;
  if (on.verified && !place.profile && !place.search && hideVerified(item, name, context)) return true;
  if (place.notifications) return false;
  if (on.blockedrt) {
    if (ask(item, name, "isRetweet") && relationState(ask(item, name, "representedFromUser"), "blockingCurrentAccountState") === 1) return true;
    if (place.list && (relationState(ask(item, name, "representedFromUser"), "blockedByCurrentAccountState") === 1 ||
        relationState(ask(item, name, "fromUser"), "blockedByCurrentAccountState") === 1)) return true;
  }
  if (on.prompts && name === "TwitterURT.URTTimelinePromptViewModel") return true;
  if (on.whotofollow && ask(item, name, "scribeComponent") === "suggest_who_to_follow") return true;
  if (on.whotofollow && place.profile && name === "T1TwitterSwift.URTTimelineCarouselViewModel") return true;
  if (!place.profile) {
    const elsewhere = !place.interactions;
    if (on.quotes && elsewhere && ask(item, name, "isQuoteStatus") && !own(item, name, context.me) && !ask(item, name, "isReplyAndShouldShowSocialContext")) return true;
    if (on.retweets && elsewhere && ask(item, name, "isRetweet") && !own(item, name, context.me)) return true;
    if (on.ai && ask(item, name, "hasAIGeneratedDisclosure") && !own(item, name, context.me)) return true;
    if (on.paid && ask(item, name, "hasPaidPromotionDisclosure") && !own(item, name, context.me)) return true;
  }
  const entry = String(ask(item, name, "entryID") || "");
  if (place.conversation && entry.startsWith("tweetdetailrelatedtweets")) return true;
  return !!(on.whotofollow && entry.includes("who-to-follow"));
}

const verdicts = new Map();                      // entryID -> hidden, for one combination of settings and place
let verdictsFor = "";
const HEADER = "TwitterURT.URTModuleHeaderViewModel", FOOTER = "TwitterURT.URTModuleFooterViewModel";
// The sections without what is hidden, or null when nothing is.
function filtered(controller, sections) {
  const on = {};
  for (const key of FILTERS) on[key] = enabled(key);
  if (!sections || !sections.length || !FILTERS.some(key => on[key])) return null;
  const context = { on, place: placeOf(controller), location: null, me: 0, thread: { root: 0, answered: new Set() } };
  if (on.trendvideos && controller.respondsToSelector_("adDisplayLocation")) context.location = controller.adDisplayLocation();
  if (on.quotes || on.retweets || on.ai || on.paid) context.me = myUserID();
  if (on.verified && context.place.conversation) context.thread = conversationFacts(sections);
  const signature = JSON.stringify([on, context.place, context.location, context.thread.root, [...context.thread.answered]]);
  if (signature !== verdictsFor || verdicts.size > 4000) { verdicts.clear(); verdictsFor = signature; }

  let gone = 0;
  const kept = [];
  for (const section of sections) {
    if (!Array.isArray(section)) { kept.push(section); continue; }
    const rows = section.map(unwrap);
    const drop = rows.map(([item, name]) => guard("filtering " + name, () => {
      const entry = ask(item, name, "entryID");
      if (entry && verdicts.has(entry)) return verdicts.get(entry);
      const verdict = hidden(item, name, context);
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
    const rest = guard("timeline", () => filtered(self, sections));
    rest ? orig(rest, restore) : orig();
  });
  hook("TFNItemsDataViewController", "updateSections:reconfigureItemIdentifiers:withRowAnimation:completion:",
    (self, orig, sections, ids, animation, done) => {
      const rest = guard("timeline", () => filtered(self, sections));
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
      const saved = operations.map((op, i) => keep(op.result(), "nfb_" + started + "_" + i + ".mp4")).filter(url => url);
      busy = false;
      if (!saved.length) return toast("Download failed", 3);
      toast(saved.length < urls.length ? (urls.length - saved.length) + " video(s) failed" : "Downloaded", 2);
      share(saved);
    } catch (e) { busy = false; log("download: " + e); toast("Download failed", 3); }
  };
  after(0.5, wait);
}

// ---------------- links ----------------
// Upstream: the share id parameters s, t, a go, known tracking parameters go, and the host can be changed.
const TRACKERS = new Set(["fbclid", "gclid", "gclsrc", "dclid", "gbraid", "wbraid", "msclkid", "twclid", "ttclid", "li_fat_id",
  "igshid", "igsh", "mc_cid", "mc_eid", "_hsenc", "_hsmi", "mkt_tok", "yclid", "ref_src"]);
const POST_LINK = /^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\/[^\/?#\s]+\/status\/\d+[^\s]*$/i;
function cleanShare(url) {
  if (typeof url !== "string") return url;
  const parts = url.match(/^(https?:\/\/)([^\/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/i);
  if (!parts) return url;
  let [, scheme, host, path, query = "", fragment = ""] = parts;
  if (enabled("striptracking") && query) {
    const kept = query.slice(1).split("&").filter(pair => {
      const key = pair.split("=")[0].toLowerCase();
      return key && !["s", "t", "a"].includes(key) && !key.startsWith("utm_") && !TRACKERS.has(key);
    });
    query = kept.length ? "?" + kept.join("&") : "";
  }
  const domain = String(pref("sharedomain") || "").trim();
  if (domain && /^(www\.|mobile\.)?(x|twitter)\.com$/i.test(host)) host = domain;
  return scheme + host + path + query + fragment;
}
function cleaned(orig) { const url = orig(), out = cleanShare(url); return out === url ? undefined : out; }

// ---------------- hooks that are only put in when their setting is first switched on ----------------
function hide(view) { view.setHidden_(true); view.setUserInteractionEnabled_(false); view.setAlpha_(0); }
function hideWhenShown(className, key) {
  hook(className, "didMoveToWindow", (self, orig) => { orig(); if (enabled(key)) guard(key, () => hide(self)); });
}
const HOOKS = {
  noads: () => hook("TFNTwitterStatus", "isCardHidden", self => enabled("noads") && self.isPromoted() ? true : undefined),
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
  viewcount: () => {
    hook("T1ConversationFooterTextView", "updateFooterTextView", (self, orig) => {
      const item = enabled("viewcount") ? guard("view count", () => self.footerItem()) : null;
      const count = item ? guard("view count", () => item.viewCount()) : null;
      if (count === null || count === undefined) return orig();
      item.setViewCount_(null);
      orig();
      item.setViewCount_(count);
    });
    hookInlineButtons();
  },
  bookmark: () => hookInlineButtons(),
  downvote: () => hookInlineButtons(),
  hidefollow: () => hook("TTAStatusAuthorView", "setFollowControlHidden:", (self, orig) => { enabled("hidefollow") ? orig(true) : orig(); }),
  hidemessage: () => hook("TTAStatusAuthorView", "_t1_screenshots_modified_setHidden:view:", (self, orig, value, view) => {
    const message = enabled("hidemessage") && view ? guard("message button", () => self.messageButton()) : null;
    if (message && view.isEqual_(message)) { view.setUserInteractionEnabled_(false); orig(true); } else orig();
  }),
  unrounded: () => {
    const full = (count, text) => {                // where the short number ("12.3K") stands, and the whole one
      const short = String(text).match(/\d[\d.,]*\s?[KMB](?![a-z])/);
      return short && typeof count === "number" ? [short.index, short[0].length, count.toLocaleString("en-US")] : null;
    };
    hook("T1ProfileFriendsFollowingViewModel", "_t1_followCountTextWithLabel:singularLabel:count:highlighted:",
      (self, orig, label, singular, count) => {
        const original = orig();
        if (!enabled("unrounded") || !original) return;
        const at = guard("follower count", () => full(count, original.string()));
        if (!at) return;
        const copy = original.mutableCopy();
        copy.replaceCharactersInRange_withString_([at[0], at[1]], at[2]);
        return copy;
      });
    hook("T1ProfileDisplayNormalMainContentProvider", "_tweetsSubtitle", (self, orig) => {
      const original = orig();
      if (!enabled("unrounded") || typeof original !== "string") return;
      const at = guard("post count", () => full(self.viewModel().tweetCount(), original));
      return at ? original.slice(0, at[0]) + at[2] + original.slice(at[0] + at[1]) : undefined;
    });
  },
  followbutton: () => hook("TFSTwitterRelationship", "superFollowEligibleState",
    self => enabled("followbutton") && self.superFollowingState() !== 1 ? 2 : undefined),
  squareavatars: () => {
    hook("+TUIAvatarImageView", "avatarImageViewStyleWithProfileImageShape:identityType:", when("squareavatars", 3));
    for (const c of ["TFNAvatarImageView", "TUIAvatarImageView"])
      hook(c, "setStyle:", (self, orig, style) => { enabled("squareavatars") && style === 2 ? orig(3) : orig(); });
  },
  fullframe: () => hook("T1StandardStatusAttachmentViewAdapter", "displayType",
    self => enabled("fullframe") && self.attachmentType() === 2 ? 1 : undefined),
  hidemedia: () => hook("T1StandardStatusAttachmentViewAdapter", "shouldBeVisibleForViewModel:", (self, orig) => {
    const visible = orig();
    return visible && enabled("hidemedia") && [2, 3, 4].includes(self.attachmentType()) ? false : undefined;
  }),
  prompts: () => hideWhenShown("TFNPillControl", "prompts"),                   // the "new posts" pill
  tweetbutton: () => hideWhenShown("TFNFloatingActionButton", "tweetbutton"),
  grokcreate: () => hideWhenShown("T1StandardStatusAskGrokButtonView", "grokcreate"),
  spaces: () => {
    for (const sel of ["intrinsicContentSize", "sizeThatFits:"])
      hook("T1FleetLineView", sel, (self, orig) => { const size = orig(); return enabled("spaces") ? [size[0], 0] : undefined; });
  },
  customtimelines: () => {
    hook("_TtC32TwitterHomeFeatureImplementation35HomeTimelineContainerViewController",
      "pinnedTimelinesRepository:didChangeWithPinnedTimelineModels:",
      (self, orig, repository) => { enabled("customtimelines") ? orig(repository, []) : orig(); });
    hook("_TtC32TwitterHomeFeatureImplementation31CachedPinnedTimelinesRepository", "updatePinnedTimelines:",
      (self, orig) => { if (!enabled("customtimelines")) orig(); });
  },
  trends: () => {
    const Explore = "_TtC14T1TwitterSwift28GuideContainerViewController";
    hook(Explore, "viewDidLoad", (self, orig) => {
      orig();
      if (enabled("trends")) guard("trends", () => {
        const view = self.viewIfLoaded();
        if (view) { view.setHidden_(true); view.setUserInteractionEnabled_(false); }
        const chrome = cls("_TtC14T1TwitterSwift23URTChromeViewController");
        if (chrome) for (const child of self.childViewControllers()) if (child.isKindOfClass_(chrome)) child.view().setHidden_(true);
      });
    });
    hook(Explore, "tfn_navigationBarAccessoryView", when("trends", null));
  },
  nohistory: () => hook("TTSRecentSearchesDatastore", "recentSearches", when("nohistory", [])),
  immersivescroll: () => {
    const upward = (self, gesture) => guard("swipe", () => {
      const Pan = cls("UIPanGestureRecognizer");
      return !!Pan && gesture.isKindOfClass_(Pan) && gesture.velocityInView_(self.view())[1] < 0;
    });
    for (const c of ["T1ImmersiveViewController", "T1ImmersiveViewControllerV2"]) {
      hook(c, "gestureRecognizerShouldBegin:", (self, orig, gesture) => enabled("immersivescroll") && upward(self, gesture) ? false : undefined);
      hook(c, "handlePan:", (self, orig, pan) => { if (!(enabled("immersivescroll") && upward(self, pan))) orig(); });
    }
  },
  doubletap: () => hookDoubleTap(),
  likeconfirm: () => {
    hook("TTAStatusInlineActionsView", "didTapInlineActionButton:", (self, orig, button) => {
      const heart = enabled("likeconfirm") ? cls("TTAStatusInlineFavoriteButton") : null;
      if (heart && button && button.isKindOfClass_(heart) && !confirmed("like " + button, "like")) return;
      orig();
    });
    hookDoubleTap();
  },
  followconfirm: () => {
    hook("TUIFollowControl", "_followUser:event:", (self, orig) => { if (!enabled("followconfirm") || confirmed("follow " + self, "follow")) orig(); });
    hook("TUIFollowButtonV2", "buttonTapped", (self, orig) => { if (!enabled("followconfirm") || confirmed("follow " + self, "follow")) orig(); });
  },
  // Only the reply bar: the composer's Post button passes an argument that may be no object, which a script cannot take.
  tweetconfirm: () => hook("T1PersistentComposeViewController", "_t1_sendReply",
    (self, orig) => { if (!enabled("tweetconfirm") || confirmed("reply " + self, "send the reply")) orig(); }),
  fastblock: () => {
    for (const verb of ["Block", "Unblock", "BlockMessage", "UnblockMessage"])
      hook("TUIFollowControl", "_" + verb[0].toLowerCase() + verb.slice(1) + "User:event:", (self, orig, user, event) => {
        enabled("fastblock") ? self["_do" + verb + "User_event_"](user, event) : orig();
      });
  },
  undo: () => {
    const seconds = () => enabled("undo") ? Number(pref("undo")) : 0;
    hook("T1UndoSendConfig", "undoTimeInterval", () => seconds() || undefined);
    hook("TFNTwitterComposition", "undoTimeInterval", () => seconds() || undefined);
    hook("TFNTwitterComposition", "undoableSendDate", self => {
      const added = seconds() ? self.undoableAddedDate() : null;
      return added ? added.dateByAddingTimeInterval_(seconds()) : undefined;
    });
  },
  polls: () => {
    for (const sel of ["stringForKey:", "stringForKey:defaultValue:"])
      hook("TFCCardData", sel, (self, orig, key) => {
        const title = orig();
        const match = enabled("polls") && typeof key === "string" ? key.match(/^choice([1-4])_label$/) : null;
        if (!match || !title) return;
        return guard("poll", () => {
          if (self.boolForKey_("counts_are_final") || orig("selected_choice")) return title;      // results show already
          let total = 0, votes = 0;
          for (let i = 1; i <= 4; i++) {
            const name = "choice" + i + "_count";
            const count = Number(self.numberForKey_(name) || self.numberFromStringForKey_(name) || 0);
            total += count;
            if (i === Number(match[1])) votes = count;
          }
          return total > 0 ? title + " (" + Math.round(100 * votes / total) + "%)" : title;
        }) || title;
      });
  },
  blocktracking: () => {
    hook("TFSTwitterEntityURL", "url", self => enabled("blocktracking") ? self.expandedURL() || undefined : undefined);
    const unchanged = (self, orig, url) => enabled("blocktracking") ? url : undefined;
    hook("+T1TwitterClickIDHandler", "URLByAppendingTwitterClickIDIfNecessary:status:account:scribePage:scribeComponent:", unchanged);
    hook("T1UnifiedCardBrowserDestinationHandlerHelper", "urlByAppendingTwitterClickIDToUrl:scribeComponent:", unchanged);
    hook("T1UnifiedCardXLinkDestinationHandlerHelper", "urlByAppendingTwitterClickIDToUrl:scribeComponent:", unchanged);
    hook("TFNTwitterAdsTPMIdSyncManager", "createRedirectURLForURLIfNeeded:", unchanged);
    hook("+TUCJobDetailsComponentModel", "conditionallyApplyPromotedContentClickID:toDestination:",
      (self, orig, click, destination) => enabled("blocktracking") ? destination : undefined);
  },
  striptracking: () => hookSharing(),
  sharedomain: () => hookSharing(),
  safari: () => hook("SFSafariViewController", "viewWillAppear:", (self, orig) => {
    const url = enabled("safari") ? guard("Safari", () => self.initialURL()) : null;
    const address = url ? String(url.absoluteString()) : "";
    if (!address || /(twitter|x)\.com\/(account|i\/flow)\//.test(address)) return orig();      // signing in stays in the app
    cls("UIApplication").sharedApplication().openURL_options_completionHandler_(url, {}, null);
    self.dismissViewControllerAnimated_completion_(false, null);
  }),
  // Upstream always does this; here it is a setting. It only changes what the app believes, not what X's servers allow.
  premium: () => hook("TFNTwitterAccount", "isSubscribedTo:",
    (self, orig, tier) => enabled("premium") && [0, 7, 8].includes(tier) ? true : undefined),
};

const once = {};
function put(key, install) { if (!once[key]) { once[key] = true; install(); } }
function hookInlineButtons() {
  put("inline", () => hook("+TTAStatusInlineActionsView", "_t1_inlineActionViewClassesForViewModel:options:displayType:account:",
    (self, orig) => {
      const list = orig();
      const gone = [["viewcount", "TTAStatusInlineAnalyticsButton"], ["bookmark", "TTAStatusInlineBookmarkButton"],
        ["downvote", "TTAStatusInlineDownvoteButton"]].filter(([key]) => enabled(key)).map(([, name]) => name);
      if (!gone.length || !Array.isArray(list)) return;
      const kept = list.filter(c => !gone.includes(String(c)));
      return kept.length < list.length ? kept : undefined;
    }));
}
function hookDoubleTap() {
  put("doubletap hook", () => hook("_TtC14T1TwitterSwift32ImmersiveDoubleTapLikePluginView", "handleDoubleTap:", (self, orig) => {
    if (enabled("doubletap")) return;
    if (!enabled("likeconfirm") || confirmed("like twice " + self, "like")) orig();
  }));
}
function hookSharing() {
  put("sharing", () => {
    hook("TFNTwitterStatus", "twitterURLForShareWithSParam:", (self, orig) => cleaned(orig));
    hook("+TFNTwitterStatus", "twitterURLForShareWithSParam:username:statusID:", (self, orig) => cleaned(orig));
    hook("TFSTwitterUserReference", "twitterURLForShare", (self, orig) => cleaned(orig));
    hook("TFSTwitterUserReference", "twitterURLForCopy", (self, orig) => cleaned(orig));
    hook("T1ActivityItemProvider", "_tfn_statusURLStringForActivityType:sParam:fallback:", (self, orig) => cleaned(orig));
    guard("copied links", () => {                 // the pasteboard is of a private class: asked for while running
      const board = String(cls("UIPasteboard").generalPasteboard().class());
      hook(board, "setString:", (self, orig, text) => {
        const link = typeof text === "string" && POST_LINK.test(text) ? cleanShare(text) : text;
        link === text ? orig() : orig(link);
      });
    });
  });
}

// ---------------- feature switches ----------------
// X reads these very often, and each read on the main thread goes through the script: scrolling can get slower, so
// the whole group has a switch of its own. The table is upstream's FeatureSwitchRules.m: [setting, value, keys].
const SWITCHES = [
  ["customtimelines", false, ["hometimeline_pinned_tabs_topics_enabled", "hometimeline_pinned_tabs_generic_timelines_enabled", "hometimeline_pinned_tabs_sticky_warm_start_enabled", "super_follow_subscriptions_home_timeline_tab_sticky_enabled", "hometimeline_pinned_tabs_limit", "hometimeline_pinned_tabs_management_pinnedsection_inline_limit", "hometimeline_pinned_tabs_management_topics_inline_limit", "hometimeline_pinned_tabs_pinned_trailing_accessory_enabled"]],
  ["autotranslate", false, ["grok_translations_post_auto_translation_is_enabled", "grok_translations_bio_auto_translation_is_enabled", "grok_translations_community_note_auto_translation_is_enabled", "grok_translations_notification_auto_translation_is_enabled", "grok_translations_immersive_auto_translate_is_enabled"]],
  ["grokcreate", 0, ["grok_edit_with_grok_button_under_post_focal_enabled", "grok_edit_with_grok_button_under_post_preview_enabled", "ios_composer_grok_button_enabled", "grok_imagine_composer_enabled", "grok_composer_imagine_is_enabled", "grok_composer_attachment_imagine_menu_is_enabled", "grok_timeline_preview_imagine_menu_is_enabled", "grok_timeline_video_imagine_menu_is_enabled", "grok_timeline_slideshow_imagine_menu_is_enabled", "grok_ios_edit_photo_post_button_enabled", "grok_ios_imagine_cta_focal_enabled", "grok_ios_imagine_cta_reply_enabled", "grok_ios_imagine_cta_timeline_enabled", "grok_ios_imagine_cta_profile_enabled", "grok_immersive_create_own_button_enabled"]],
  ["grokanalyze", false, ["grok_ios_author_view_analyze_button_via_backend_enabled", "ios_ui_inline_actions_grok_replaces_view_count_enabled", "grok_ios_profile_summary_enabled", "grok_ios_grok_bot_upsells_enabled", "grok_ios_grok_bot_sidebar_enabled", "grok_ios_grok_bot_home_header_enabled", "grok_ios_grok_bot_home_hero_enabled", "grok_ios_grok_bot_preset_enabled", "grok_ios_grok_bot_tab_icon_enabled", "xchat_ask_grok_enabled", "grok_explain_text_selection_ask_grok_enabled"]],
  ["blocktracking", false, ["ad_formats_click_id_enabled", "wcl_unified_cards_likely_open_link_prefetch_enabled"]],
  ["grokanalyze", true, ["post_about_hide_grok_pills_enabled"]],
  ["articles", 0, ["articles_timeline_profile_tab_enabled"]],
  ["highlights", 0, ["highlights_tweets_tab_ui_enabled"]],
  ["replycontext", 0, ["ios_tweet_detail_conversation_context_removal_enabled"]],
  ["carousel", false, ["ios_ui_multi_media_carousel_avatar_avoidance_enabled", "ios_ui_multi_media_carousel_enabled", "ios_ui_quote_tweet_multi_media_carousel_enabled"]],
  ["captions", false, ["ios_tav_default_closed_captions_enabled", "ios_audio_transcription_subtitles_vod_enabled"]],
  ["fastblock", false, ["ios_alert_block_user_enabled", "ios_alert_mute_user_enabled"]],
  ["focus", 315360000, ["home_timeline_foreground_refresh_min_background_seconds"]],
  ["immersivescroll", -1, ["immersive_video_auto_advance_duration_threshold"]],
  ["downvote", false, ["conversational_replies_ios_downvote_enabled"]],
  ["noads", false, ["ssp_ads_spotlight", "ssp_ads_spotlight_client_only_integration", "ssp_ads_spotlight_client_only_integration_preload", "ssp_ads_home_enabled", "ssp_ads_home_client_only_integration", "ssp_ads_profile", "ssp_ads_profile_client_only_integration_enabled", "ssp_ads_immersive", "ssp_ads_immersive_client_only_integration", "ssp_ads_tweet_details", "ssp_ads_tweet_details_client_only_integration"]],
  ["whotofollow", true, ["wtf_device_follow_nudge_turn_off_reactive_blending_enabled"]],
  ["upsells", false, ["ios_profile_analytics_upsell_enabled", "ios_profile_analytics_upsell_possible_enabled", "ios_profile_upgrade_upsell_enabled", "ios_profile_upgrade_upsell_swapper_enabled", "ios_profile_visitor_upsell_enabled", "subscriptions_upsells_get_verified_profile", "subscriptions_upsells_reply_boost_enabled", "subscriptions_upsells_reply_boost_popup_enabled", "subscriptions_upsells_post_analytics_enabled", "subscriptions_upsells_creator_support_post_conversation_enabled", "longform_notetweets_composer_upsell_enabled", "longform_notetweets_composer_auto_upsell_enabled", "subscriptions_cta_on_replies_enabled", "super_follow_upsell_sticky_button_enabled", "subscriptions_new_paywall_enabled", "subscriptions_offers_promotional_enabled", "subscriptions_gifting_premium_enabled", "subscriptions_gifting_premium_intro_copy_enabled", "subscriptions_ios_download_to_offline_upsell_enabled", "ios_notifications_blue_verified_introductory_offer_visible", "ios_notifications_blue_verified_introductory_offer_prefix_visible", "dash_items_download_grok_enabled", "ios_tweet_promote_button_enabled", "ios_tweet_promote_button_timeline_enabled", "ios_tweet_promote_button_in_tweet_composer_enabled", "ios_tweet_promote_button_in_overflow_menu_enabled", "ios_tweet_promote_button_in_focal_top_toolbar_enabled", "ios_tweet_promote_button_in_focal_bottom_toolbar_enabled", "ios_tweet_promote_button_in_focal_top_analytics_enabled", "ios_tweet_promote_button_in_post_analytics_enabled", "ios_tweet_promote_button_boost_again_in_top_toolbar_enabled", "ios_tweet_promote_button_sent_tweet_toast_enabled", "ios_tweet_promote_button_third_party_boost_enabled", "thirdparty_boost_author_view_button_enabled"]]
];
const rules = new Map();
for (const [setting, value, keys] of SWITCHES) for (const key of keys) {
  if (!rules.has(key)) rules.set(key, []);
  rules.get(key).push([setting, value]);
}
function override(key) {
  if (!enabled("switches") || typeof key !== "string") return undefined;
  let list = rules.get(key);
  if (!list && key.startsWith("ios_button_layout_fix") && key.endsWith("_enabled")) list = [["grokcreate", false]];
  if (list) for (const [setting, value] of list) if (enabled(setting)) return value;
  return undefined;
}
function hookSwitches() {
  const answer = convert => (self, orig, key) => { const value = override(key); return value === undefined ? undefined : convert(value); };
  for (const c of ["TFSFeatureSwitches", "TFSInstrumentedFeatureSwitches"]) {
    for (const sel of ["boolForKey:", "unsafePeekBoolForKey:"]) hook(c, sel, answer(Boolean));
    for (const sel of ["integerForKey:", "unsafePeekIntegerForKey:", "doubleForKey:", "unsafePeekDoubleForKey:"]) hook(c, sel, answer(Number));
    for (const sel of ["numberForKey:", "rawValueForKey:"]) hook(c, sel, answer(value => value));
    hook(c, "hasNonDefaultValueForKey:", answer(() => true));
  }
}

// ---------------- start, settings, switch ----------------
function apply() {
  applyAlways();
  for (const key in HOOKS) if (enabled(key)) put("hook " + key, HOOKS[key]);
  if (enabled("switches")) put("switches", hookSwitches);
  if (FILTERS.some(enabled)) put("timelines", hookTimelines);
}
apply();
onPrefs(() => { apply(); if (once.timelines) filterScreen(); });
onSwitch(() => { busy = false; took = false; armed = null; });

guard("old downloads", () => {
  const names = files().contentsOfDirectoryAtPath_error_(temporary(), null) || [];
  for (const file of names) if (String(file).startsWith("nfb_")) files().removeItemAtPath_error_(temporary() + "/" + file, null);
});
if (once.timelines) filterScreen();
log("NeoFreeBird on iOS " + device.system + " ready");
