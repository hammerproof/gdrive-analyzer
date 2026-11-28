/**
 * Drive Sharing Audit (read-only)
 * -------------------------------
 * Lists every file/folder YOU OWN that is shared, who has access, and flags
 * risky sharing (public links, whole domain, external people).
 *
 * Needs only: drive.readonly + this spreadsheet. It cannot change your Drive.
 * Nothing leaves your Google account.
 *
 * Requires the "Drive API" advanced service (v3). See appsscript.json / README.
 */

var SHEET_PERMS = 'Permissions';
var SHEET_SUMMARY = 'Summary';
var TIME_BUDGET_MS = 4.5 * 60 * 1000;   // stay under Google's ~6 min limit per run
var PAGE_SIZE = 100;
var STATE_KEY = 'scan_state';

var HEADERS = ['File / folder', 'Kind', 'Shared with', 'Role', 'Risk',
               'Inherited from folder', 'Open', 'Last modified'];
var COL = { NAME: 1, KIND: 2, WHO: 3, ROLE: 4, RISK: 5, INHERITED: 6, LINK: 7, MODIFIED: 8 };

var RISK_ANYONE = 'HIGH: anyone with link';
var RISK_DOMAIN = 'MEDIUM: whole domain';
var RISK_EXTERNAL = 'MEDIUM: external person';
var RISK_LOW = 'low';

var PERM_FIELDS = 'id,type,role,emailAddress,domain,displayName,deleted,' +
                  'allowFileDiscovery,permissionDetails(inherited)';

// ---------- Menu ----------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Drive Audit')
    .addItem('Scan my Drive', 'startScan')
    .addItem('Continue interrupted scan', 'continueScan')
    .addToUi();
}

// ---------- Scan ----------
function startScan() {
  var ui = SpreadsheetApp.getUi();
  var answer = ui.alert('Scan my Drive',
    'This replaces the "' + SHEET_PERMS + '" and "' + SHEET_SUMMARY + '" tabs with a fresh scan of ' +
    'all files you own. Continue?', ui.ButtonSet.YES_NO);
  if (answer !== ui.Button.YES) return;

  var sheet = getSheet_(SHEET_PERMS);
  sheet.clear();
  if (sheet.getFilter()) sheet.getFilter().remove();
  sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
    .setFontWeight('bold').setBackground('#202124').setFontColor('#ffffff');
  sheet.setFrozenRows(1);
  sheet.setColumnWidth(COL.NAME, 320);
  sheet.setColumnWidth(COL.WHO, 260);
  sheet.setColumnWidth(COL.RISK, 190);
  sheet.setColumnWidth(COL.INHERITED, 150);
  var riskRange = sheet.getRange(2, COL.RISK, sheet.getMaxRows() - 1, 1);
  sheet.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith('HIGH')
      .setBackground('#f4c7c3').setFontColor('#a50e0e').setRanges([riskRange]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith('MEDIUM')
      .setBackground('#fce8b2').setFontColor('#7a4a00').setRanges([riskRange]).build()
  ]);

  saveState_({ pageToken: null, files: 0, shared: 0, perms: 0 });
  toast_('Scan started. Keep this tab open until it finishes.');
  runScan_();
}

function continueScan() {
  if (!loadState_()) return toast_('No scan in progress. Use "Scan my Drive".');
  runScan_();
}

function runScan_() {
  var start = Date.now();
  var state = loadState_();
  var sheet = getSheet_(SHEET_PERMS);
  var myDomain = domainOf_(Drive.About.get({ fields: 'user(emailAddress)' }).user.emailAddress);

  while (true) {
    var res;
    try {
      res = Drive.Files.list({
        q: "'me' in owners and trashed=false",
        corpora: 'user',
        pageSize: PAGE_SIZE,
        pageToken: state.pageToken || undefined,
        fields: 'nextPageToken,files(id,name,mimeType,shared,webViewLink,modifiedTime,' +
                'permissions(' + PERM_FIELDS + '))'
      });
    } catch (e) {
      saveState_(state);
      return toast_('Scan paused by an error (' + e.message + '). Wait a minute, then use ' +
                    '"Continue interrupted scan".');
    }

    var rows = [];
    (res.files || []).forEach(function (f) {
      state.files++;
      if (!f.shared) return;
      state.shared++;
      (f.permissions || listAllPermissions_(f.id)).forEach(function (p) {
        if (p.role === 'owner' || p.deleted) return;
        rows.push(buildRow_(f, p, myDomain));
        state.perms++;
      });
    });
    if (rows.length) {
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, HEADERS.length).setValues(rows);
    }

    state.pageToken = res.nextPageToken || null;
    saveState_(state);
    if (!state.pageToken) break;

    toast_('Scanned ' + state.files + ' files, found ' + state.shared + ' shared so far...');
    SpreadsheetApp.flush();

    if (Date.now() - start > TIME_BUDGET_MS) {
      var ui = SpreadsheetApp.getUi();
      ui.alert('Scan paused',
        'Scanned ' + state.files + ' files so far (Google limits each run to about 6 minutes).\n\n' +
        'Click Drive Audit → Continue interrupted scan to carry on.', ui.ButtonSet.OK);
      return;
    }
  }

  PropertiesService.getUserProperties().deleteProperty(STATE_KEY);
  var last = sheet.getLastRow();
  if (last > 1) sheet.getRange(1, 1, last, HEADERS.length).createFilter();
  buildSummary_(state);
  toast_('Scan complete: ' + state.shared + ' shared items, ' + state.perms + ' permissions.');
}

