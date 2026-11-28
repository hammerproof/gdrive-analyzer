# Drive Sharing Audit (Google Apps Script)

Google Drive can't show you everything you've shared in one place. This Google Sheets script scans every file and folder **you own** and lists who can access it, so you can review and clean up sharing, for both private Gmail and Google Workspace accounts.

- **Read-only.** It can't change or delete anything in your Drive.
- **Private.** It runs inside your own Google account. Nothing is sent anywhere else.
- **Flags risk.** Public links, whole-domain sharing and external people are highlighted.

![Permissions tab with risky rows highlighted](screenshots/permissions_results_2.png)

## Quick start (about 2 minutes)

### 1. Make your own copy of the template

**[Click here to copy the template](https://docs.google.com/spreadsheets/d/1coaMEP7zAeIUEpA0PZSX1Lw37B6Zd_Ra965fHqauLEA/copy)**, then click **Make a copy**. The script comes with it. Use **View Apps Script file** if you want to read the code first.

![Copy document page](screenshots/template_copy_via_copy_link.png)

<details>
<summary>Prefer to copy from inside the template?</summary>

Open the [template](https://docs.google.com/spreadsheets/d/1coaMEP7zAeIUEpA0PZSX1Lw37B6Zd_Ra965fHqauLEA/edit) (view only) and choose **File → Make a copy**.

![File menu](screenshots/template_file_menu.png)

![Make a copy](screenshots/template_make_copy.png)

Google warns that the Apps Script file is copied too. Click **Drive Audit** under "Attached Apps Script file" to read the code first, then confirm.

<img src="screenshots/template_make_copy_confirm.png" alt="Copy document dialog" width="320">

</details>

### 2. Run the scan

In your copy, open the **Drive Audit** menu and click **Scan my Drive**.

![Drive Audit menu, Scan my Drive](screenshots/drive_audit_scan.png)

### 3. Approve the permissions (first run only)

Google asks for authorization. Click **OK**.

![Authorization required](screenshots/drive_audit_scan_authorize.png)

You'll then see **"Google hasn't verified this app"**. That's expected: it's an individual's script that hasn't been through Google's paid app review. Click **Advanced**, then **Go to Drive Audit (unsafe)**.

![Google hasn't verified this app](screenshots/drive_audit_scan_authorize_google_verification_accept.png)

The script asks for three permissions, and only these:

| Google's wording | Why it's needed |
|---|---|
| See and download all your Google Drive files | Read files and their sharing settings (`drive.readonly`) |
| View and manage spreadsheets that this application has been installed in | Write the report into this one sheet (`spreadsheets.currentonly`) |
| Display and run third-party web content in prompts and sidebars | The "Drive Audit" menu and dialogs (`script.container.ui`) |

<img src="screenshots/drive_audit_scan_permissions_accept.png" alt="Permissions requested" width="360">

Tick the boxes and click **Continue**. You can remove the access any time at <https://myaccount.google.com/permissions>.

### 4. Review the results

The scan fills two tabs.

**Permissions**: one row per person or link per file. Red rows are "anyone with the link", yellow rows are the whole domain or external people. Filter by risk, person or role, and use the **Open** column to jump to a file and fix its sharing in Drive.

![Permissions tab](screenshots/permissions_results_1.png)

**Summary**: totals, counts by risk, and the top 25 people you've shared with.

<img src="screenshots/summary_results.png" alt="Summary tab" width="420">

On a very large Drive the scan pauses (Google limits each run to about 6 minutes). Click **Drive Audit → Continue interrupted scan** to carry on where it stopped.

## Manual install (instead of the template)

1. Create a new Google Sheet (sheets.new).
2. Open **Extensions → Apps Script**.

   ![Extensions menu, Apps Script](screenshots/apps_script_navigation.png)

3. In the editor's **Code** view, replace the contents of `Code.gs` with [`Code.gs`](Code.gs) from this repo.

   ![Apps Script editor with Code.gs](screenshots/apps_script_code_review.png)

4. Click the gear icon (**Project Settings**) and tick **"Show appsscript.json manifest file in editor"**. Open `appsscript.json` and replace its contents with [`appsscript.json`](appsscript.json). Save (Ctrl+S). This sets the three read-only permissions and enables the Drive API v3 service.
5. Reload the Sheet and continue from step 2 above.

## Risk levels

| Risk | Meaning |
|---|---|
| `HIGH: anyone with link` | Anyone who has the link can open it |
| `MEDIUM: whole domain` | Everyone in your Workspace organization |
| `MEDIUM: external person` | A named person outside your Workspace domain (not applied to gmail.com owners) |
| `low` | Specific people |

## Good to know

- **Inherited from folder = yes** means the access comes from a parent folder. Change it on that folder.
- **Private + corporate accounts:** make a copy of the sheet in each account and scan in each.
- Only files you **own** are scanned. Shared Drives and files others shared with you are not included.
- A Workspace admin may block unverified scripts. If so, ask them to allow it.
- Still asked for full Drive access? The manifest isn't applied. Check that `appsscript.json` is saved with the `oauthScopes` from this repo, then remove the old approval at <https://myaccount.google.com/permissions> and run again.
- "Anyone with the link" isn't always wrong, but it should be a choice.

## License

Apache License 2.0. See [LICENSE](LICENSE).
