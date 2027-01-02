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
// For each class named in the settings: what its description looks like (its first characters) and, for each of the words
// revoke, delete, recall, remove and edit, the lines that contain it. The description of a big class is longer than a script
// can take over as text (it stays a reference in the app), so it is searched there with plain string searches, one word after
// the other. Every step writes a line, so that silence in the log means the script is not running at all.
const WORD_LIST = ["revok", "delet", "recall", "remov", "edit"];
const PER_WORD = 12;
function linesAround(description, size, word) {            // up to PER_WORD lines that contain the word (case blind)
  const lines = [];
  if (typeof description === "string") {
    for (const l of description.split("\n")) if (l.toLowerCase().includes(word)) { lines.push(l); if (lines.length >= PER_WORD) break; }
    return lines;
  }
  for (let from = 0; from < size && lines.length < PER_WORD; ) {
    const hit = description.rangeOfString_options_range_(word, 1, [from, size - from]);              // 1: ignore case
    if (!hit || hit[0] >= size) break;                      // not found: NSNotFound is far above any length
    const before = description.rangeOfString_options_range_("\n", 4, [0, hit[0]]);                  // 4: backwards
    const start = before[0] >= size ? 0 : before[0] + 1;
    const after = description.rangeOfString_options_range_("\n", 0, [hit[0], size - hit[0]]);
    const end = after[0] >= size ? size : after[0];
    lines.push(String(description.substringWithRange_([start, Math.max(1, Math.min(end - start, 300))])));
    from = Math.max(end + 1, hit[0] + 1);
  }
  return lines;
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
      const started = Date.now(), description = c._shortMethodDescription();
      const size = typeof description === "string" ? description.length : Number(description.length());
      const head = typeof description === "string" ? description.slice(0, 300) : String(description.substringWithRange_([0, Math.min(300, size)]));
      log("find the methods: " + name + ": description of " + size + " characters, it begins: " + head.replace(/\s+/g, " "));
      for (const word of WORD_LIST) {
        const lines = linesAround(description, size, word).map(l => l.trim().replace(/\s+/g, " ").slice(0, 200));
        log("find the methods: " + name + ": \"" + word + "\" " + (lines.length ? "in " + lines.length + (lines.length >= PER_WORD ? "+" : "") + " lines - " + lines.join(" | ") : "not found"));
      }
      log("find the methods: " + name + ": " + (Date.now() - started) + " ms");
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
