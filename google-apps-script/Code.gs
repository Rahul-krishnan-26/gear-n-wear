/**
 * GEAR n WEAR — Google Apps Script Email Relay
 * ---------------------------------------------
 * Deploy this script as a Web App in Google Apps Script (script.google.com)
 * to send transactional & notification emails from your Gmail / Google Workspace account.
 *
 * Setup:
 * 1. Go to https://script.google.com -> New project
 * 2. Paste this entire file into Code.gs and save.
 * 3. (Required) Project Settings -> Script Properties -> Add:
 *      Property: EMAIL_SECRET   Value: <your-random-secret>
 * 4. Click Deploy -> New deployment -> Type: Web app
 *      Execute as: Me
 *      Who has access: Anyone
 * 5. Copy the Web App URL (ends in /exec) into your store's .env as GOOGLE_SCRIPT_URL
 *    or paste it in Admin -> Ops -> Google Apps Script Email.
 */

function jsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: "GEAR n WEAR Email Relay",
    timestamp: new Date().toISOString(),
  });
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : "{}";
    var data = JSON.parse(raw);

    var expectedSecret = PropertiesService.getScriptProperties().getProperty("EMAIL_SECRET") || "";
    if (!expectedSecret) {
      return jsonResponse({ ok: false, error: "EMAIL_SECRET is missing" });
    }
    if (typeof data.secret !== "string" || data.secret !== expectedSecret) {
      return jsonResponse({ ok: false, error: "Unauthorized: invalid secret" });
    }

    var to = String(data.to || "").trim();
    var subject = String(data.subject || "GEAR n WEAR").trim();
    var body = String(data.body || "");
    var htmlBody = data.htmlBody ? String(data.htmlBody) : "";
    var fromName = String(data.fromName || "GEAR n WEAR").trim();
    var replyTo = data.replyTo ? String(data.replyTo).trim() : "";

    if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(to)) {
      return jsonResponse({ ok: false, error: "Invalid recipient email" });
    }

    var options = {
      name: fromName,
    };
    if (htmlBody) options.htmlBody = htmlBody;
    if (replyTo) options.replyTo = replyTo;

    MailApp.sendEmail(to, subject, body || " ", options);

    return jsonResponse({
      ok: true,
      to: to,
      subject: subject,
      remainingDailyQuota: MailApp.getRemainingDailyQuota(),
      sentAt: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}
