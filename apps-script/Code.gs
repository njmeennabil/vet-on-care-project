/**
 * Vet On Care: bookings sheet + AI data analyst (Google Apps Script)
 *
 * Paste this into the Google Sheet: Extensions → Apps Script.
 * Setup steps: apps-script/README.md
 *
 * - doPost: receives bookings from the website form and the AI assistant,
 *   appends them to the "Bookings" tab.
 * - Menu "Vet On Care AI": run the AI analysis, ask the AI analyst a
 *   question, set up the sheets, schedule a weekly email report.
 *
 * Privacy: the AI analyst only ever sends counts and anonymous rows
 * (dates, type of pet, reason, status) to Claude. Names, phone numbers and
 * notes never leave the sheet.
 *
 * Script properties (Project Settings → Script properties):
 *   ANTHROPIC_API_KEY  required for the AI analyst
 *   CLAUDE_MODEL       optional, default claude-opus-5-5
 *   REPORT_EMAIL       optional, where the weekly report goes (default: you)
 *   NOTIFY_EMAIL       optional, gets an email for every new booking
 *   SERVER_TOKEN       optional, shared secret the AI assistant server sends
 *   REPORT_LANGUAGE    optional, default "English"
 */

var BOOKINGS = 'Bookings';
var REPORTS = 'AI Reports';
var HEADERS = ['Received at', 'Booking ID', 'Source', 'Owner name', 'Phone', 'Pet name', 'Type of pet',
               'Reason for visit', 'Preferred date', 'Notes', 'Status', 'Staff notes'];
var COL = { received: 0, id: 1, source: 2, name: 3, phone: 4, pet: 5, species: 6, reason: 7,
            date: 8, notes: 9, status: 10 };
var STATUSES = ['New', 'Confirmed', 'Completed', 'Cancelled', 'No-show'];
var LIMITS = { name: 80, phone: 30, pet: 60, species: 60, service: 80, date: 20, notes: 1000, source: 40 };
var MODELS_WITH_FALLBACK = ['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-1', 'claude-fable-5-2'];

/* =========================================================
   Menu
   ========================================================= */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Vet On Care AI')
    .addItem('Run AI analysis now', 'runAnalysis')
    .addItem('Ask the AI analyst…', 'askAnalyst')
    .addSeparator()
    .addItem('Set up sheets', 'setup')
    .addItem('Email the AI report every Monday', 'installWeeklyReport')
    .addToUi();
}

function setup() {
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(BOOKINGS) || ss.insertSheet(BOOKINGS, 0);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
    .setFontWeight('bold').setBackground('#0F766E').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
  var rows = sh.getMaxRows() - 1;
  sh.getRange(2, COL.phone + 1, rows, 1).setNumberFormat('@');          // keep leading 0 in phone numbers
  sh.getRange(2, COL.date + 1, rows, 1).setNumberFormat('@');
  sh.getRange(2, COL.received + 1, rows, 1).setNumberFormat('yyyy-mm-dd hh:mm');
  sh.getRange(2, COL.status + 1, rows, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build());
  var widths = [140, 120, 110, 160, 130, 120, 110, 190, 110, 260, 110, 220];
  widths.forEach(function (w, i) { sh.setColumnWidth(i + 1, w); });

  var statusCol = sh.getRange(2, COL.status + 1, rows, 1);
  sh.setConditionalFormatRules([
    rule_(statusCol, 'New', '#FEF3C7'), rule_(statusCol, 'Confirmed', '#CCFBF1'),
    rule_(statusCol, 'Completed', '#DCFCE7'), rule_(statusCol, 'Cancelled', '#F1F5F9'),
    rule_(statusCol, 'No-show', '#FFE4E6')
  ]);

  var rep = ss.getSheetByName(REPORTS) || ss.insertSheet(REPORTS);
  if (rep.getLastRow() === 0) {
    rep.appendRow(['Date', 'Type', 'Question', 'AI analysis', 'Numbers used']);
    rep.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#0F766E').setFontColor('#FFFFFF');
    rep.setFrozenRows(1);
    rep.setColumnWidth(1, 140); rep.setColumnWidth(2, 110); rep.setColumnWidth(3, 220);
    rep.setColumnWidth(4, 620); rep.setColumnWidth(5, 320);
  }
  toast_('Sheets are ready.');
}

function rule_(range, text, color) {
  return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(color).setRanges([range]).build();
}

/* =========================================================
   Web app: receive bookings
   ========================================================= */
function doGet() {
  return json_({ ok: true, service: 'Vet On Care bookings' });
}

