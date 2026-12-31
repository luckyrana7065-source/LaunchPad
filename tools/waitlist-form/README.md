# Waitlist form

`Code.gs` is a Google Apps Script that creates the **Join the Aspirole waitlist** Google Form and sends its responses to the waitlist spreadsheet in Google Drive (still named **NaukriSwitch Waitlist** there; rename it in Drive if you like, the script finds it by its ID). A form made before the rename keeps its old title until you edit it in Google Forms.

The form asks for three things:

| Question | Type | Required |
|---|---|---|
| Full name | Short answer | Yes |
| Email address | Short answer, must be a valid email | Yes |
| Beta customer | One checkbox: "Yes, make me a beta customer" | No |

Respondents don't need a Google account.

The form's link is https://forms.gle/ktTN37K6RAmbeGSV8. The website's **Join the waitlist** button, in the download section of naukriswitch.com, opens it (`waitlistUrl` in `web/src/lib/site.ts`).

## Spreadsheet

| Tab | What it holds |
|---|---|
| Waitlist | One row per sign-up: timestamp, name, email, and the beta choice. The form writes it. |
| Beta customers | Everyone who ticked the beta box, newest first. |
| Summary | Sign-ups, unique emails, sign-ups in the last 7 days, beta opt-ins and their share, the latest sign-up, and the form's links. |

The Summary and Beta customers tabs read from the tab named `Waitlist`, so don't rename it.

## Run it once

1. Open [script.google.com](https://script.google.com) and click **New project**.
2. Replace the code in the editor with `Code.gs` and click **Save**.
3. Choose `createWaitlistForm` in the function menu and click **Run**.
4. Allow access when Google asks. On "Google hasn't verified this app", click **Advanced**, then **Go to Untitled project**.
5. The execution log prints the link to share. It's also on the Summary tab, next to **Form link to share**.

Running it again doesn't make a second form. It only tidies the Waitlist tab, rewrites the Summary formulas and prints the links again.

To use a different spreadsheet, change `SPREADSHEET_ID` at the top of `Code.gs`. That spreadsheet needs tabs named `Summary` and `Beta customers` (see above).
