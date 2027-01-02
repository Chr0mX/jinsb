// WhatsApp Keep for jinsb - runs in the WhatsApp app ("app" in package.json).
// Keeps what the sender deleted or edited: the method that applies a "delete for everyone" and the one that applies an edit
// are turned into methods that do nothing, so the message, its text and its photos and videos stay as they were.
//
// Which methods those are is not certain. The class and selector of each are settings. The delete pair comes from the method
// list that 1.3 printed on a real WhatsApp (iOS 27.0.1): WAChatStorage internalRevokeMessages:... - it takes a flag "outgoing:",
// and nothing shows yet that it is only used for messages from others, so it is expected to stop your own "delete for
// everyone" from disappearing on your side too. The edit pair is empty: "Log the calls" (below) shows which methods run when
// an edit arrives. Nothing here has been seen working on a device.
// View once: two more lists of methods (a selector field may hold several, separated by commas). The defaults come from the method
// list and the call log of a real WhatsApp (iOS 27.0.1, 1.13 test): WAMessage markViewOnceMessageExpiredIfPossible and setViewOnceCount:
// ran in that order, just before the expiration date was set again, and are turned into methods that do nothing; WAMessage
// isViewOnceOpened and isViewOnceExpired are getters that are made to answer 0. Which of them the chat bubble really uses, and
// whether WhatsApp has already deleted the media, has not been seen on a device.
// always() works on every thread and costs nothing.

const text = key => String(pref(key) || "").trim();
const enabled = key => !!pref(key);
const said = new Set();
function once(line) { if (!said.has(line)) { said.add(line); log(line); } }

// ---------------- reading the description of a class ----------------
// The description of a big class is longer than a script can take over as text (it stays a reference in the app), so it is
// searched there with plain string searches.
const WORD_LIST = ["revok", "delet", "recall", "remov", "edit", "viewonce", "opened"];
const PER_WORD = 40;
const extraWords = () => text("extraWords").split(",").map(s => s.trim().toLowerCase()).filter(s => s);
const sizeOf = description => typeof description === "string" ? description.length : Number(description.length());
function linesContaining(description, size, word, limit, cap) {      // up to `limit` lines (cut at `cap` characters) that contain the word, case blind
  const lines = [], low = word.toLowerCase();
  if (typeof description === "string") {
    for (const l of description.split("\n")) if (l.toLowerCase().includes(low)) { lines.push(l.slice(0, cap)); if (lines.length >= limit) break; }
    return lines;
  }
  for (let from = 0; from < size && lines.length < limit; ) {
    const hit = description.rangeOfString_options_range_(low, 1, [from, size - from]);                // 1: ignore case
    if (!hit || hit[0] >= size) break;                                                                  // not found: NSNotFound is far above any length
    const before = description.rangeOfString_options_range_("\n", 4, [0, hit[0]]);                      // 4: backwards
    const start = before[0] >= size ? 0 : before[0] + 1;
    const after = description.rangeOfString_options_range_("\n", 0, [hit[0], size - hit[0]]);
    const end = after[0] >= size ? size : after[0];
    lines.push(String(description.substringWithRange_([start, Math.max(1, Math.min(end - start, cap))])));
    from = Math.max(end + 1, hit[0] + 1);
  }
  return lines;
}
// "- (void) name:(id)arg1 other:(BOOL)arg2; (0x10312ccf0)" -> { kind: "-", ret: "void", selector: "name:other:" }; a property gives null
function parseMethod(line) {
  const m = line.trim().replace(/\s*\(0x[0-9a-f]+\)\s*$/, "").replace(/;\s*$/, "").match(/^([-+])\s*\(([^)]*)\)\s*(.*)$/);
  if (!m) return null;
  const selector = m[3].replace(/\(([^()]|\([^()]*\))*\)\s*arg\d+/g, "").replace(/\s+/g, "");
  return /^[A-Za-z_]\w*(:\w*)*$/.test(selector) ? { kind: m[1], ret: m[2].trim(), selector } : null;
}
const compact = line => {
  const m = parseMethod(line);
  return m ? m.kind + " (" + m.ret + ") " + m.selector : line.trim().replace(/\s+/g, " ").replace(/\s*\(@(synthesize|dynamic)[^)]*\)\s*$/, "").slice(0, 160);
};
const split = spec => spec.startsWith("+") ? { meta: true, name: spec.slice(1) } : { meta: false, name: spec.replace(/^-/, "") };

