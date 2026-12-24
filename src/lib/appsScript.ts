/**
 * Google Apps Script source that turns a Google Sheet into the Cadence backend.
 * Rendered (copy / download) inside Settings → Google Sheets backend.
 * NOTE: keep this a plain string — no backticks or interpolations inside the code.
 */
export const APPS_SCRIPT = `/**
 * Cadence - Google Sheets backend (Apps Script Web App)
 *
 * The Next.js app talks to this endpoint with JSON:
 *   { secret, action, sessions[], tasks[], routines[] }
 * actions: ping | push | append | pull | wipe
 *
 * Setup (about 2 minutes):
 *  1. Create a Google Sheet, then Extensions > Apps Script.
 *  2. Paste this whole file, replace SECRET below, save.
 *  3. Run the function setup_ once (authorise when asked) - it builds the tabs.
 *  4. Deploy > New deployment > Web app.
 *     Execute as: Me   -   Who has access: Anyone
 *  5. Copy the /exec URL into Cadence: Settings > Google Sheets backend.
 */

var SECRET = 'CHANGE_ME_TO_ANY_LONG_STRING';

var TABS = {
  sessions: 'Sessions',
  tasks: 'Tasks',
  routines: 'Routines',
  settings: 'Settings',
  log: 'SyncLog'
};

var HEADERS = {
  Sessions: ['syncId', 'date', 'startTime', 'endTime', 'kind', 'interval', 'label',
    'task', 'routine', 'minutes', 'plannedMinutes', 'completed', 'verdict', 'tag',
    'driftTaps', 'note', 'source', 'pushedAt'],
  Tasks: ['syncId', 'name', 'category', 'color', 'estimateMinutes', 'status', 'notes', 'createdAt'],
  Routines: ['syncId', 'name', 'description', 'steps', 'isSystem', 'createdAt'],
  Settings: ['syncId', 'owner', 'json', 'updatedAt'],
  SyncLog: ['at', 'action', 'sessions', 'tasks', 'routines', 'result']
};

/* ------------------------------ entry points ------------------------------ */

function doGet(e) {
  var p = (e && e.parameter) || {};
  p.secret = p.secret || '';
  p.action = p.action || 'ping';
  return handle_(p);
}

function doPost(e) {
  var raw = (e && e.postData && e.postData.contents) || '{}';
  var payload;
  try {
    payload = JSON.parse(raw);
  } catch (err) {
    return json_({ ok: false, error: 'could not parse JSON body' });
  }
  return handle_(payload);
}

function setup_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEADERS).forEach(function (name) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    var head = HEADERS[name];
    var current = sh.getRange(1, 1, 1, head.length).getValues()[0];
    if (String(current[0]) !== head[0]) {
      sh.getRange(1, 1, 1, head.length).setValues([head]);
      sh.setFrozenRows(1);
      sh.getRange(1, 1, 1, head.length).setFontWeight('bold').setBackground('#1a1512').setFontColor('#f7f1e7');
    }
  });
  return 'Cadence sheets ready: ' + Object.keys(HEADERS).join(', ');
}

/* -------------------------------- handler -------------------------------- */

function handle_(payload) {
  if (SECRET && String(payload.secret || '') !== String(SECRET)) {
    return json_({ ok: false, error: 'wrong secret - set the same value in Cadence settings' });
  }
  var action = String(payload.action || 'ping');
  var out = { ok: true, action: action, at: new Date().toISOString() };
  try {
    if (action === 'ping') {
      out.spreadsheet = SpreadsheetApp.getActiveSpreadsheet().getName();
      out.tabs = Object.keys(HEADERS).map(function (n) {
        return n + ':' + rows_(n).length;
      });
      return json_(out);
    }
    if (action === 'push') {
      out.sessions = upsert_('Sessions', toRows_('Sessions', payload.sessions || []));
      out.tasks = upsert_('Tasks', toRows_('Tasks', payload.tasks || []));
      out.routines = upsert_('Routines', toRows_('Routines', payload.routines || []));
      out.settings = upsert_('Settings', toRows_('Settings', payload.settings || []));
      log_(action, out.sessions, out.tasks, out.routines, 'ok');
      return json_(out);
    }
    if (action === 'append') {
      var s = payload.sessions || (payload.session ? [payload.session] : []);
      out.sessions = upsert_('Sessions', toRows_('Sessions', s));
      log_(action, out.sessions, 0, 0, 'ok');
      return json_(out);
    }
    if (action === 'pull') {
      out.sessions = read_('Sessions');
      out.tasks = read_('Tasks');
      out.routines = read_('Routines');
      out.settings = read_('Settings');
      log_(action, out.sessions.length, out.tasks.length, out.routines.length, 'ok');
      return json_(out);
    }
    if (action === 'wipe') {
      out.wiped = {
        sessions: truncate_('Sessions'),
        tasks: truncate_('Tasks'),
        routines: truncate_('Routines')
      };
      out.wiped.settings = truncate_('Settings');
      log_('wipe', out.wiped.sessions, out.wiped.tasks, out.wiped.routines, 'ok');
      return json_(out);
    }
    return json_({ ok: false, error: 'unknown action: ' + action });
  } catch (err) {
    log_('error', 0, 0, 0, String(err));
    return json_({ ok: false, error: String(err) });
  }
}

/* -------------------------------- helpers -------------------------------- */

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  var head = HEADERS[name];
  if (head) {
    var first = String(sh.getRange(1, 1).getValue());
    if (first !== head[0]) {
      sh.getRange(1, 1, 1, head.length).setValues([head]);
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function rows_(name) {
  var sh = sheet_(name);
  var last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, sh.getLastColumn()).getValues();
}

function read_(name) {
  var head = HEADERS[name];
  var values = rows_(name);
  return values.map(function (row) {
    var o = {};
    for (var i = 0; i < head.length; i++) o[head[i]] = row[i];
    return o;
  });
}

/** turns an array of camelCase objects into row arrays matching HEADERS[name] */
function toRows_(name, list) {
  var head = HEADERS[name];
  return list.map(function (item) {
    return head.map(function (key) {
      var v = item[key];
      if (v === undefined || v === null) return '';
      if (typeof v === 'object') return JSON.stringify(v);
      if (typeof v === 'boolean') return v ? 'yes' : 'no';
      return v;
    });
  });
}

/** write by syncId: update the matching row, otherwise append */
function upsert_(name, newRows) {
  if (!newRows.length) return 0;
  var sh = sheet_(name);
  var existing = rows_(name);
  var index = {};
  for (var i = 0; i < existing.length; i++) {
    var id = String(existing[i][0]);
    if (id) index[id] = i + 2;
  }
  var writes = 0;
  newRows.forEach(function (row) {
    var id = String(row[0]);
    var at = id && index[id] ? index[id] : null;
    if (at) {
      sh.getRange(at, 1, 1, row.length).setValues([row]);
    } else {
      sh.appendRow(row);
      if (id) index[id] = sh.getLastRow();
    }
    writes++;
  });
  return writes;
}

function truncate_(name) {
  var sh = sheet_(name);
  var last = sh.getLastRow();
  if (last > 1) sh.deleteRows(2, last - 1);
  return Math.max(0, last - 1);
}

function log_(action, sessions, tasks, routines, result) {
  try {
    sheet_(TABS.log).appendRow([new Date(), action, sessions, tasks, routines, result]);
  } catch (err) {
    // logging must never break a sync
  }
}
`;