function buildRow_(f, p, myDomain) {
  var who;
  if (p.type === 'anyone') who = 'Anyone with the link' + (p.allowFileDiscovery ? ' (findable on web)' : '');
  else if (p.type === 'domain') who = 'Everyone at ' + p.domain;
  else who = (p.displayName ? p.displayName + ' ' : '') + '<' + (p.emailAddress || 'unknown') + '>';

  var risk = RISK_LOW;
  if (p.type === 'anyone') risk = RISK_ANYONE;
  else if (p.type === 'domain') risk = RISK_DOMAIN;
  else if (p.emailAddress && !isConsumerDomain_(myDomain) && domainOf_(p.emailAddress) !== myDomain) {
    risk = RISK_EXTERNAL;
  }

  var inherited = (p.permissionDetails || []).some(function (d) { return d.inherited; });
  return [
    f.name,
    f.mimeType === 'application/vnd.google-apps.folder' ? 'Folder' : 'File',
    who,
    p.role,
    risk,
    inherited ? 'yes' : '',
    f.webViewLink || '',
    f.modifiedTime ? f.modifiedTime.substring(0, 10) : ''
  ];
}

function listAllPermissions_(fileId) {
  var all = [], token;
  do {
    try {
      var r = Drive.Permissions.list(fileId, {
        fields: 'nextPageToken,permissions(' + PERM_FIELDS + ')',
        pageSize: 100,
        pageToken: token,
        supportsAllDrives: true
      });
      all = all.concat(r.permissions || []);
      token = r.nextPageToken;
    } catch (e) {
      return all;
    }
  } while (token);
  return all;
}

// ---------- Summary ----------
function buildSummary_(state) {
  var perms = getSheet_(SHEET_PERMS);
  var summary = getSheet_(SHEET_SUMMARY);
  summary.clear();

  var last = perms.getLastRow();
  var data = last > 1 ? perms.getRange(2, 1, last - 1, HEADERS.length).getValues() : [];
  var byRisk = {}, byWho = {};
  data.forEach(function (r) {
    byRisk[r[COL.RISK - 1]] = (byRisk[r[COL.RISK - 1]] || 0) + 1;
    byWho[r[COL.WHO - 1]] = (byWho[r[COL.WHO - 1]] || 0) + 1;
  });

  var out = [
    ['Drive sharing audit', ''],
    ['Scanned', new Date()],
    ['Files & folders you own', state.files],
    ['...of which shared', state.shared],
    ['Total permissions (excluding you)', state.perms],
    ['', ''],
    ['Permissions by risk', 'Count']
  ];
  [RISK_ANYONE, RISK_DOMAIN, RISK_EXTERNAL, RISK_LOW].forEach(function (k) {
    out.push([k, byRisk[k] || 0]);
  });
  out.push(['', ''], ['Top 25 people by number of items shared', 'Items']);
  Object.keys(byWho)
    .sort(function (a, b) { return byWho[b] - byWho[a]; })
    .slice(0, 25)
    .forEach(function (k) { out.push([k, byWho[k]]); });

  summary.getRange(1, 1, out.length, 2).setValues(out);
  summary.getRange(1, 1).setFontSize(16).setFontWeight('bold');
  summary.getRange(7, 1, 1, 2).setFontWeight('bold');
  summary.getRange(13, 1, 1, 2).setFontWeight('bold');
  summary.getRange(2, 2).setNumberFormat('yyyy-mm-dd hh:mm');
  summary.setColumnWidth(1, 380);
  summary.getRange(1, 2, out.length, 1).setHorizontalAlignment('left');
}

// ---------- Utilities ----------
function getSheet_(name) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function toast_(msg) {
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, 'Drive Audit', 10); } catch (e) {}
  console.log(msg);
}

function domainOf_(email) {
  var i = String(email || '').lastIndexOf('@');
  return i < 0 ? '' : email.substring(i + 1).toLowerCase();
}

function isConsumerDomain_(domain) {
  return domain === 'gmail.com' || domain === 'googlemail.com';
}

function loadState_() {
  var s = PropertiesService.getUserProperties().getProperty(STATE_KEY);
  return s ? JSON.parse(s) : null;
}

function saveState_(state) {
  PropertiesService.getUserProperties().setProperty(STATE_KEY, JSON.stringify(state));
}
