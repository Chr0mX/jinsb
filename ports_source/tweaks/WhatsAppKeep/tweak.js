// WhatsApp Keep for jinsb - runs in the WhatsApp app ("app" in package.json).
// Keeps what the sender deleted or edited: the method that applies a "delete for everyone" and the one that applies an edit
// are turned into methods that do nothing, so the message, its text and its photos and videos stay as they were.
//
// The class and selector of those two methods are NOT known to this script: WhatsApp's own names change with its versions and
// none came with the request. They are set in the tweak's settings (no rebuild needed). Until a pair is set, that part does
// nothing and the log says so. "Find the methods" writes the candidates to the log; the recipe is in ports_source/README.md.
// always() works on every thread and costs nothing.

const text = key => String(pref(key) || "").trim();
const enabled = key => !!pref(key);
const said = new Set();
function once(line) { if (!said.has(line)) { said.add(line); log(line); } }

// ---------------- the two methods that are turned off ----------------
const PARTS = [["keepdeleted", "revoke", "deleted messages"], ["keepedited", "edit", "edited messages"]];
const current = {};                              // part -> { at: "Class selector", turn }
function apply() {
  for (const [switchKey, part, what] of PARTS) {
    const cls_ = text(part + "Class"), sel = text(part + "Selector"), at = cls_ + " " + sel;
    const want = enabled(switchKey) && !!cls_ && !!sel;
    const have = current[part];
    if (have && have.at !== at) { have.turn(false); delete current[part]; }         // another method was chosen: the old one is given back
    if (current[part]) current[part].turn(want);
    else if (want) {
      current[part] = { at, turn: always(cls_, sel, 0) };                              // "+Class" for a class method; a method that does not exist is reported by always()
      log("keeping " + what + ": " + (cls_.startsWith("+") ? "+" : "-") + "[" + cls_.replace(/^[+-]/, "") + " " + sel + "] does nothing now");
    } else if (enabled(switchKey)) once("keeping " + what + ": not set yet - fill in " + part + "Class and " + part + "Selector in the settings");
  }
}

// ---------------- finding them ----------------
// For each class named in the settings: the lines of its description that mention deleting, revoking, recalling, removing
// or editing. The description of a big class is longer than a script can take over as text (it stays a reference in the app),
// so it is searched inside the app: one regular expression takes out every other line, and only what is left comes back.
// Every step writes a line, so that silence in the log means the script is not running at all.
const WORDS = "revok|delet|recall|remov|edit";
function matchingLines(description) {
  if (typeof description === "string") return { size: description.length, lines: description.split("\n").filter(l => new RegExp(WORDS, "i").test(l)) };
  const size = Number(description.length());
  const rx = cls("NSRegularExpression").regularExpressionWithPattern_options_error_("^(?!.*(?:" + WORDS + ")).*(?:\\n|$)", 1 | 16, null);   // case blind, ^ and $ per line
  let kept = rx.stringByReplacingMatchesInString_options_range_withTemplate_(description, 0, [0, size], "");
  if (typeof kept !== "string") kept = kept.substringToIndex_(Math.min(Number(kept.length()), 8000));            // still too big to copy: only the start
  return { size, lines: kept.split("\n") };
}
function discover() {
  if (!enabled("discover")) return log("find the methods: off (turn it on in the settings)");
  const names = text("probes").split(",").map(s => s.trim()).filter(s => s);
  if (!names.length) return log("find the methods: on, but \"Classes to look at\" is empty");
  log("find the methods: looking at " + names.length + " classes: " + names.join(", "));
  for (const name of names) {
    let c = null;
    try { c = cls(name); } catch (e) { c = null; }
    if (!c) { log("find the methods: the app has no class " + name); continue; }
    try {
      const started = Date.now(), found = matchingLines(c._shortMethodDescription());
      const lines = found.lines.map(l => l.trim()).filter(l => l).slice(0, 40).map(l => l.slice(0, 200));
      log("find the methods: " + name + " (description of " + found.size + " characters, " + lines.length + (lines.length === 40 ? "+" : "") + " lines, " +
        (Date.now() - started) + " ms) - " + (lines.length ? lines.join(" | ") : "nothing about deleting or editing"));
    } catch (e) { log("find the methods: " + name + ": " + e); }
  }
  log("find the methods: done");
}

log("status: deleted messages " + (enabled("keepdeleted") ? (text("revokeClass") && text("revokeSelector") ? "handler set" : "handler not set") : "off") +
  ", edited messages " + (enabled("keepedited") ? (text("editClass") && text("editSelector") ? "handler set" : "handler not set") : "off"));
apply();
discover();
onPrefs(() => { apply(); discover(); });
onSwitch(state => { for (const part in current) current[part].turn(state && enabled(part === "revoke" ? "keepdeleted" : "keepedited")); });
log("WhatsApp Keep on iOS " + device.system + " ready");
