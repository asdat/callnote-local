# Privacy and permissions

Callnote Local has no backend, telemetry or external scripts. Direct Google Drive upload is optional. The default manual mode sends no recordings to Google unless you click upload. Independently configured synced directories may still sync.

- **Google Drive** uses Chrome Identity and the drive.file scope for files created or opened with the app. Chrome manages OAuth tokens. The extension sends the recording name, MIME type and media directly to the Google Drive upload endpoint over HTTPS. Automatic modes apply to future recordings until changed. Returning to manual mode does not cancel an active transfer. Pause it separately.
- **Resume information** includes the selected mode and a sensitive resumable upload URL in the local browser profile. A successful response replaces the URL with a Drive file ID. Deleting the profile copy clears its transfer record. No additional encryption is applied. The optional connection test sends a synthetic video to Drive only on request. Delete cloud files separately in Drive. Revoke authorization in Google Account settings.

- **activeTab** lets the recorder show the selected site's host after a toolbar action. The extension does not store a browsing history or include the site in filenames.
- **tabCapture** captures audio and optionally video from the tab chosen by the user. Tab audio is also routed back to the speakers. The recorder does not capture the desktop, other tabs or the camera directly. Any video already displayed by the call is part of the captured tab.
- **Microphone** access is requested through Chrome when enabled. The microphone is mixed into the recording independently of the meeting app.
- **Storage** includes recordings in the extension's local browser profile, the last recording mode in localStorage and selected directory handles in IndexedDB. No additional encryption is applied. Folder permissions may be revoked in browser settings.
- **Exports** are additional copies. A synced or shared folder can make recordings available to its provider or other users. This applies to either destination and to manual downloads. Use an unsynced private directory for local-only exports. Manage deletion, backups, sharing and trash separately at each destination.
