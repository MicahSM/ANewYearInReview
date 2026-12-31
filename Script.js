/* ============================================================================
   APPLICATION JAVASCRIPT
   ---------------------------------------------------------------------------
   Handles application state, spreadsheet loading, rendering, user interaction,
   the sheet-ID settings modal, and initial application startup.

   Keep the element IDs and class names in sync with index.html and styles.css.
   ============================================================================ */

/*
 * APPLICATION SCRIPT
 * This external file contains the application logic. Sections below cover
 * sheet loading, parsing, visual effects, reveal behavior, and UI event wiring.
 */
/* =====================================================================
   GOOGLE SHEETS BACKEND
   ---------------------------------------------------------------------
   The spreadsheet ID can be set three ways, in this order of priority:
     1. URL parameter:  yourpage.html?sheet=YOUR_SPREADSHEET_ID
     2. Saved in the browser (footer ⚙ Sheet ID… button)
     3. Hardcoded below (nice to pre-fill for a hosted copy)
   The roster comes from the sheet's "Config" tab: column A = player
   name, column B = that player's tab name. One row per player.
   Duplicate rows are ignored (first entry wins) and duplicates are
   logged to the console.
   Each player tab: A = Number/label, B = Game Title, C = Trailer link,
   D = Game Box Art (image or video URL — .webm/.mp4 become a looping
   animated box art — as plain text).

   LABEL FORMATS RECOGNIZED in column A:
     • Ranks: "1"..."10" or ordinals "1st" "2nd" "3rd" "4th"... "10th"
     • Mentions: "Honorable Mention", "Dishonorable Mention",
       "Bonus Link" — full words, British spellings, or short forms
       (HM, H1, DIS, DM, B1, Bonus 1...) — typos survive too, since
       only the first letters matter
   IMPORTANT: keep column A as TEXT in the sheet (Format → Number →
   Plain text). If a column mixes numbers with labels like
   "Honorable Mention", Google's CSV export types the column as
   numeric and BLANKS the text labels — that loses rows. Ordinals
   ("1st") instead of bare numbers ("1") avoid this automatically.

   Rows with no label fall back to template position (first ten data
   rows = the Top 10 in sheet order); unlabeled rows after a labeled
   mentions/bonus row continue that section. Fully empty rows are
   skipped. Check the browser console (F12) for a per-tab report.
   ===================================================================== */
const DEFAULT_SHEET_ID = "";           // optional: pre-fill for your own hosted copy
const CONFIG_TAB = "Config";

/* Optional: put a sound file (e.g. "chest.mp3") in the same folder /
   repo as this page and set REVEAL_SOUND_URL = "chest.mp3" to use it
   for reveals. Leave empty to use the built-in synthesized
   chest-opening chime (no copyright concerns). */
const REVEAL_SOUND_URL = "";

/* Optional: timezones for the New Year countdown, ordered east to west. */
const TIMEZONES = [
  { label: "Auckland",    tz: "Pacific/Auckland" },
  { label: "Sydney",      tz: "Australia/Sydney" },
  { label: "Tokyo",       tz: "Asia/Tokyo" },
  { label: "Dubai",       tz: "Asia/Dubai" },
  { label: "Berlin",      tz: "Europe/Berlin" },
  { label: "London",      tz: "Europe/London" },
  { label: "Lisbon",      tz: "Europe/Lisbon" },
  { label: "New York",    tz: "America/New_York" },
  { label: "Chicago",     tz: "America/Chicago" },
  { label: "Denver",      tz: "America/Denver" },
  { label: "Los Angeles", tz: "America/Los_Angeles" },
  { label: "Seattle",     tz: "America/Los_Angeles" },
];

/* =====================================================================
   FALLBACK SAMPLE DATA — used only if the sheet can't be reached.
   ===================================================================== */
const V1 = "https://www.youtube.com/watch?v=2XRWCx-Ww0A";
const V2 = "https://www.youtube.com/watch?v=Dbgdi7BzMR0";
const V3 = "https://www.youtube.com/watch?v=AXdKQeG08lw";
const g = (title, youtube, img, revealText) => ({
  title,
  youtube,
  img: img || "",
  revealText: revealText || ""
});

const SAMPLE_PLAYERS = [
  {
    name: "Jovine",
    top10: [
      g("???", V1), g("???", V2), g("???", V3), g("???", V1), g("???", V2),
      g("???", V3), g("???", V1), g("???", V2), g("???", V3), g("???", V1),
    ],
    honorable:   [ g("???", V2), g("???", V3), g("???", "") ],
    dishonorable:[ g("???", V3), g("???", "") ],
    bonus:       [ g("Sample bonus link", V1) ],
  },
  {
    name: "Cyclone",
    top10: [
      g("???", V3), g("???", V1), g("???", V2), g("???", V3), g("???", V1),
      g("???", V2), g("???", V3), g("???", V1), g("???", V2), g("???", V3),
    ],
    honorable:   [ g("???", V1), g("???", ""), g("???", "") ],
    dishonorable:[ g("???", V2), g("???", "") ],
    bonus:       [ g("???", V2) ],
  },
  {
    name: "The Magical Wizard",
    top10: [
      g("???", V2), g("???", V3), g("???", V1), g("???", V2), g("???", V3),
      g("???", V1), g("???", V2), g("???", V3), g("???", V1), g("???", V2),
    ],
    honorable:   [ g("???", V3), g("???", V1), g("???", "") ],
    dishonorable:[ g("???", V1), g("???", "") ],
    bonus:       [],
  },
  {
    name: "Seskomoe",
    top10: [
      g("???", V1), g("???", V2), g("???", V3), g("???", V1), g("???", V2),
      g("???", V3), g("???", V1), g("???", V2), g("???", V3), g("???", V1),
    ],
    honorable:   [ g("???", V2), g("???", V3), g("???", V1) ],
    dishonorable:[ g("???", V2), g("???", V3) ],
    bonus:       [ g("???", V3), g("???", V1) ],
  },
];