// The full selector for what was typed: the settings take the whole selector or only its first words ("internalRevokeMessages:"),
// and the class's own description says how the rest goes.
function resolveSelector(spec, given) {
  const { meta, name } = split(spec), c = cls(name);
  if (!c) return { selector: given, options: [], note: "the app has no class " + name };
  const description = c._shortMethodDescription(), size = sizeOf(description), options = [];
  for (const line of linesContaining(description, size, given.split(":")[0], 30, 1500)) {
    const m = parseMethod(line);
    if (m && m.kind === (meta ? "+" : "-") && m.selector.startsWith(given) && !options.includes(m.selector)) options.push(m.selector);
  }
  return { selector: options.includes(given) ? given : options[0] || given, options };
}

// ---------------- the two methods that are turned off ----------------
const PARTS = [["keepdeleted", "revoke", "deleted messages"], ["keepedited", "edit", "edited messages"],
  ["viewagain", "viewonce", "view-once photos and videos (the methods that mark them opened)"],
  ["viewagain", "viewonceSeen", "view-once photos and videos (the answers \"opened\" and \"expired\", always 0)"]];
const current = {};                              // part -> { at: "Class selector", selector, turn }
function apply() {
  for (const [switchKey, part, what] of PARTS) {
    const spec = text(part + "Class"), given = text(part + "Selector"), at = spec + " " + given;
    const want = enabled(switchKey) && !!spec && !!given;
    const have = current[part];
    if (have && have.at !== at) { have.turn(false); delete current[part]; }         // another method was chosen: the old one is given back
    if (current[part]) current[part].turn(want);
    else if (want) {
      const turns = [], chosen = [];
      for (const one of given.split(",").map(x => x.trim()).filter(x => x)) {
        let found = { selector: one, options: [] };
        try { found = resolveSelector(spec, one); } catch (e) { once("keeping " + what + ": the selector could not be completed (" + e + "), " + one + " is used as typed"); }
        if (found.note) once("keeping " + what + ": " + found.note);
        if (found.options.length > 1) once("keeping " + what + ": " + one + " matches " + found.options.length + " methods, the first is used: " + found.options.join(" | "));
        const turn = always(spec, found.selector, 0);      // "+Class" for a class method; a method that does not exist is reported by always()
        turns.push(typeof turn === "function" ? turn : () => {});
        chosen.push(found.selector);
        log("keeping " + what + ": " + (spec.startsWith("+") ? "+" : "-") + "[" + split(spec).name + " " + found.selector + "] does nothing now");
      }
      current[part] = { at, selectors: chosen, turn: on => turns.forEach(t => t(on)) };
    } else if (enabled(switchKey)) once("keeping " + what + ": not set yet - fill in " + part + "Class and " + part + "Selector in the settings");
  }
}

// ---------------- finding them ----------------
// For each class named in the settings: how its description begins and, for each word, the lines that contain it (methods by
// selector only). Every step writes a line, so that silence in the log means the script is not running at all.
const probeNames = () => text("probes").split(",").map(s => s.trim()).filter(s => s);
function discover() {
  if (!enabled("discover")) return log("find the methods: off (turn it on in the settings)");
  const names = probeNames(), words = WORD_LIST.concat(extraWords());
  if (!names.length) return log("find the methods: on, but \"Classes to look at\" is empty");
  log("find the methods: looking at " + names.length + " classes: " + names.join(", ") + "; words: " + words.join(", "));
  for (const name of names) {
    let c = null;
    try { c = cls(name); } catch (e) { c = null; }
    if (!c) { log("find the methods: the app has no class " + name); continue; }
    try {
      const started = Date.now(), description = c._shortMethodDescription(), size = sizeOf(description);
      const head = typeof description === "string" ? description.slice(0, 200) : String(description.substringWithRange_([0, Math.min(200, size)]));
      log("find the methods: " + name + ": description of " + size + " characters, it begins: " + head.replace(/\s+/g, " "));
      for (const word of words) {
        const lines = linesContaining(description, size, word, PER_WORD, 1500).map(compact);
        log("find the methods: " + name + ": \"" + word + "\" " + (lines.length ? "in " + lines.length + (lines.length >= PER_WORD ? "+" : "") + " lines - " + lines.join(" | ") : "not found"));
      }
      log("find the methods: " + name + ": " + (Date.now() - started) + " ms");
    } catch (e) { log("find the methods: " + name + ": " + e); }
  }
  log("find the methods: done");
}

