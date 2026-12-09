# Bookings sheet + AI data analyst (Google Sheets)

Every booking from the website form, and from the AI assistant on WhatsApp
or website chat once it is live, lands as a new row in a Google Sheet. The
same sheet has a **Vet On Care AI** menu that analyses the bookings with
Claude and can email a report every Monday.

**Privacy:** the AI only receives counts and anonymous rows (dates, type of
pet, reason, status). Owners' names, phone numbers and notes never leave
the sheet.

## 1. Create the sheet (5 minutes)

1. Create a new Google Sheet, e.g. "Vet On Care Bookings".
2. **Extensions → Apps Script**. Delete the sample code and paste all of
   [`Code.gs`](Code.gs). Click **Save**.
3. Optional but recommended: **Project Settings (⚙) → tick "Show
   appsscript.json"**, then open `appsscript.json` in the editor and replace
   it with [`appsscript.json`](appsscript.json). This sets Malaysia's time
   zone and asks Google for only the permissions the script needs.
4. Reload the sheet. A **Vet On Care AI** menu appears. Click
   **Vet On Care AI → Set up sheets** and approve the permissions. (Google
   shows "unverified app" because you wrote it yourself: **Advanced → Go to
   project**.)

## 2. Connect the website form

1. In Apps Script: **Deploy → New deployment → ⚙ → Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
2. **Deploy**, then copy the **Web app URL** (ends in `/exec`).
3. In the website repo, open `assets/js/config.js` and paste it:
   `bookingSheetUrl: "https://script.google.com/macros/s/…/exec",`
   Commit; the live site updates in about a minute.
4. Test: send a booking from the website. A new row appears with Status
   **New**. The front desk changes the Status (Confirmed / Completed /
   Cancelled / No-show) as they work. The analyst uses those statuses.

When you change `Code.gs` later: **Deploy → Manage deployments → ✏ →
Version: New version → Deploy**. The URL stays the same.

## 3. Turn on the AI analyst

1. Get a Claude API key at console.anthropic.com (API Keys, with some credit).
2. Apps Script → **Project Settings → Script properties → Add**:

| Property | Value |
|---|---|
| `ANTHROPIC_API_KEY` | your key (`sk-ant-…`) |
| `REPORT_EMAIL` | optional: where reports go (default: your Google account) |
| `NOTIFY_EMAIL` | optional: gets an email for every new booking |
| `REPORT_LANGUAGE` | optional: e.g. `Bahasa Melayu` (default English) |
| `CLAUDE_MODEL` | optional: default `claude-opus-5-5` |
| `SERVER_TOKEN` | optional: a long random secret, also set as `SHEET_TOKEN` on the AI assistant server |

3. In the sheet: **Vet On Care AI → Run AI analysis now**. The report opens,
   is saved to the **AI Reports** tab (with the exact numbers it used) and
   is emailed to you.
4. **Vet On Care AI → Email the AI report every Monday** for a weekly report.
5. **Vet On Care AI → Ask the AI analyst…** for questions like "Which day is
   busiest for cat vaccinations?" or "Berapa no-show bulan ini?".

All numbers (totals, week-on-week change, busiest days and hours, common
reasons, types of pet, no-show and cancellation rates, repeat owners) are
calculated by the script; the AI explains them and suggests actions. With
fewer than about 20 bookings it will say the patterns aren't reliable yet.

## 4. Connect the AI assistant (when it is live)

On the AI assistant server (see `profiles/vetoncare/SETUP.md` in the
`ai-agent-nabil` repo), set:

```
BOOKING_SHEET_URL=https://script.google.com/macros/s/…/exec
SHEET_TOKEN=the same value as SERVER_TOKEN above
```

Bookings the AI collects then appear with Source **WhatsApp AI** or
**Website chat AI**.

## Built-in protection

- A hidden field catches most spam bots.
- At most 5 requests per phone number and 60 in total per 10 minutes.
- Text that would run as a spreadsheet formula (`=`, `+`, `-`, `@`) is stored as plain text.

## Tests

```bash
node --test apps-script/test/code.test.js
```