/* =====================================================================
   Everything below normally stays untouched.
   ===================================================================== */

const fx          = document.getElementById("fx");
const fctx        = fx.getContext("2d");
const bgCanvas    = document.getElementById("bgLights");
const bctx        = bgCanvas.getContext("2d");
const roundNav    = document.getElementById("roundNav");
const overallProg = document.getElementById("overallProg");
const roundHead   = document.getElementById("roundHead");
const cards       = document.getElementById("cards");
const mentionCols = document.getElementById("mentionCols");
const noticeBar   = document.getElementById("noticeBar");
const stage       = document.getElementById("stage");
const stageTitle  = document.getElementById("stageTitle");
const stageFrame  = document.getElementById("stageFrame");
const closeBtn    = document.getElementById("closeBtn");
const resetBtn    = document.getElementById("resetBtn");
const reloadBtn   = document.getElementById("reloadBtn");
const celebrateBtn= document.getElementById("celebrateBtn");
const fxToggle    = document.getElementById("fxToggle");
const lightsToggle= document.getElementById("lightsToggle");
const testHnyBtn  = document.getElementById("testHnyBtn");
const finaleBanner= document.getElementById("finaleBanner");
const countdownEl = document.getElementById("countdown");
const sheetCfgBtn = document.getElementById("sheetCfgBtn");
const sheetModal  = document.getElementById("sheetModal");
const sheetIdInput= document.getElementById("sheetIdInput");
const modalSave   = document.getElementById("modalSave");
const modalClear  = document.getElementById("modalClear");
const modalCancel = document.getElementById("modalCancel");

let PLAYERS = [];
let currentRound = 0;
let played = [];

/* ---------- Sheet ID resolution ---------- */
const LS_KEY = "gn_sheet_id";
function sheetIdFromUrl() {
  return new URLSearchParams(location.search).get("sheet") || "";
}
function sheetIdFromStorage() {
  try { return localStorage.getItem(LS_KEY) || ""; } catch (e) { return ""; }
}
function getSheetId() {
  return sheetIdFromUrl() || sheetIdFromStorage() || DEFAULT_SHEET_ID;
}

/* ---------- Rounds: 0-9 = rank #10..#1, 10 = honorable, 11 = dishonorable, 12 = bonus ---------- */
const RANK_COUNT = 10;
function roundRank(r) { return RANK_COUNT - r; }
function roundKind(r) {
  if (r < RANK_COUNT) return "rank";
  return ["honorable", "dishonorable", "bonus"][r - RANK_COUNT];
}
/* Podium: rank 3 = bronze, 2 = silver, 1 = gold. Returns "" for others. */
function podiumClass(rank) {
  if (rank === 1) return "podium1";
  if (rank === 2) return "podium2";
  if (rank === 3) return "podium3";
  return "";
}
function podiumMedal(rank) {
  if (rank === 1) return "🥇";
  if (rank === 2) return "🥈";
  if (rank === 3) return "🥉";
  return "";
}
function roundTotal(r) {
  if (r < RANK_COUNT) return PLAYERS.length;
  const kind = roundKind(r);
  return PLAYERS.reduce((n, p) => n + (p[kind] ? p[kind].length : 0), 0);
}
function roundDone(r) {
  if (r < RANK_COUNT) {
    const rank = roundRank(r);
    return PLAYERS.reduce((n, _, pi) => n + ((played[pi] && played[pi].top10[rank]) ? 1 : 0), 0);
  }
  const kind = roundKind(r);
  return PLAYERS.reduce((n, _, pi) => n + ((played[pi] && played[pi][kind]) ? Object.keys(played[pi][kind]).length : 0), 0);
}
function allTimeTotal() {
  return PLAYERS.reduce((n, p) =>
    n + p.top10.length + (p.honorable||[]).length + (p.dishonorable||[]).length + (p.bonus||[]).length, 0);
}
function allTimeDone() {
  let n = 0;
  PLAYERS.forEach((_, pi) => {
    if (!played[pi]) return;
    n += Object.keys(played[pi].top10).length
       + Object.keys(played[pi].honorable).length
       + Object.keys(played[pi].dishonorable).length
       + Object.keys(played[pi].bonus).length;
  });
  return n;
}

/* ================================ CSV / PARSING ================================ */
function parseCSV(text) {
  const rows = []; let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false;
      } else field += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ',') { row.push(field); field = ""; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ""; }
      else if (c !== '\r') field += c;
    }
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function cleanCell(v) {
  return String(v || "").replace(/\u00A0/g, " ").trim();
}

/* Classify a column-A label.
   Recognizes:
     • bare numbers:      "1" .. "10"          -> top, that rank
     • ordinals:          "1st" "2nd" ...      -> top, that rank
     • full labels:       "Honorable Mention", "Dishonorable Mention",
                          "Bonus Link", British spellings
     • short forms:       "HM" "H1" "DIS" "DM" "B1" "Bonus 2" ...
   Check order matters: dishonorable patterns must be tested before
   honorable ones, because "dishonorable" contains "hon".
   Returns { kind: "top", rank: n } |
           { kind: "honorable"|"dishonorable"|"bonus" } | null. */
