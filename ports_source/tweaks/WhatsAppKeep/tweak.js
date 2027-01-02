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
// Lists, for each class named in the settings, the lines of its description that mention deleting, revoking, recalling,
// removing or editing. The description of a big class is longer than a script can take over as text (it arrives as a
// reference, and turning that into a script string ended in "Maximum call stack size exceeded" in the first version), so
// such a description is searched inside the app and only the matching lines come back.
const WORDS = "revok|delet|recall|remov|edit";
function matching(description, limit) {
  if (typeof description === "string") return description.split("\n").filter(l => new RegExp(WORDS, "i").test(l)).slice(0, limit);
  const rx = cls("NSRegularExpression").regularExpressionWithPattern_options_error_("^.*(" + WORDS + ").*$", 1 | 16, null);    // case blind, ^ and $ per line
  const found = rx.matchesInString_options_range_(description, 0, [0, description.length()]);
  return Array.from({ length: Math.min(limit, found.length) }, (_, i) => String(description.substringWithRange_(found[i].range())));
}
function discover() {
  if (!enabled("discover")) return;
  const names = text("probes").split(",").map(s => s.trim()).filter(s => s);
  if (!names.length) return once("find the methods: name some classes in the settings (\"Classes to look at\")");
  for (const name of names) {
    let c = null;
    try { c = cls(name); } catch (e) { c = null; }
    if (!c) { once("find the methods: the app has no class " + name); continue; }
    try {
      const lines = matching(c._shortMethodDescription(), 40).map(l => l.trim().slice(0, 200));
      log("find the methods: " + name + " (" + lines.length + (lines.length === 40 ? "+" : "") + ") - " + (lines.length ? lines.join(" | ") : "nothing about deleting or editing"));
    } catch (e) { once("find the methods: " + name + ": " + e); }
  }
}

apply();
discover();
onPrefs(() => { apply(); discover(); });
onSwitch(state => { for (const part in current) current[part].turn(state && enabled(part === "revoke" ? "keepdeleted" : "keepedited")); });
log("WhatsApp Keep on iOS " + device.system + " ready");