// ---------------- watching which methods run ----------------
// Hooks, that only pass the call on, for the methods of the probed classes whose names mention revoking or editing (and the
// extra words): the handlers and their setters, not the getters (names that begin with is, has, can, should, current ...).
// Each of them writes "call N: -[Class selector]" for its first three calls, N counting over all of them, so that the order
// in which an edit or a delete goes through WhatsApp can be read from the Log tab; the engine also writes "first call of ..."
// (main thread) or "is also called on other threads". Only calls on the app's main thread reach the script. A method with
// more than six arguments cannot be hooked; the engine says so. Keep jinsb open on the screen while you try it: when jinsb
// stops answering for a while, the app opens the gate (a "[HOOK] the app had opened the gate" line) and nothing is seen.
const watched = new Set(), MAX_WATCHED = 100, hits = {};
let sequence = 0;
const GETTER_LIKE = /^(is|has|can|should|current|contains|logging|resolved|was|will)[A-Z]/;
function watch() {
  if (!enabled("trace")) return;
  const words = ["revok", "edit", "viewonce"].concat(extraWords()), taken = new Set(Object.values(current).flatMap(x => x.selectors)), added = [];
  for (const name of probeNames()) {
    const c = cls(name);
    if (!c) { once("log the calls: the app has no class " + name); continue; }
    const description = c._shortMethodDescription(), size = sizeOf(description);
    for (const word of words) for (const line of linesContaining(description, size, word, 120, 1500)) {
      const m = parseMethod(line);
      if (!m || !(m.ret === "void" || m.selector.includes(":")) || GETTER_LIKE.test(m.selector) || taken.has(m.selector)) continue;
      if (/^rl_orig_/.test(m.selector) || (editHooks && name === "WAMessage" && m.kind === "-" && (m.selector === "setEditStanzaID:withTimestamp:" || m.selector === "removePendingEdit"))) continue;
      const key = m.kind + name + " " + m.selector;
      if (watched.has(key)) continue;
      if (watched.size >= MAX_WATCHED) { once("log the calls: the limit of " + MAX_WATCHED + " methods is reached"); return; }
      if (/inContext:/.test(m.selector)) continue; // called on Core Data threads: hooking them ended the app in a test
      const label = m.kind + "[" + name + " " + m.selector + "]";
      watched.add(key); added.push(label); hits[key] = 0;
      hook((m.kind === "+" ? "+" : "") + name, m.selector, (self, orig) => {
        if (hits[key] < 3) { hits[key]++; log("call " + (++sequence) + ": " + label); }
        return orig();
      });
    }
  }
  if (added.length) log("log the calls: " + added.length + " methods now pass their calls through the script: " + added.join(" | "));
}


// ---------------- 1.17: which message the view-once answers belong to ----------------
// Hooks that only pass the call on, for the answers of WAMessage that could make the bubble say "opened". 1.16 compared each
// answer with the last one of ANY message, so the lines flipped between messages and said nothing about one message. Now every
// line names the message (the last 8 characters of its stanzaID, read the way the edit code reads it) and is written the first
// time that message gives that answer and whenever its answer changes: "vo: <seconds> <message> isViewOnceOpened false -> true".
// isViewOnce and isMessageViewOnce are counted only (they are called thousands of times). Only main-thread calls are seen.
// Lines stop after 150. Untested on a device.
const VO_KEYED = ["isViewOnceOpened", "isViewOnceExpired", "isPastViewOnceWindow", "canOpenViewOnceMessages", "shouldExpireViewOnceContent", "viewOnceCount"];
const VO_COUNTED = ["isViewOnce", "isMessageViewOnce"];
function watchViewOnce() {
  if (!enabled("trace")) return;
  const taken = new Set(Object.values(current).flatMap(x => x.selectors)), started = Date.now(), per = new Map(), counts = {}; let lines = 0;
  const say = text => { if (lines < 150) { lines++; log("vo: " + ((Date.now() - started) / 1000).toFixed(1) + "s " + text); } };
  const short = self => { const k = keyOf(self); return k ? k.slice(-8) : "?"; };
  for (const sel of VO_KEYED) {
    if (taken.has(sel)) { log("vo: " + sel + " is patched, not traced"); continue; }
    try {
      hook("WAMessage", sel, (self, orig) => {
        const r = orig();
        try {
          const v = r === null || r === undefined ? "nil" : String(r), id = short(self), pk = id + " " + sel, old = per.get(pk);
          if (old === undefined) { if (per.size < 3000) { per.set(pk, v); say(id + " " + sel + " " + v + " (first)"); } }
          else if (old !== v) { per.set(pk, v); say(id + " " + sel + " " + old + " -> " + v); }
        } catch (e) { /* tracing is best effort */ }
        return r;
      });
    } catch (e) { log("vo: cannot trace " + sel + ": " + e); }
  }
  for (const sel of VO_COUNTED) {
    if (taken.has(sel)) continue;
    try { hook("WAMessage", sel, (self, orig) => { counts[sel] = (counts[sel] || 0) + 1; return orig(); }); } catch (e) { log("vo: cannot count " + sel + ": " + e); }
  }
  log("vo: tracing per message " + VO_KEYED.filter(s => !taken.has(s)).join(", "));
}