function classifyLabel(label) {
  const l = String(label || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!l) return null;
  if (/^number\d*$/.test(l)) return null;                    // header row
  if (/^\d+$/.test(l)) return { kind: "top", rank: parseInt(l, 10) };
  const om = l.match(/^(\d{1,2})(st|nd|rd|th)$/);            // 1st, 2nd, 3rd, 4th...
  if (om) {
    const rank = parseInt(om[1], 10);
    if (rank >= 1 && rank <= 99) return { kind: "top", rank };
  }
  if (l.startsWith("dish") || l.startsWith("dis") || l.startsWith("dm")) return { kind: "dishonorable" };
  if (l.startsWith("hon") || l.startsWith("hm") || l.startsWith("hnr")) return { kind: "honorable" };
  if (l.startsWith("bon") || l.startsWith("bn") || /^b\d/.test(l)) return { kind: "bonus" };
  if (l.includes("dishonour") || l.includes("dishonor")) return { kind: "dishonorable" };
  if (l.includes("honour") || l.includes("honor")) return { kind: "honorable" };
  if (l.includes("bonus")) return { kind: "bonus" };
  return null;
}

function parsePlayerSheet(name, text) {
  const rows = parseCSV(text);
  const player = { name, top10: [], honorable: [], dishonorable: [], bonus: [] };
  const labels = [];
  let topCursor = 0;
  let positionalIndex = 0;
  let lastKind = null;          // last successfully classified section

  for (const cols of rows) {
    const a = cleanCell(cols[0]);
    const b = cleanCell(cols[1]);
    const c = cleanCell(cols[2]);
    const d = cleanCell(cols[3]);
    const e = cleanCell(cols[4]); // Bonus reveal text

   if (!a && !b && !c && !d && !e) continue;

    const entry = g(b || "???", c, d, e);
    const cls = classifyLabel(a);

    let bucket = null;
    let how = "";

    if (cls) {
      bucket = cls.kind;
      how = " (label)";
      lastKind = cls.kind;
      if (bucket === "top" && cls.rank) {
        player.top10[cls.rank - 1] = entry;
        labels.push('"' + a + '" -> top #' + cls.rank + how);
        positionalIndex = cls.rank;
        continue;
      }
    } else if (lastKind && lastKind !== "top") {
      /* Unlabeled row following a mentions/bonus section: it belongs to
         that section, NOT to whatever the global position counter says.
         This is what caused mention rows to leak into other categories. */
      bucket = lastKind;
      how = " (continues " + lastKind + ")";
    } else {
      /* Before the first labeled section: trust the template layout. */
      bucket = positionalIndex < 10 ? "top"
             : positionalIndex < 13 ? "honorable"
             : positionalIndex < 16 ? "dishonorable"
             : "bonus";
      how = " (position)";
      lastKind = bucket;
    }

    if (bucket === "top") {
      if (!player.top10[topCursor]) player.top10[topCursor] = entry;
      else { while (player.top10[topCursor]) topCursor++; player.top10[topCursor] = entry; }
      topCursor++;
    } else {
      player[bucket].push(entry);
    }

    positionalIndex++;
    labels.push('"' + (a || "(blank)") + '" -> ' + bucket + how);
  }

  for (let i = 0; i < RANK_COUNT; i++) {
    if (!player.top10[i]) player.top10[i] = g("???", "", "");
  }

  console.log("[Sheet:" + name + "] top10=" +
    player.top10.filter(x => x.youtube || x.title !== "???").length +
    " hon=" + player.honorable.length +
    " dis=" + player.dishonorable.length +
    " bonus=" + player.bonus.length);
  console.log("[Sheet:" + name + "] row map:\n  " + labels.join("\n  "));

  return player;
}

/* Reads the Config tab: column A = player name, column B = tab name.
   Skips blanks, header rows, and duplicates (first entry for a given
   tab name wins; later duplicates are logged and skipped). */
function parseConfigTab(text) {
  const rows = parseCSV(text);
  const roster = [];
  const seenTabs = new Set();
  const seenNames = new Set();
  for (const cols of rows) {
    const name = cleanCell(cols[0]);
    const tab  = cleanCell(cols[1]);
    if (!name && !tab) continue;
    if (!tab) continue;                       // name without a tab can't be loaded
    const lname = name.toLowerCase();
    if (lname === "player" || lname === "name" || lname === "players") continue;
    if (seenTabs.has(tab)) {
      console.warn('[Config] duplicate tab "' + tab + '" skipped (kept first entry "' +
        (roster.find(r => r.tab === tab) || {}).name + '")');
      continue;
    }
    if (seenNames.has(name)) {
      console.warn('[Config] duplicate player name "' + name + '" skipped');
      continue;
    }
    seenTabs.add(tab);
    seenNames.add(name);
    console.log('[Config] player "' + name + '" -> tab "' + tab + '"');
    roster.push({ name: name || tab, tab });
  }
  return roster;
}

async function fetchTab(tabName) {
  const url = "https://docs.google.com/spreadsheets/d/" + getSheetId() +
              "/gviz/tq?tqx=out:csv&sheet=" + encodeURIComponent(tabName) +
              "&nocache=" + Date.now();
  const res = await fetch(url);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.text();
}

