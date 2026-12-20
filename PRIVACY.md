# Privacy and permissions

Callnote Local has no backend, telemetry or external scripts. Direct cloud upload is optional. The default manual mode sends no recordings to a provider unless you click upload. Independently configured synced directories may still sync.

- **Dropbox and Microsoft** use Chrome Identity web authentication with PKCE. The extension includes a public Dropbox app key and a public Microsoft application ID. Custom client IDs are saved in the Chrome profile. The recorder keeps access tokens in memory. Dropbox requests files.content.write with an App Folder registration. Personal OneDrive requests Files.ReadWrite.AppFolder. If activated, file names and bytes go directly to the selected service via its API and upload hosts. Sensitive upload session identifiers and offsets are stored locally for resumption. Removing the local recording clears its transfer records. Revoke account permissions in the respective provider settings.
- **iCloud Drive** opens the Apple website and downloads the recording for manual upload. The extension cannot check if you uploaded it. iCloud folders selected separately in Finder can sync automatically.
- **Google Drive** uses Chrome Identity and the drive.file scope for files created or opened with the app. Chrome manages OAuth tokens. The extension sends the recording name, MIME type and media directly to the Google Drive upload endpoint over HTTPS. Automatic modes apply to future recordings until changed. Returning to manual mode does not cancel an active transfer. Pause it separately.
- **Resume information** includes the selected mode and a sensitive resumable upload URL in the local browser profile. A successful response replaces the URL with a Drive file ID. Deleting the profile copy clears its transfer record. No additional encryption is applied. Revoke Google authorization in Google Account settings.
- **Connection checks** upload a synthetic video only when requested, to the chosen service or all three (Google Drive, Dropbox and OneDrive). No microphone, camera, tabs or saved recordings are used. Delete test copies separately in each service.

- **activeTab** lets the recorder show the selected site's host after a toolbar action. The extension does not store a browsing history or include the site in filenames.
- **tabCapture** captures audio and optionally video from the tab chosen by the user. Tab audio is also routed back to the speakers. The recorder does not capture the desktop, other tabs or the camera directly. Any video already displayed by the call is part of the captured tab.
- **Microphone** access is requested through Chrome when enabled. The microphone is mixed into the recording independently of the meeting app.
- **Storage** includes recordings in the extension's local browser profile, the last recording mode in localStorage and selected directory handles in IndexedDB. No additional encryption is applied. Folder permissions may be revoked in browser settings.
- **Exports** are additional copies. A synced or shared folder can make recordings available to its provider or other users. This applies to either destination and to manual downloads. Use an unsynced private directory for local-only exports. Manage deletion, backups, sharing and trash separately at each destination.

## Recording controls and retention

Updated 20 December 2026. This policy applies to Callnote Local by ASDAT. Record only with the participants' consent. Visible messages, shared screens and voices can include personal communications. The preview uses the same tab stream as the recording. Pausing stops adding media to the recording. The tab and microphone streams remain open until Stop. Previously recorded bytes may continue uploading. PNG snapshots are downloaded locally on request. The extension stores the selected language locally.

Profile recordings remain until removed, uninstalled or cleared by the browser. Download important files before uninstalling. Closing the recorder clears in-memory access tokens held by the page. Chrome may cache Google authorization separately. Clear extension storage to erase saved settings and pending transfer information. Cloud providers retain uploaded files under their own terms until managed there.

Callnote Local does not sell personal data or use it for advertising, credit decisions or unrelated purposes. Callnote Local's use and transfer of information received from Google APIs adheres to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including its Limited Use requirements. Transfers are limited to features you choose. No developer server receives your recordings.

For privacy questions, [contact the maintainers](https://github.com/asdat/callnote-local/issues). Issues are public. Never post recordings, tokens or access links.