// ---------------- keeping the text of an edited message ----------------
// Observed on iOS 27.0.1 in the log of an edit from another phone, on the message that is edited, in this order:
//   setEditStanzaID:withTimestamp: -> setLatestEditServerDeliveryDate: -> setLatestEditStoreTimestampMicroseconds: ->
//   setHasPendingEdit: -> setTextContainsURLs: (the new text is in place) -> removePendingEdit -> setHasPendingEdit:
// Device tests (1.7 to 1.10): the new text is already in the message when setEditStanzaID: runs, and -[WAMessage setText:] does not
// exist (the text is a Core Data property; the edit is applied on a Core Data thread and merged in, so no setter runs on the main
// thread). So the text of each message is remembered the first time it is seen (when a message loads or arrives), and at the start
// of an edit that remembered text is the OLD one; when the edit is finished (removePendingEdit) it is put back after the new one.
// Untested on a device.
const EDIT_NOTE = "\n\n\u270E before the edit: ";
let pendingEdit = null, editHooks = false, editLogged = 0, readError = "";
const textOf = (message, key) => { try { const v = message.valueForKey_(key || "text"); return v === null || v === undefined ? "" : String(v); } catch (e) { readError = String(e); return null; } };
const PROBE_KEYS = ["text", "textForSearchIndex", "a2uiFallbackTextForTextMessage", "richResponseContentText", "messageInfo", "revokedModel"];
function probeText(message) {
  const out = [];
  for (const k of PROBE_KEYS) { const v = textOf(message, k); out.push(k + "=" + (v === null ? "n/a" : v.length + "c#" + v.length * 31 % 9973 + (v.length ? "/" + v.charCodeAt(0) + "," + v.charCodeAt(v.length - 1) : ""))); }
  try { const c = message.textForCopying_(false); out.push("copy=" + (c === null || c === undefined ? "null" : String(c).length + "c")); } catch (e) { out.push("copy=err"); }
  return out.join(" ");
}
let keyName = null, seenLogged = 0;
const seen = new Map(), SEEN_MAX = 2000;
const keyOf = message => {
  for (const n of keyName ? [keyName] : ["stanzaID", "objectID"]) {
    try { const v = message.valueForKey_(n); if (v !== null && v !== undefined) { const t = String(v); if (t && t.length < 400) { if (!keyName) log("keep edited text: messages are told apart by " + n); keyName = n; return n + ":" + t; } } } catch (e) { /* try the next key */ }
  }
  return null;
};
function remember(message) {
  if (!enabled("editkeep")) return;
  try {
    const k = keyOf(message); if (!k || seen.has(k)) return;
    const t = textOf(message); if (!t || t.length > 4000 || t.indexOf(EDIT_NOTE) >= 0) return;
    if (seen.size >= SEEN_MAX) seen.delete(seen.keys().next().value);
    seen.set(k, t);
    if (seenLogged < 3) { seenLogged++; log("keep edited text: remembering message texts (" + seen.size + " so far)"); }
  } catch (e) { /* remembering is best effort */ }
}
const describe = s => s === null ? "not readable (" + readError + ")" : s.length + " chars";
function keepEditedText() {
  if (editHooks || !enabled("editkeep")) return;
  const one = (selector, fn) => { try { return !!hook("WAMessage", selector, fn); } catch (e) { log("keep edited text: " + selector + ": " + e); return false; } };
  const a = one("setEditStanzaID:withTimestamp:", (self, orig) => {
    if (enabled("editkeep")) {
      let before = textOf(self); const search = textOf(self, "textForSearchIndex");
      const key = keyOf(self), old = key ? seen.get(key) : undefined, now = before;
      if (old && now !== null && old !== now) before = old;
      pendingEdit = before === null ? null : { message: self, key, before, search: search, talk: editLogged < 6, looks: 0 };
      if (editLogged < 6) log("keep edited text: an edit starts, text " + describe(now) + ", search text " + describe(search) + ", remembered text " + (old === undefined ? "none (" + seen.size + " remembered, key " + keyName + ")" : old.length + " chars, " + (old === now ? "same as now" : "DIFFERENT from now")));
    }
    return orig();
  });
  // Where the new text shows up is not known: the first device test showed "text" unchanged when the edit finished.
  // So the message is kept and looked at again on later calls (the edit indicator refreshing, the flag going back).
  let late = null;
  const keep = (self, edit, after, why) => {
    if (!edit.message.isEqual_(self) || after === null || !edit.before || after === edit.before || after.indexOf(EDIT_NOTE) >= 0) return false;
    self.setValue_forKey_(after + EDIT_NOTE + edit.before, "text");
    if (edit.key) seen.set(edit.key, after);
    log("keep edited text: " + why + ": the old text was added under the new one");
    return true;
  };
  const look = (self, name) => {
    const edit = late; if (!edit || !enabled("editkeep")) return;
    try {
      if (!edit.message.isEqual_(self)) return;
      const after = textOf(self), search = textOf(self, "textForSearchIndex");
      if (edit.looks++ < 8) log("keep edited text: " + name + ", text " + describe(after) + (after === edit.before ? " same" : " CHANGED") + ", search text " + describe(search) + (search === edit.search ? " same" : " CHANGED"));
      if (keep(self, edit, after, name)) late = null;
      else if (edit.looks > 8) late = null;
    } catch (e) { once("keep edited text: " + e); }
  };
  const b = one("removePendingEdit", (self, orig) => {
    const result = orig();
    const edit = pendingEdit; pendingEdit = null;
    if (!edit || !enabled("editkeep")) return result;
    try {
      const after = textOf(self), search = textOf(self, "textForSearchIndex");
      if (edit.talk) { editLogged++; log("keep edited text: the edit is in, same message " + edit.message.isEqual_(self) + ", text " + describe(after) + (after !== null ? (after === edit.before ? ", NOT changed" : ", changed") : "") + ", search text " + describe(search) + (search === edit.search ? ", NOT changed" : ", changed") + " | probe " + probeText(self)); }
      if (!keep(self, edit, after, "at the end of the edit")) { edit.looks = 0; late = edit; }
    } catch (e) { once("keep edited text: " + e); }
    return result;
  });
  // The text of each message is remembered when it loads or arrives (first sight only, so an edit cannot overwrite it).
  one("setTextContainsURLs:", (self, orig) => { remember(self); return orig(); });
  one("setShouldShowEditedIndicatorTransient:", (self, orig) => { remember(self); const r = orig(); look(self, "indicator refreshed"); return r; });
  one("setHasPendingEdit:", (self, orig) => { const r = orig(); look(self, "flag set"); return r; });
  editHooks = a && b;
  log("keep edited text: " + (editHooks ? "watching -[WAMessage setEditStanzaID:withTimestamp:] and -[WAMessage removePendingEdit]" : "could not be set up, see above"));
}

function run() {
  apply();
  keepEditedText();
  discover();
  try { watch(); } catch (e) { log("log the calls: " + e); }
  try { watchViewOnce(); } catch (e) { log("vo: " + e); }
}
log("status: deleted messages " + (enabled("keepdeleted") ? (text("revokeClass") && text("revokeSelector") ? "on, " + text("revokeClass") + " " + text("revokeSelector") : "on, method not set") : "off") +
  "; edited messages " + (enabled("keepedited") ? (text("editClass") && text("editSelector") ? "on, " + text("editClass") + " " + text("editSelector") : "on, method not set") : "off") +
  "; view once again " + (enabled("viewagain") ? (text("viewonceClass") && text("viewonceSelector") ? "on, " + text("viewonceClass") + " " + text("viewonceSelector") + (text("viewonceSeenClass") && text("viewonceSeenSelector") ? " + " + text("viewonceSeenClass") + " " + text("viewonceSeenSelector") : "") : "on, method not set") : "off"));
run();
onPrefs(run);
onSwitch(state => { for (const [switchKey, part] of PARTS) if (current[part]) current[part].turn(state && enabled(switchKey)); });
log("WhatsApp Keep on iOS " + device.system + " ready");