async function loadFromSheet() {
  noticeBar.className = "";
  noticeBar.textContent = "";

  if (!getSheetId()) {
    PLAYERS = SAMPLE_PLAYERS;
    played = PLAYERS.map(() => ({ top10: {}, honorable: {}, dishonorable: {}, bonus: {} }));
    noticeBar.className = "warn";
    noticeBar.innerHTML =
      "⚠ No spreadsheet connected, showing SAMPLE data. Click <b>⚙ Sheet ID…</b> below to connect yours." +
      "<br>The sheet must be shared via File → Share → Publish to web.";
    return false;
  }

  let roster = [];
  let configOK = false;
  try {
    roster = parseConfigTab(await fetchTab(CONFIG_TAB));
    configOK = roster.length > 0;
  } catch (e) {
    console.warn("[Config] load failed:", e);
  }

  if (!configOK) {
    console.warn("[Config] No usable Config tab — falling back to built-in ROSTER.");
    roster = [
      { name: "Jovine",             tab: "Jovine" },
      { name: "Cyclone",            tab: "Cyclone" },
      { name: "The Magical Wizard", tab: "The Magical Wizard" },
      { name: "Seskomoe",           tab: "Seskomoe" },
    ];
  } else {
    console.log("[Config] Loaded roster from Config tab:",
      roster.map(r => r.name + " (" + r.tab + ")").join(", "));
  }

  const loaded = [];
  const failed = [];
  for (const r of roster) {
    try {
      loaded.push(parsePlayerSheet(r.name, await fetchTab(r.tab)));
    } catch (e) {
      console.warn("[Sheet:" + r.name + "] load failed:", e);
      failed.push(r.name);
    }
  }

  if (loaded.length > 0) {
    PLAYERS = loaded;
    played = PLAYERS.map(() => ({ top10: {}, honorable: {}, dishonorable: {}, bonus: {} }));
    if (failed.length || !configOK) {
      noticeBar.className = "warn";
      let msg = "";
      if (!configOK) {
        msg = "⚠ No Config tab found, using the built-in roster instead." +
              " Add a tab named \"" + CONFIG_TAB + "\" with player names in column A" +
              " and tab names in column B to manage the roster from the sheet." +
              (failed.length ? " Couldn't load: " + failed.join(", ") + "." : "");
      } else {
        msg = "⚠ Loaded " + loaded.length + " of " + roster.length +
              " tabs. Couldn't load: " + failed.join(", ") +
              " — check the tab name matches column B of the Config tab.";
      }
      noticeBar.textContent = msg;
    }
    return true;
  }

  PLAYERS = SAMPLE_PLAYERS;
  played = PLAYERS.map(() => ({ top10: {}, honorable: {}, dishonorable: {}, bonus: {} }));
  noticeBar.className = "warn";
  noticeBar.innerHTML =
    "⚠ Couldn't read the Google Sheet, showing SAMPLE data instead. Check:" +
    "<br>• The spreadsheet ID (click <b>⚙ Sheet ID…</b> below to check it)" +
    "<br>• File → Share → Publish to web is ON for the sheet" +
    "<br>• A tab named \"" + CONFIG_TAB + "\" lists player names (column A) and tab names (column B)";
  return false;
}

/* ==================== ANIMATED PARTY-LIGHTS BACKGROUND ==================== */
/* Slow-drifting, softly twinkling colored bokeh dots — like festive LED
   lights on a dark wall. Pure canvas, no libraries, very cheap to run. */
let lightsOn = true;
const LIGHT_COLORS = ["#ffd76e", "#cabcff", "#ff8ad4", "#7fc78f", "#8c6eff", "#ff8a8a", "#6ec6d9"];
let lightDots = [];

function initLights() {
  bgCanvas.width = innerWidth;
  bgCanvas.height = innerHeight;
  const target = Math.round((innerWidth * innerHeight) / 42000);   // density scales with screen
  const count = Math.max(24, Math.min(70, target));
  lightDots = [];
  for (let i = 0; i < count; i++) {
    lightDots.push({
      x: Math.random() * bgCanvas.width,
      y: Math.random() * bgCanvas.height,
      r: 5 + Math.random() * 14,                 // dot core size
      color: LIGHT_COLORS[Math.floor(Math.random() * LIGHT_COLORS.length)],
      phase: Math.random() * Math.PI * 2,        // twinkle phase
      twSpeed: 0.15 + Math.random() * 0.4,       // twinkle speed (rad/s)
      driftX: (Math.random() - 0.5) * 0.05,      // px per frame — very slow
      driftY: (Math.random() - 0.5) * 0.04,
      wobble: 20 + Math.random() * 50,           // sine-wobble amplitude
      wobbleSpeed: 0.02 + Math.random() * 0.05,
    });
  }
}

function drawLights(t) {
  bctx.clearRect(0, 0, bgCanvas.width, bgCanvas.height);
  if (!lightsOn) return;
  for (const d of lightDots) {
    // slow drift + gentle sine wobble
    d.x += d.driftX + Math.cos(t * d.wobbleSpeed + d.phase) * 0.08;
    d.y += d.driftY + Math.sin(t * d.wobbleSpeed + d.phase) * 0.06;
    if (d.x < -30) d.x = bgCanvas.width + 30;
    if (d.x > bgCanvas.width + 30) d.x = -30;
    if (d.y < -30) d.y = bgCanvas.height + 30;
    if (d.y > bgCanvas.height + 30) d.y = -30;

    const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * d.twSpeed + d.phase));
    const r = d.r * (1 + 0.15 * Math.sin(t * d.twSpeed * 0.7 + d.phase));
    const glow = r * 3.2;

    // soft radial glow
    const grad = bctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, glow);
    grad.addColorStop(0, d.color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    bctx.globalAlpha = twinkle * 0.5;
    bctx.fillStyle = grad;
    bctx.beginPath();
    bctx.arc(d.x, d.y, glow, 0, Math.PI * 2);
    bctx.fill();

    // bright core
    bctx.globalAlpha = twinkle;
    bctx.beginPath();
    bctx.arc(d.x, d.y, r * 0.45, 0, Math.PI * 2);
    bctx.fill();
  }
  bctx.globalAlpha = 1;
}

