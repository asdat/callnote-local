# Privacy and permissions

Callnote Local has no backend, telemetry, external scripts or direct network uploads. The extension content security policy blocks network connections. No cloud API keys or OAuth tokens are needed.

- **activeTab** lets the recorder show the selected site's host after a toolbar action. The extension does not store a browsing history or include the site in filenames.
- **tabCapture** captures audio and optionally video from the tab chosen by the user. Tab audio is also routed back to the speakers. The recorder does not capture the desktop, other tabs or the camera directly. Any video already displayed by the call is part of the captured tab.
- **Microphone** access is requested through Chrome when enabled. The microphone is mixed into the recording independently of the meeting app.
- **Storage** includes recordings in the extension's local browser profile, the last recording mode in localStorage and selected directory handles in IndexedDB. No additional encryption is applied. Folder permissions may be revoked in browser settings.
- **Exports** are additional copies. A synced or shared folder can make recordings available to its provider or other users. This applies to either destination and to manual downloads. Use an unsynced private directory for local-only exports. Manage deletion, backups, sharing and trash separately at each destination.