function doPost(e) {
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    return json_(saveBooking_(data, new Date()));
  } catch (err) {
    return json_({ ok: false, error: 'Bad request' });
  }
}

function saveBooking_(data, now) {
  if (data.website) return { ok: true };                    // honeypot: bots fill hidden fields

  var token = props_().getProperty('SERVER_TOKEN');
  var fromServer = !!token && data.token === token;
  var b = cleanBooking_(data, fromServer);
  if (b.error) return { ok: false, error: b.error };

  if (!fromServer && !rateOk_(b.phone)) return { ok: false, error: 'Too many requests, please try later' };

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sh = SpreadsheetApp.getActive().getSheetByName(BOOKINGS);
    if (!sh) { setup(); sh = SpreadsheetApp.getActive().getSheetByName(BOOKINGS); }
    var id = bookingId_(now);
    sh.appendRow([now, id, b.source, b.name, b.phone, b.pet, b.species, b.service, b.date, b.notes, 'New', '']);
    notify_(b, id);
    return { ok: true, id: id };
  } finally {
    lock.releaseLock();
  }
}

/** Validate, trim, cap length and neutralise spreadsheet formulas. Pure: unit-tested. */
function cleanBooking_(d, fromServer) {
  function s(v, max) {
    v = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
    return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;              // stop "=IMPORTXML(...)" style injection
  }
  var b = {
    name: s(d.name, LIMITS.name), phone: s(d.phone, LIMITS.phone), pet: s(d.pet, LIMITS.pet),
    species: s(d.species, LIMITS.species), service: s(d.service, LIMITS.service),
    date: s(d.date, LIMITS.date), notes: s(d.notes, LIMITS.notes),
    source: fromServer ? (s(d.source, LIMITS.source) || 'AI assistant') : 'Website'
  };
  if (b.date && !/^\d{4}-\d{2}-\d{2}$/.test(b.date) && !fromServer) b.date = '';
  if (b.name.replace(/^'/, '').length < 2) return { error: 'Name is required' };
  if (b.phone.replace(/\D/g, '').length < 7) return { error: 'Phone number is required' };
  return b;
}

function rateOk_(phone) {
  var cache = CacheService.getScriptCache();
  var keys = ['rl:all', 'rl:' + phone.replace(/\D/g, '')];
  var limits = [60, 5];                                       // per 10 minutes: all requests / one phone
  for (var i = 0; i < keys.length; i++) {
    var n = Number(cache.get(keys[i]) || 0) + 1;
    if (n > limits[i]) return false;
    cache.put(keys[i], String(n), 600);
  }
  return true;
}

function bookingId_(now) {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = '';
  for (var i = 0; i < 4; i++) r += chars.charAt(Math.floor(Math.random() * chars.length));
  return 'VOC-' + Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyMMdd') + '-' + r;
}

function notify_(b, id) {
  var to = props_().getProperty('NOTIFY_EMAIL');
  if (!to) return;
  try {
    MailApp.sendEmail(to, 'New booking ' + id + ': ' + b.pet + ' (' + b.species + ')',
      ['Source: ' + b.source, 'Owner: ' + b.name, 'Phone: ' + b.phone, 'Pet: ' + b.pet + ' (' + b.species + ')',
       'Reason: ' + b.service, 'Preferred date: ' + (b.date || 'flexible'), 'Notes: ' + (b.notes || '-'),
       '', 'Open the sheet: ' + SpreadsheetApp.getActive().getUrl()].join('\n'));
  } catch (err) { console.warn('notify failed: ' + err); }
}

/* =========================================================
   AI data analyst
   ========================================================= */
function readRows_() {
  var sh = SpreadsheetApp.getActive().getSheetByName(BOOKINGS);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues();
}

/** All numbers the AI sees are computed here, in code. Pure: unit-tested. */
function computeStats_(rows, now) {
  var DAY = 86400000;
  var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function inc(o, k) { k = String(k || 'Not given').replace(/^'/, ''); o[k] = (o[k] || 0) + 1; }
  function top(o, n) {
    return Object.keys(o).sort(function (a, b) { return o[b] - o[a] || (a < b ? -1 : 1); })
      .slice(0, n || 8).map(function (k) { return { value: k, count: o[k] }; });
  }
  function received(r) { var d = r[COL.received]; return d instanceof Date ? d : new Date(d); }
  function prefDate(r) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r[COL.date] || ''));
    return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  }

  var valid = rows.filter(function (r) { return !isNaN(received(r).getTime()); });
  var t = now.getTime();
  var recent = valid.filter(function (r) { return t - received(r).getTime() <= 90 * DAY; });
  var s = {
    generated_at: now.toISOString(),
    total_bookings_all_time: valid.length,
    last_7_days: 0, previous_7_days: 0, last_30_days: 0,
    weekly_counts_last_8_weeks_oldest_first: [0, 0, 0, 0, 0, 0, 0, 0],
    window_for_breakdowns: 'last 90 days (' + recent.length + ' bookings)',
    by_source: {}, by_type_of_pet: {}, by_reason: {}, by_preferred_weekday: {},
    by_hour_request_received: {}, by_status: {},
    repeat_owners: 0, median_days_between_request_and_preferred_date: null
  };
  valid.forEach(function (r) {
    var age = (t - received(r).getTime()) / DAY;
    if (age <= 7) s.last_7_days++; else if (age <= 14) s.previous_7_days++;
    if (age <= 30) s.last_30_days++;
    var w = Math.floor(age / 7);
    if (w >= 0 && w < 8) s.weekly_counts_last_8_weeks_oldest_first[7 - w]++;
  });
  var bySource = {}, bySpecies = {}, byReason = {}, byWeekday = {}, byHour = {}, byStatus = {}, phones = {}, leads = [];
  recent.forEach(function (r) {
    inc(bySource, r[COL.source]); inc(bySpecies, r[COL.species]); inc(byReason, r[COL.reason]);
    inc(byStatus, r[COL.status] || 'New');
    var h = received(r).getHours(); inc(byHour, (h < 10 ? '0' : '') + h + ':00');
    var p = prefDate(r);
    if (p) {
      inc(byWeekday, days[p.getUTCDay()]);
      var rd = received(r), recUtc = Date.UTC(rd.getFullYear(), rd.getMonth(), rd.getDate());
      var lead = Math.round((p.getTime() - recUtc) / DAY);
      if (lead >= 0 && lead < 120) leads.push(lead);
    }
    var ph = String(r[COL.phone] || '').replace(/\D/g, '');
    if (ph) phones[ph] = (phones[ph] || 0) + 1;
  });
  s.by_source = top(bySource); s.by_type_of_pet = top(bySpecies); s.by_reason = top(byReason, 10);
  s.by_preferred_weekday = top(byWeekday, 7); s.by_hour_request_received = top(byHour, 6); s.by_status = top(byStatus, 5);
  s.repeat_owners = Object.keys(phones).filter(function (k) { return phones[k] > 1; }).length;
  if (leads.length) {
    leads.sort(function (a, b) { return a - b; });
    var m = Math.floor(leads.length / 2);
    s.median_days_between_request_and_preferred_date = leads.length % 2 ? leads[m] : (leads[m - 1] + leads[m]) / 2;
  }
  var done = byStatus['Completed'] || 0, noShow = byStatus['No-show'] || 0, cancelled = byStatus['Cancelled'] || 0;
  s.no_show_rate_percent = done + noShow ? Math.round(100 * noShow / (done + noShow)) : null;
  s.cancellation_rate_percent = recent.length ? Math.round(100 * cancelled / recent.length) : null;
  s.still_marked_new = byStatus['New'] || 0;
  return s;
}

/** Anonymous rows for questions: no names, phone numbers or notes. */
function anonymousRows_(rows, limit) {
  return rows.slice(-(limit || 300)).map(function (r) {
    var d = r[COL.received] instanceof Date ? r[COL.received] : new Date(r[COL.received]);
    return [isNaN(d) ? '' : d.toISOString().slice(0, 16), String(r[COL.source]), String(r[COL.species]),
            String(r[COL.reason]), String(r[COL.date]), String(r[COL.status] || 'New')].join(' | ');
  });
}

var ANALYST_SYSTEM =
  'You are the data analyst for Vet On Care Animal Clinic & Surgery, a veterinary clinic in Malaysia. ' +
  'You receive booking statistics that were computed by code from the clinic\'s booking sheet.\n' +
  'Rules:\n' +
  '- Use ONLY the numbers given. Never invent, estimate or extrapolate numbers that are not in the data.\n' +
  '- If there are fewer than 20 bookings in the window, say clearly that patterns are not reliable yet.\n' +
  '- Be practical: the reader is a busy clinic owner, not an analyst.\n' +
  '- Write plain text (no markdown tables, no # headings); simple dashes for lists are fine.\n' +
  '- Do not give medical advice.';

function runAnalysis() { return analyse_(true); }
function weeklyReport() { return analyse_(false); }

function analyse_(interactive) {
  var stats = computeStats_(readRows_(), new Date());
  var lang = props_().getProperty('REPORT_LANGUAGE') || 'English';
  var text = callClaude_(ANALYST_SYSTEM,
    'Write this week\'s booking report in ' + lang + ', under 400 words, with these parts:\n' +
    '1. Summary (3 short points)\n2. Compared with the previous week\n' +
    '3. Patterns (busiest days and hours, most common reasons, types of pet, sources)\n' +
    '4. Three concrete actions for the clinic this week\n5. Data notes (anything missing or odd, e.g. bookings still marked New)\n\n' +
    'STATISTICS (JSON):\n' + JSON.stringify(stats, null, 2));
  saveReport_('Weekly report', '', text, stats);
  var to = props_().getProperty('REPORT_EMAIL') || Session.getEffectiveUser().getEmail();
  if (to) {
    MailApp.sendEmail(to, 'Vet On Care: AI booking report ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'd MMM yyyy'),
      text + '\n\nOpen the sheet: ' + SpreadsheetApp.getActive().getUrl());
  }
  if (interactive) {
    SpreadsheetApp.getUi().alert('AI booking report', text + (to ? '\n\n(Also emailed to ' + to + ')' : ''), SpreadsheetApp.getUi().ButtonSet.OK);
  }
  return text;
}

function askAnalyst() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Ask the AI analyst',
    'Ask anything about your bookings, e.g. "Which day should we add an extra vet?" or "How many cat vaccinations last month?"',
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return;
  var q = r.getResponseText().trim().slice(0, 500);
  var rows = readRows_();
  var stats = computeStats_(rows, new Date());
  var answer = callClaude_(ANALYST_SYSTEM + '\n- Answer the question directly first, in the language it was asked in. Keep it under 200 words.\n' +
      '- When counting from the rows, count carefully and say which rows/time period you used.',
    'QUESTION: ' + q + '\n\nSTATISTICS (JSON):\n' + JSON.stringify(stats) +
    '\n\nANONYMOUS BOOKING ROWS (received at UTC | source | type of pet | reason | preferred date | status), up to the latest 300:\n' +
    anonymousRows_(rows, 300).join('\n'));
  saveReport_('Question', q, answer, stats);
  ui.alert('AI analyst', answer, ui.ButtonSet.OK);
}

