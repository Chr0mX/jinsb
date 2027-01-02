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
// Lists, for each class named in the settings, the methods that mention deleting, revoking, recalling or editing.
const PATTERN = /revok|delet|recall|remov|edit/i;
function discover() {
  if (!enabled("discover")) return;
  const names = text("probes").split(",").map(s => s.trim()).filter(s => s);
  if (!names.length) return once("find the methods: name some classes in the settings (\"Classes to look at\")");
  for (const name of names) {
    let c = null;
    try { c = cls(name); } catch (e) { c = null; }
    if (!c) { once("find the methods: the app has no class " + name); continue; }
    try {
      const lines = String(c._shortMethodDescription()).split("\n").filter(l => PATTERN.test(l));
      log("find the methods: " + name + " - " + (lines.length ? lines.slice(0, 40).join(" | ") : "no method about deleting or editing"));
    } catch (e) { once("find the methods: " + name + ": " + e); }
  }
}

apply();
discover();
onPrefs(() => { apply(); discover(); });
onSwitch(state => { for (const part in current) current[part].turn(state && enabled(part === "revoke" ? "keepdeleted" : "keepedited")); });
log("WhatsApp Keep on iOS " + device.system + " ready");