export const SHEET_STEPS: { n: string; title: string; body: string }[] = [
  {
    n: "1",
    title: "Open (or create) the Google Sheet",
    body: "One spreadsheet holds everything. Cadence writes three data tabs — Sessions, Tasks, Routines — plus a SyncLog audit trail.",
  },
  {
    n: "2",
    title: "Extensions → Apps Script",
    body: "That opens a script bound to this sheet, so it can write to it as you. Delete the placeholder Code.gs content.",
  },
  {
    n: "3",
    title: "Paste the script, set SECRET",
    body: "Replace CHANGE_ME_TO_ANY_LONG_STRING with any long phrase. The same value goes into the secret field below — it stops strangers POSTing into your sheet.",
  },
  {
    n: "4",
    title: "Run setup_ once",
    body: "Pick setup_ in the function dropdown and press Run, then authorise. It creates the tabs with headers.",
  },
  {
    n: "5",
    title: "Deploy → New deployment → Web app",
    body: "Execute as: Me. Who has access: Anyone (the secret still gates writes). Copy the URL that ends in /exec.",
  },
  {
    n: "6",
    title: "Paste the /exec URL below and test",
    body: "Test connection should report your spreadsheet name. Then Push all to send your ledger up, or Pull from sheet to restore an existing sheet into this deployment.",
  },
];

export const SHEET_TABS = [
  {
    name: "Sessions",
    blurb: "one row per interval — work, breaks, free runs and hand-written entries",
    cols: "syncId · date · startTime · endTime · kind · interval · label · task · routine · minutes · plannedMinutes · completed · verdict · tag · driftTaps · note · source",
  },
  { name: "Tasks", blurb: "your task list with estimates and status", cols: "syncId · name · category · color · estimateMinutes · status · notes" },
  { name: "Routines", blurb: "the interval combinations, steps as JSON", cols: "syncId · name · description · steps · isSystem" },
  { name: "SyncLog", blurb: "every sync the app performed", cols: "at · action · sessions · tasks · routines · result" },
];