function installWeeklyReport() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'weeklyReport') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('weeklyReport').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  toast_('Weekly AI report scheduled: every Monday around 8am.');
}

function saveReport_(type, question, text, stats) {
  var ss = SpreadsheetApp.getActive();
  var rep = ss.getSheetByName(REPORTS);
  if (!rep) { setup(); rep = ss.getSheetByName(REPORTS); }
  rep.insertRowAfter(1);                                     // newest first
  rep.getRange(2, 1, 1, 5).setValues([[new Date(), type, question, text, JSON.stringify(stats)]])
    .setWrap(true).setVerticalAlignment('top');
}

/* =========================================================
   Claude API (raw HTTP: Apps Script has no official SDK)
   ========================================================= */
function callClaude_(system, user) {
  var p = props_();
  var key = p.getProperty('ANTHROPIC_API_KEY');
  if (!key) throw new Error('Add ANTHROPIC_API_KEY in Extensions → Apps Script → Project Settings → Script properties.');
  var model = p.getProperty('CLAUDE_MODEL') || 'claude-opus-5-5';
  var body = {
    model: model,
    max_tokens: 8000,                       // report-length output: Apps Script stops a web request after ~60s
    output_config: { effort: 'medium' },
    system: system,
    messages: [{ role: 'user', content: user }]
  };
  var headers = { 'x-api-key': key, 'anthropic-version': '2026-10-21' };
  if (MODELS_WITH_FALLBACK.indexOf(model) >= 0) {
    body.fallbacks = 'default';             // if a request is declined, the API retries it on a fallback model
    headers['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  }
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', headers: headers,
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  var out;
  try { out = JSON.parse(res.getContentText()); } catch (e) { out = {}; }
  if (res.getResponseCode() !== 200) {
    throw new Error('Claude API error ' + res.getResponseCode() + ': ' + ((out.error && out.error.message) || res.getContentText().slice(0, 200)));
  }
  if (out.stop_reason === 'refusal') throw new Error('The AI declined this request. Try rephrasing the question.');
  var text = (out.content || []).filter(function (b) { return b.type === 'text'; })
    .map(function (b) { return b.text; }).join('\n').trim();
  if (!text) throw new Error('The AI returned an empty answer (stop reason: ' + out.stop_reason + ').');
  return text;
}

/* =========================================================
   Helpers
   ========================================================= */
function props_() { return PropertiesService.getScriptProperties(); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function toast_(msg) {
  try { SpreadsheetApp.getActive().toast(msg, 'Vet On Care AI', 5); } catch (e) { /* no UI */ }
}
