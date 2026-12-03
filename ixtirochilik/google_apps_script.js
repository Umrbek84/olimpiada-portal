/**
 * "Ixtiroçilikka qadam" tanlovi - Google Sheets backend (v2, himoyalangan)
 * PIN kodlar faqat "Hakamlar" varağida (D ustun) saqlanadi, kodda yözilmaydi.
 */
var LIMITS = [10, 25, 25, 20, 20];

function findByPin(pin) {
  pin = String(pin || "").trim();
  if (!pin) return null;
  var rows = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Hakamlar").getDataRange().getValues();
  for (var r = 1; r < rows.length; r++) {
    if (String(rows[r][3]).trim() === pin) {
      var admin = String(rows[r][0]).trim().toUpperCase() === "ADMIN";
      return { admin: admin, id: admin ? null : Number(rows[r][0]), role: String(rows[r][1]),
               name: String(rows[r][2]) || String(rows[r][1]) };
    }
  }
  return null;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = p.action || "get_data";

  if (action === "verify_pin") {
    var j = findByPin(p.pin);
    return j ? jsonResponse({ valid: true, judge: { id: j.id, role: j.role, name: j.name } })
             : jsonResponse({ valid: false, message: "PIN-kod topilmadi" });
  }

  if (action === "verify_admin_pin") {
    var a = findByPin(p.pin);
    return jsonResponse({ valid: !!(a && a.admin) });
  }

  if (action === "get_data") {
    var data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Baholar").getDataRange().getValues();
    var evaluations = {};
    for (var i = 1; i < data.length; i++) {
      var pId = Number(data[i][0]), jId = Number(data[i][2]);
      var c = data[i].slice(3, 8);
      if (!evaluations[pId]) evaluations[pId] = {};
      if (c.some(function (v) { return v !== ""; })) {
        var ev = { total: 0 };
        c.forEach(function (v, k) {
          ev["c" + (k + 1)] = v === "" ? null : Number(v);
          ev.total += Number(v) || 0;
        });
        evaluations[pId][jId] = ev;
      }
    }
    return jsonResponse({ status: "success", v: 2, evaluations: evaluations, updatedAt: new Date().toISOString() });
  }

  return jsonResponse({ status: "unknown_action" });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var d = JSON.parse(e.postData.contents);
    var pId = Number(d.projectId), jId = Number(d.judgeId), sc = d.scores || {};

    var judge = findByPin(d.pin);
    if (!judge || judge.admin || judge.id !== jId) return fail("PIN-kod mos emas");

    var values = [];
    for (var k = 0; k < 5; k++) {
      var raw = sc["c" + (k + 1)];
      var n = Number(raw);
      if (raw === null || raw === undefined || raw === "" || !(n >= 0 && n <= LIMITS[k])) return fail("Ball xato");
      values.push(n);
    }

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Baholar");
    var data = sheet.getDataRange().getValues();
    for (var r = 1; r < data.length; r++) {
      if (Number(data[r][0]) === pId && Number(data[r][2]) === jId) {
        var filled = data[r].slice(3, 8).every(function (v) { return v !== ""; });
        var admin = findByPin(d.adminPin);
        if (filled && !(admin && admin.admin)) return fail("Baho qulflangan");
        sheet.getRange(r + 1, 4, 1, 5).setValues([values]);
        SpreadsheetApp.flush();
        return jsonResponse({ status: "success" });
      }
    }
    return fail("Qator topilmadi");
  } catch (err) {
    return fail(err.toString());
  } finally {
    lock.releaseLock();
  }
}

function fail(message) {
  return jsonResponse({ status: "error", message: message });
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
