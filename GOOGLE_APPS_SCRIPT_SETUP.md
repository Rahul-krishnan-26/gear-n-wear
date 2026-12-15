# Google Apps Script Email Integration — GEAR n WEAR

Send order confirmations, shipping updates, welcome emails, B2B enquiry alerts, and daily ops digests directly from your Gmail / Google Workspace account using Google Apps Script (no third-party SMTP or paid email API required).

## 1. Deploy the Google Apps Script Web App
1. Open [script.google.com](https://script.google.com) and click **New project**.
2. Replace the contents of `Code.gs` with the code from `google-apps-script/Code.gs` in this project.
3. **Required:** Open **Project Settings** (gear icon) → **Script Properties** → **Add script property**:
   - **Property**: `EMAIL_SECRET`
   - **Value**: a long, randomly generated secret. Do not copy an example secret.
4. Click **Deploy** → **New deployment**.
5. Select type **Web app**:
   - **Description**: `GEAR n WEAR Email Relay`
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
6. Click **Deploy**, authorize the Gmail/MailApp permissions when prompted, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).

## 2. Connect to Your Storefront
You can connect the Web App URL in **either** of two ways:

### Option A: Environment Variables (`.env`)
```env
GOOGLE_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec
GOOGLE_SCRIPT_SECRET=YOUR_PRIVATE_RANDOM_SECRET
```

### Option B: Admin Dashboard (No Restart Needed)
1. Log in to `/admin` → **Ops** tab.
2. Under **Google Apps Script Email**, paste your Web App URL and the matching secret, then click **Save**.
3. Enter your email address and click **Send test email** to verify delivery.

## 3. Quota & Notes
- Check [Google’s Apps Script quotas](https://developers.google.com/apps-script/guides/services/quotas) for your account. Messages remain queued until a delivery provider is configured. Use **Operations → Send queued now** or a scheduler with `CRON_SECRET`.
- Whenever you edit `Code.gs`, create a **New deployment** (or manage deployments → New version) so the `/exec` URL serves the updated script.

## Troubleshooting

- **403 or unexpected response:** Use the deployed `/exec` URL, not `/dev` or the code editor. Verify deployment access and that the script owner authorized MailApp.
- **EMAIL_SECRET is missing:** Add `EMAIL_SECRET` under Script Properties and match it in `GOOGLE_SCRIPT_SECRET` or the admin form. Refresh the deployed code if you replaced `Code.gs`.
- **The shared secret was rejected:** Confirm both values match exactly. If the hosting environment sets `GOOGLE_SCRIPT_URL`, it takes precedence over saved admin settings.