(function bgLoop(now) {
  drawLights((now || 0) / 1000);
  requestAnimationFrame(bgLoop);
})();

lightsToggle.addEventListener("click", () => {
  lightsOn = !lightsOn;
  lightsToggle.textContent = lightsOn ? "💡 Lights: ON" : "💡 Lights: OFF";
});

/* ================================ FIREWORKS ================================ */
let particles = [];
let fxOn = true;
const FX_COLORS = ["#ffd76e", "#cabcff", "#8c6eff", "#7fc78f", "#ff8a8a", "#ffffff"];

function resizeFx() {
  fx.width = innerWidth;
  fx.height = innerHeight;
  initLights();
}
addEventListener("resize", resizeFx);
resizeFx();

function burst(x, y) {
  const color = FX_COLORS[Math.floor(Math.random() * FX_COLORS.length)];
  const count = 55 + Math.random() * 45;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.5 + Math.random() * 4;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      decay: 0.010 + Math.random() * 0.018,
      size: 1.5 + Math.random() * 2,
      color,
    });
  }
}
function confettiBurst(x, y) {
  for (let i = 0; i < 40; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 6,
      vy: -2 - Math.random() * 4,
      life: 1,
      decay: 0.008 + Math.random() * 0.01,
      size: 3 + Math.random() * 3,
      color: FX_COLORS[Math.floor(Math.random() * FX_COLORS.length)],
      rect: true,
      spin: Math.random() * Math.PI * 2,
    });
  }
}
function launchOne() {
  burst(innerWidth * (0.12 + Math.random() * 0.76), innerHeight * (0.12 + Math.random() * 0.35));
}
function celebrate(n) {
  if (!fxOn) return;
  for (let i = 0; i < n; i++) setTimeout(launchOne, i * 260);
}
function revealFanfare(rank) {
  if (!fxOn) return;
  if (rank === 1) {
    /* Grand finale fanfare for the #1 pick */
    for (let i = 0; i < 6; i++) setTimeout(launchOne, i * 220);
    confettiBurst(innerWidth / 2, innerHeight * 0.3);
    setTimeout(() => confettiBurst(innerWidth * 0.3, innerHeight * 0.4), 300);
    setTimeout(() => confettiBurst(innerWidth * 0.7, innerHeight * 0.4), 500);
  } else if (rank === 2 || rank === 3) {
    /* Podium ranks get a slightly bigger fanfare than the rest */
    launchOne();
    setTimeout(launchOne, 250);
    confettiBurst(innerWidth / 2, innerHeight * 0.3);
  } else {
    launchOne();
    setTimeout(launchOne, 250);
    confettiBurst(innerWidth / 2, innerHeight * 0.3);
  }
}

(function fxLoop() {
  fctx.clearRect(0, 0, fx.width, fx.height);
  if (fxOn) {
    particles = particles.filter(p => p.life > 0);
    for (const p of particles) {
      p.x += p.vx; p.y += p.vy;
      p.vy += p.rect ? 0.12 : 0.045;
      p.vx *= 0.985; p.vy *= 0.985;
      p.life -= p.decay;
      fctx.globalAlpha = Math.max(p.life, 0);
      fctx.fillStyle = p.color;
      if (p.rect) {
        p.spin += 0.1;
        fctx.save();
        fctx.translate(p.x, p.y);
        fctx.rotate(p.spin);
        fctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        fctx.restore();
      } else {
        fctx.beginPath();
        fctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        fctx.fill();
      }
    }
    fctx.globalAlpha = 1;
  }
  requestAnimationFrame(fxLoop);
})();
setInterval(() => { if (fxOn && Math.random() < 0.45) launchOne(); }, 2800);

fxToggle.addEventListener("click", () => {
  fxOn = !fxOn;
  if (!fxOn) particles = [];
  fxToggle.textContent = fxOn ? "🎆 Fireworks: ON" : "🎆 Fireworks: OFF";
});
celebrateBtn.addEventListener("click", () => celebrate(10));

/* ==================== REVEAL SOUND (chest-opening chime) ==================== */
/* If REVEAL_SOUND_URL is set (a local file like "chest.mp3" in the same
   folder), that file plays instead. Otherwise a synthesized chime plays:
   a low "unlock" thump followed by a rising sparkle arpeggio — the
   classic treasure-chest shape, composed from scratch with Web Audio. */
let audioCtx = null;
function getAudioCtx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audioCtx = new AC();
  }
  /* Browsers require a user gesture before audio can start — since the
     sound always plays on a click, resume() here satisfies that. */
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playChimeNote(ctx, when, freq, dur, gainVal, type) {
  const osc = ctx.createOscillator();
  const gn = ctx.createGain();
  osc.type = type || "sine";
  osc.frequency.value = freq;
  gn.gain.setValueAtTime(0, when);
  gn.gain.linearRampToValueAtTime(gainVal, when + 0.015);
  gn.gain.exponentialRampToValueAtTime(0.001, when + dur);
  osc.connect(gn).connect(ctx.destination);
  osc.start(when);
  osc.stop(when + dur + 0.05);
}

