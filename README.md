# Callnote Local

Record a Chrome tab with audio and an optional microphone. Choose audio only, 720p or 1080p. Preview the recording in Chrome, download it or export it automatically to one or two directories. No build step, backend, account, analytics or runtime dependencies.

[Download the extension ZIP](https://github.com/asdat/callnote-local/releases/latest/download/Callnote-Local.zip) · [MIT license](LICENSE)

The interface is currently in Russian. Extract the release ZIP before installing. If you cloned the repository, use the `extension` subdirectory instead.

## Install and record

1. Keep the unpacked directory in a permanent location. Open `chrome://extensions` in desktop Chrome 116+, enable Developer mode, select **Load unpacked** and choose the directory containing manifest.json. Pin the extension. To update in place, use Reload on the extension card after stopping all recordings.
2. On the call tab, click the toolbar icon and check the displayed site. Obtain participants' consent. Select **Режим**. Audio only is the initial default. The last mode is remembered. Video includes the entire visible tab, including any messages or notifications rendered inside it.
3. For automatic export, click **Автосохранение**. On macOS, create or select `~/Movies/Callnote` in the picker (Cmd+Shift+G opens Go to Folder). Any writable folder works. Grant write access when asked. No folder is authorized by installation alone.
4. Optionally select **Копия в облако** and choose a dedicated synced folder in Finder, e.g. Google Drive for desktop, OneDrive, Dropbox or iCloud Drive. The second folder works independently. The sync client handles account access, uploads and conflicts. The extension verifies local file size only. Check remote availability and sharing permissions in the provider's app. Click a folder name to replace it or × to forget it for future exports.
5. Turn on **Микрофон** before starting to include your voice. Allow microphone access if prompted. Headphones are recommended. The default microphone is independent of the call's mute button. A mic enabled at start can be muted during recording. Otherwise, restart to add it.
6. Click **Начать запись** and check the meters. Keep the recorder window open. Stop manually when the call ends. Leaving a meeting in a single-page app may leave capture running. Wait for the save results before closing. If Chrome asks for folder access again, grant it or reselect the folder.
7. Expand **Копии в Chrome** to play, download or delete profile copies. If export fails, use **Скачать**. Deleting a profile copy does not delete exported files or cloud copies.

## Media and storage

- Audio uses WebM/Opus at a target 96 kbps (~43 MB/hour). Video uses VP8 up to 30 fps at a target 2.5 Mbps for 720p or 5 Mbps for 1080p (~1.2 or ~2.3 GB/hour including audio). Actual sizes vary. Higher resolution cannot restore missing source detail.
- Each recording stays in Chrome's origin-private filesystem. Every two seconds the recorder requests a chunk and a worker flushes received data. Abrupt closure can leave partial or unplayable files. Storage is subject to quotas and eviction. Back up important recordings before uninstalling, clearing profile data or changing the extension path.
- After stop, the extension streams the completed file to each configured directory. Allow space for every copy. There is no automatic expiration. Delete unneeded profile copies regularly.

See [Privacy](PRIVACY.md) for permissions and data handling.

## Smoke test

Install Playwright for Node and Chrome for Testing, with ffmpeg and ffprobe on PATH. Run `node smoke.cjs` from this directory. Set CHROME to the executable if needed. The test uses an ephemeral profile, a synthetic microphone, an intercepted test page playing a quiet 523 Hz tone and Chrome's tab capture test allowlist in place of a toolbar gesture. It checks audio, mute, both video resolutions, export, persistence, deletion and stopping on tab close. Two test directories in the temporary profile substitute for the OS picker. The test does not access a personal cloud account.