function playSynthReveal() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const t0 = ctx.currentTime;

  /* Low "lock breaking open" thump */
  const osc = ctx.createOscillator();
  const gn = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(180, t0);
  osc.frequency.exponentialRampToValueAtTime(70, t0 + 0.25);
  gn.gain.setValueAtTime(0.5, t0);
  gn.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
  osc.connect(gn).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 0.35);

  /* Rising sparkle arpeggio — the classic "chest opens" flourish */
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];   // C5 E5 G5 C6 E6
  notes.forEach((f, i) => {
    playChimeNote(ctx, t0 + 0.18 + i * 0.09, f, 0.55, 0.16, "sine");
    playChimeNote(ctx, t0 + 0.18 + i * 0.09, f * 2, 0.35, 0.06, "sine"); // shimmer octave
  });
  /* Final resolution chord */
  [1046.5, 1318.5, 1568.0].forEach((f) => {
    playChimeNote(ctx, t0 + 0.18 + notes.length * 0.09 + 0.05, f, 0.9, 0.12, "sine");
  });
}

function playRevealSound() {
  if (REVEAL_SOUND_URL) {
    try {
      const a = new Audio(REVEAL_SOUND_URL);
      a.volume = 0.6;
      a.play().catch(err => console.warn("Sound file failed to play:", err));
    } catch (e) { console.warn("Sound file failed:", e); }
  } else {
    playSynthReveal();
  }
}

/* ==================== WORLDWIDE NEW YEAR COUNTDOWN ==================== */
function tzOffsetMs(zone, date) {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: zone, hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
  const p = {};
  for (const part of dtf.formatToParts(date)) p[part.type] = part.value;
  const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUTC - date.getTime();
}

function nyTargetMs(zone) {
  const year = new Date().getFullYear() + 1;
  const guess = Date.UTC(year, 0, 1, 0, 0, 0);
  let t = guess - tzOffsetMs(zone, new Date(guess));
  t = guess - tzOffsetMs(zone, new Date(t));
  return t;
}
const ZONE_TARGETS = TIMEZONES.map(z => ({ ...z, target: nyTargetMs(z.tz) }));

const HOLD_MS = 60000;
let lastShownZone = -1;
let hnyTestUntil = 0;

function showHnyFor(label, volleys, durationMs) {
  countdownEl.classList.add("hny");
  countdownEl.textContent =
    "🎉 HAPPY NEW YEAR" + (label ? ", " + label.toUpperCase() : "") + "!" +
    (durationMs < HOLD_MS ? "  (test — reverting shortly)" : "");
  celebrate(volleys);
}

function tickCountdown() {
  const now = Date.now();
  const pad = x => String(x).padStart(2, "0");

  if (now < hnyTestUntil) return;

  let idx = -1, mode = "count";
  for (let i = 0; i < ZONE_TARGETS.length; i++) {
    const t = ZONE_TARGETS[i].target;
    if (now >= t && now < t + HOLD_MS) { idx = i; mode = "celebrate"; break; }
    if (now < t) { idx = i; mode = "count"; break; }
  }

  if (idx === -1) {
    if (lastShownZone !== -2) {
      countdownEl.classList.add("hny");
      countdownEl.textContent = "🎊 Happy New Year — everywhere in the crew!";
      celebrate(14);
      lastShownZone = -2;
    }
    return;
  }

  if (mode === "celebrate") {
    const z = ZONE_TARGETS[idx];
    if (lastShownZone !== idx) showHnyFor(z.label, 6, HOLD_MS);
    lastShownZone = idx;
    return;
  }

  const z = ZONE_TARGETS[idx];
  const diff = Math.max(0, z.target - now);
  const d = Math.floor(diff / 86400000);
  const h = Math.floor(diff / 3600000) % 24;
  const m = Math.floor(diff / 60000) % 60;
  const s = Math.floor(diff / 1000) % 60;
  countdownEl.classList.remove("hny");
  countdownEl.textContent =
    d + "d " + pad(h) + ":" + pad(m) + ":" + pad(s) +
    " until New Year in " + z.label;
  lastShownZone = idx;
}
tickCountdown();
setInterval(tickCountdown, 1000);

testHnyBtn.addEventListener("click", () => {
  const now = Date.now();
  hnyTestUntil = now + 15000;
  const z = TIMEZONES[Math.min(2, TIMEZONES.length - 1)];
  showHnyFor(z.label, 6, 15000);
});

/* ================================ VIDEO STAGE ================================ */
function ytId(url) {
  const m = String(url).match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  return m ? m[1] : null;
}
function hideStage() {
  stage.classList.remove("visible");
  document.body.classList.remove("dimmed");
  stageFrame.src = "";
}
/* Build the stage heading: player/context, plus the title exactly once. */
function stageHeading(context, game) {
  if (game.title && game.title !== "???") return context + " — " + game.title;
  return context;
}
function playTrailer(game, heading) {
  const id = ytId(game.youtube);
  if (!id) return;
  hideStage();
  stageTitle.textContent = heading;
  stageFrame.src = "https://www.youtube-nocookie.com/embed/" + id +
                   "?autoplay=1&loop=1&playlist=" + id +
                   "&rel=0";
  stage.classList.add("visible");
  document.body.classList.add("dimmed");
}

/* ================================ MEDIA HELPER ================================ */
/* Box art can be an image OR a video (.webm/.mp4/...). Videos render as
   muted, looping, autoplaying clips — animated box art. */
const VIDEO_EXT_RE = /\.(webm|mp4|m4v|mov|ogv|ogg)(\?|#|$)/i;
function isVideoUrl(url) { return VIDEO_EXT_RE.test(String(url)); }

function makeMedia(url, className, altText) {
  if (isVideoUrl(url)) {
    const v = document.createElement("video");
    v.className = className;
    v.src = url;
    v.muted = true;          // required for autoplay policies
    v.loop = true;
    v.autoplay = true;
    v.playsInline = true;
    v.setAttribute("playsinline", "");
    v.setAttribute("muted", "");
    v.preload = "metadata";
    v.title = altText || "";
    v.setAttribute("aria-label", altText || "Animated box art");
    return v;
  }
  const img = document.createElement("img");
  img.className = className;
  img.src = url;
  img.alt = altText || "";
  img.referrerPolicy = "no-referrer";
  return img;
}

/* ================================ RENDERING ================================ */
function checkFinale() {
  if (allTimeTotal() > 0 && allTimeDone() >= allTimeTotal()) {
    finaleBanner.classList.add("visible");
    celebrate(14);
  }
}

/* Revealed rank-card content: media (image or video) + title, as DOM nodes. */
function appendRevealedContent(container, game) {
  if (game.img) {
    container.appendChild(makeMedia(game.img, "boxart", game.title));
  }
  if (game.title !== "???") {
    const t = document.createElement("div");
    t.className = "gametitle";
    t.textContent = game.title;
    container.appendChild(t);
  }
}

function render() {
  roundNav.innerHTML = "";
  const totalRounds = RANK_COUNT + 3;
  for (let r = 0; r < totalRounds; r++) {
    const pill = document.createElement("button");
    pill.className = "rpill";
    if (r === currentRound) pill.classList.add("current");
    if (roundTotal(r) > 0 && roundDone(r) >= roundTotal(r)) pill.classList.add("complete");
           const kind = roundKind(r);
           const rank = roundRank(r);
           const pod = podiumClass(rank);
           if (kind === "rank" && pod) {
              pill.classList.add(pod);
           }
    const label = kind === "rank"
                ? (podiumMedal(rank) ? "#" + rank + " " + podiumMedal(rank) : "#" + rank)
                : kind === "honorable" ? "🤝 HON"
                : kind === "dishonorable" ? "💀 DIS"
                : "🎁 BONUS";
    pill.innerHTML = label + '<span class="dot"></span>';
    pill.addEventListener("click", () => { currentRound = r; hideStage(); render(); });
    roundNav.appendChild(pill);
  }
  overallProg.textContent = allTimeDone() + " / " + allTimeTotal() + " picks revealed overall";

  const kind = roundKind(currentRound);
  roundHead.innerHTML = "";

  if (kind === "rank") {
    const rank = roundRank(currentRound);
    const pod = podiumClass(rank);
    const medal = podiumMedal(rank);
    const podiumSub = {
      1: "The grand finale — the crew's absolute favourite.",
      2: "So close to the top — silver on the podium.",
      3: "Bronze on the podium — a true great.",
    }[rank] || "Everyone\u2019s number " + rank + " pick — one gift each. Who picked what?";

    roundHead.innerHTML =
      '<div class="label">Round ' + (currentRound + 1) + " of " + totalRounds + '</div>' +
      '<h2 class="' + (pod || "gold") + '">Rank #' + rank +
        (medal ? " " + medal : "") + '</h2>' +
      '<div class="sub">' + podiumSub + '</div>';

    cards.innerHTML = "";
    mentionCols.innerHTML = "";

    PLAYERS.forEach((p, pi) => {
      const game = p.top10[rank - 1] || g("???", "", "");
      const hasTrailer = !!ytId(game.youtube);
      const isDone = !!(played[pi] && played[pi].top10[rank]);

      const card = document.createElement("div");
      card.className = "pcard" + (isDone ? " revealed" : "") +
                       (pod ? " " + pod : "");
      card.innerHTML = '<div class="pname">' + p.name +
        (medal ? '<span class="medal">' + medal + '</span>' : "") + "</div>";

      if (isDone) {
        const content = document.createElement("div");
        appendRevealedContent(content, game);
        card.appendChild(content);

        const replay = document.createElement("button");
        replay.className = "gift";
        replay.textContent = hasTrailer ? "▶ Replay trailer" : "🎬 No trailer";
        if (hasTrailer) {
          replay.addEventListener("click", () => playTrailer(game, stageHeading(p.name + " — #" + rank, game)));
        } else {
          replay.style.cursor = "default";
          replay.style.opacity = "0.55";
        }
        card.appendChild(replay);

        const status = document.createElement("div");
        status.className = "status done";
        status.textContent = "✓ revealed — pick #" + rank;
        card.appendChild(status);
      } else {
        const gift = document.createElement("button");
        gift.className = "gift";
        gift.textContent = hasTrailer ? "🎁" : "❔";
        gift.addEventListener("click", () => {
          played[pi].top10[rank] = true;
          render();
          playRevealSound();
          revealFanfare(rank);
          playTrailer(game, stageHeading(p.name + " — #" + rank, game));
          checkFinale();
        });
        card.appendChild(gift);

        const status = document.createElement("div");
        status.className = "status";
        status.textContent = hasTrailer ? "Tap to reveal & play" : "No trailer linked";
        card.appendChild(status);
      }

      cards.appendChild(card);
    });
  } else {
    const meta = {
      honorable:    { label: "Honorable Mentions",    singular: "Honorable mention",    cls: "green", emoji: "🤝", sub: "Almost made the list — click each chip to reveal." },
      dishonorable: { label: "Dishonorable Mentions", singular: "Dishonorable mention", cls: "red",   emoji: "💀", sub: "The hall of shame — click each chip to reveal." },
      bonus:        { label: "Bonus Links",           singular: "Bonus pick",           cls: "gold",  emoji: "🎁", sub: "Extra picks and wildcards — click each chip to reveal." },
    }[kind];

    roundHead.innerHTML =
      '<div class="label">Round ' + (currentRound + 1) + " of " + totalRounds + '</div>' +
      '<h2 class="' + meta.cls + '">' + meta.emoji + " " + meta.label + '</h2>' +
      '<div class="sub">' + meta.sub + '</div>';

    cards.innerHTML = "";
    mentionCols.innerHTML = "";

    PLAYERS.forEach((p, pi) => {
      const col = document.createElement("div");
      col.className = "mcol";
      col.innerHTML = '<div class="pname">' + p.name + "</div>";

      const list = p[kind] || [];
      if (!list.length) {
        const none = document.createElement("div");
        none.style.cssText = "color:#9a94b0;font-size:0.85rem;padding:8px 0;";
        none.textContent = "(none)";
        col.appendChild(none);
      }

      list.forEach((game, i) => {
        const hasTrailer = !!ytId(game.youtube);
        const isDone = !!(played[pi] && played[pi][kind] && played[pi][kind][i]);

        const chip = document.createElement("button");
        chip.className = "chip " + kind + (isDone ? " revealed" : "");

        if (isDone) {
          if (game.img) {
            chip.appendChild(makeMedia(game.img, "thumb", game.title));
          }
          const t = document.createElement("span");
          t.className = "ctitle";

          const gameTitle = game.title !== "???" ? game.title : "???";

          if (
            (kind === "honorable" || kind === "dishonorable") &&
            game.revealText
          ) {
            const award = document.createElement("strong");
            award.textContent = game.revealText;

            const title = document.createElement("span");
            title.textContent = gameTitle;

            t.appendChild(award);
            t.appendChild(document.createElement("br"));
            t.appendChild(title);
          } else {
            t.textContent = gameTitle;
          }

          chip.appendChild(t);

chip.appendChild(t);
          if (hasTrailer) {
            const play = document.createElement("span");
            play.className = "play";
            play.textContent = "▶ replay";
            chip.appendChild(play);
          }
        } else {
          const t = document.createElement("span");
          t.className = "ctitle";
          t.textContent = "???";
          chip.appendChild(t);
        }

        chip.addEventListener("click", () => {
          if (!(played[pi][kind] && played[pi][kind][i])) {
            if (!played[pi][kind]) played[pi][kind] = {};
            played[pi][kind][i] = true;
            render();
            playRevealSound();
            revealFanfare();
            checkFinale();
          }
          if (hasTrailer) playTrailer(game, stageHeading(p.name + " — " + meta.singular, game));
        });

        col.appendChild(chip);
      });

      mentionCols.appendChild(col);
    });
  }
}

closeBtn.addEventListener("click", hideStage);
resetBtn.addEventListener("click", () => {
  played = PLAYERS.map(() => ({ top10: {}, honorable: {}, dishonorable: {}, bonus: {} }));
  finaleBanner.classList.remove("visible");
  hideStage();
  render();
});
reloadBtn.addEventListener("click", connectToSheet);

async function connectToSheet() {
  roundHead.innerHTML = '<div class="sub">⏳ Loading picks from Google Sheets…</div>';
  try {
    await loadFromSheet();
    currentRound = 0;
    finaleBanner.classList.remove("visible");
    render();
  } catch (err) {
    console.error("[Boot] fatal:", err);
    PLAYERS = SAMPLE_PLAYERS;
    played = PLAYERS.map(() => ({ top10: {}, honorable: {}, dishonorable: {}, bonus: {} }));
    roundHead.innerHTML =
      '<div class="sub" style="color:#e08a8a">❌ Load failed: ' + err.message + '</div>';
    render();
  }
}
/* ================================ SHEET ID MODAL ================================ */
function openSheetModal() {
  sheetIdInput.value = sheetIdFromStorage() || DEFAULT_SHEET_ID;
  sheetModal.classList.add("visible");
  sheetIdInput.focus();
  sheetIdInput.select();
}
function closeSheetModal() {
  sheetModal.classList.remove("visible");
}
sheetCfgBtn.addEventListener("click", openSheetModal);
modalCancel.addEventListener("click", closeSheetModal);
sheetModal.addEventListener("click", (e) => {
  if (e.target === sheetModal) closeSheetModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && sheetModal.classList.contains("visible")) closeSheetModal();
});
modalSave.addEventListener("click", () => {
  let val = sheetIdInput.value.trim();
  if (val) {
    const m = val.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
    if (m) val = m[1];
  }
  try {
    if (val) localStorage.setItem(LS_KEY, val);
    else localStorage.removeItem(LS_KEY);
  } catch (e) { /* storage unavailable — ID just won't persist */ }
  closeSheetModal();
  connectToSheet();
});
modalClear.addEventListener("click", () => {
  try { localStorage.removeItem(LS_KEY); } catch (e) {}
  sheetIdInput.value = "";
  sheetIdInput.focus();
});
sheetIdInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") modalSave.click();
});

/* ================================ BOOT ================================ */
/* Start the application by loading the spreadsheet (or sample fallback),
   then let the existing connection routine render the initial view. */
(connectToSheet)();
