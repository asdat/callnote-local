# Callnote Local

Record a Chrome tab with audio and an optional microphone. Choose audio only, 720p or 1080p. Preview the recording in Chrome, download it or export it automatically to one or two directories. Local recording requires no account. Optional direct Google Drive uploads require a Chrome OAuth client. No backend, analytics or runtime dependencies.

[Download the extension ZIP](https://github.com/asdat/callnote-local/releases/latest/download/Callnote-Local.zip) · [MIT license](LICENSE)

The interface supports English, Russian, Ukrainian and Polish. The language selector in the recorder applies to newly opened settings and check pages. Extract the release ZIP before installing. If you cloned the repository, use the `extension` subdirectory instead.

## Upgrade from 0.2.0

Back up any recordings from the previous Chrome library first. Starting with 0.3.0 the manifest pins the extension ID to `aljbagolkafmfgipjdidlpmmmadggmla` for OAuth. Chrome may treat this as a separate installation. Keep your previous extension directory until you have exported important files. Previous permissions and folder choices may need to be granted again.

## Install and record

1. Keep the unpacked directory in a permanent location. Open `chrome://extensions` in desktop Chrome 116+, enable Developer mode, select **Load unpacked** and choose the directory containing manifest.json. Pin the extension. To update in place, use Reload on the extension card after stopping all recordings.
2. On the call tab, click the toolbar icon and check the displayed site. Obtain participants' consent. Select **Режим**. Audio only is the initial default. The last mode is remembered. Video includes the entire visible tab, including any messages or notifications rendered inside it.
3. For automatic export, click **Автосохранение**. On macOS, create or select `~/Movies/Callnote` in the picker (Cmd+Shift+G opens Go to Folder). Any writable folder works. Grant write access when asked. No folder is authorized by installation alone.
4. Optionally select **Вторая папка** and choose a dedicated synced folder in Finder, e.g. Google Drive for desktop, OneDrive, Dropbox or iCloud Drive. The second folder works independently. The sync client handles account access, uploads and conflicts. The extension verifies local file size only. Check remote availability and sharing permissions in the provider's app. Click a folder name to replace it or × to forget it for future exports.
5. Turn on **Микрофон** before starting to include your voice. Allow microphone access if prompted. Headphones are recommended. The default microphone is independent of the call's mute button. A mic enabled at start can be muted during recording. Otherwise, restart to add it.
6. Click **Начать запись** and check the meters. Keep the recorder window open. Stop manually when the call ends. Leaving a meeting in a single-page app may leave capture running. Wait for the save results before closing. If Chrome asks for folder access again, grant it or reselect the folder.
7. Expand **Копии в Chrome** to play, download or delete profile copies. If export fails, use **Скачать**. Deleting a profile copy does not delete exported files or cloud copies.

## Recording controls in 0.3.0

- Choose a 3, 5 or 10 second countdown and an optional stop after 5 to 120 minutes of recorded time. Both are off initially. Cancel the countdown to skip capture.
- In the recorder window, use Alt+P to pause or resume and Alt+S to stop and save (Option on macOS). Pausing capture leaves the streams open and the call audible. Pause uploads separately if necessary.
- Enable the mic before starting. Mute it in the recorder to reveal push to talk. Hold the button, or hold Space when that button has focus. Releasing it mutes the recording mic again.
- During video recording, preview the selected tab or download a frame as a local PNG. Snapshots are separate from recording uploads.

See the [comparison](store/comparison.md) and [store checklist](store/submission.md) for the scope of the unlisted candidate.

## Direct Google Drive uploads

This feature is optional and separate from directory exports. The included Google OAuth client is in testing and only works for approved test accounts. Others can configure their own client using the steps below. Local recording works without setup.

1. Load the extension from a permanent directory and copy its ID from `chrome://extensions`. The included public key keeps the unpacked ID stable.
2. In your own [Google Cloud project](https://console.cloud.google.com/), enable the [Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). Configure Google Auth Platform branding, audience and the `drive.file` scope. If testing externally, add your account as a test user.
3. [Create a Chrome Extension OAuth client](https://console.cloud.google.com/auth/clients) for that exact extension ID. Use only its public client ID. Never supply a client secret or access token.
4. Click **Настройки облаков** in the recorder and enter the public client ID to download a configured manifest. Replace manifest.json in the loaded directory. Alternatively, from the repository run `node configure-drive.mjs YOUR_CLIENT_ID.apps.googleusercontent.com`. This updates the manifest in `extension/`. For a separate unpacked ZIP installation, copy the updated manifest to the directory you actually loaded. Reload the extension in Chrome and sign in to the intended Chrome profile.

Choose **Google Диск**. **Вручную** is the default. Click **Загрузить на Google Диск** during recording to include everything since the start or click the button under a saved recording. **После остановки** uploads new files after capture finishes. **Во время записи** starts sending as soon as enough data is buffered. Automatic modes require authorization when selected and persist until changed. Clicking the live button overrides the timing for just that recording.

The destination is the root of My Drive. Each transfer sends one WebM in requests up to 8 MiB. Live requests use multiples of 256 KiB and hold back a tail until Stop. Short recordings may only transfer at Stop. Use **Пауза** to suspend further transfers. Sent data cannot be recalled. Keep the recorder window open until the Drive link appears. A failed transfer leaves the local copy intact. After reopening, use **Продолжить** under the recording to check the server offset and resume. If the session expired, check My Drive before starting over. Removing the local copy also removes the resume information.

## Other cloud destinations (experimental)

Select **Облако** in the recorder. Changing providers resets future uploads to manual. A running upload keeps its original destination. Only one transfer per recording can run at a time. Folder exports are independent.

| Provider | Setup | Transfer |
| --- | --- | --- |
| Dropbox | Bundled development app for authorized testers, or your own App Folder app with files.content.write | Manual, after stop or during capture via sequential upload sessions |
| Personal OneDrive | Bundled Microsoft SPA for personal accounts with delegated Files.ReadWrite.AppFolder (preview) | Manual or after stop. A click during capture queues the file until its length is known. |
| iCloud Drive | No OAuth client needed | Download and open iCloud.com, then upload the saved file yourself. Alternatively pick an iCloud Drive directory in Finder for synced exports. |

Dropbox and OneDrive include public client IDs. Clear a field and save to disable that service, or enter your own ID. Previously saved empty fields stay disabled after updates. To enable one, restore its Callnote ID in settings and save. **Настройки облаков** displays the exact redirect URLs for both registrations. Use only public identifiers. OAuth uses authorization code with PKCE. The recorder keeps access tokens in memory and may ask you to sign in again after closing the window or when a token expires. Resume transfers with the same account. Real provider logins and end-to-end uploads are pending verification.

## Verify cloud uploads

Open Callnote Local’s extension options from `chrome://extensions`. Select **Проверить все три облака** for all three services, or **Проверить** next to one service. Sign in when prompted. The check creates a single synthetic WebM without capturing your microphone, camera, desktop or browser tabs. It uploads through the recorder's transfer code to My Drive and the respective Dropbox and OneDrive app folders. Copies stay there until you delete them. The page compares checksums when supplied by the provider (Google SHA-256, Dropbox content hash, OneDrive SHA-1). A missing checksum is reported separately. You can retry failed services without re-uploading successful ones while the page stays open.

## Media and storage

- Audio uses WebM/Opus at a target 96 kbps (~43 MB/hour). Video uses VP8 up to 30 fps at a target 2.5 Mbps for 720p or 5 Mbps for 1080p (~1.2 or ~2.3 GB/hour including audio). Actual sizes vary. Higher resolution cannot restore missing source detail.
- Each recording stays in Chrome's origin-private filesystem. Every two seconds the recorder requests a chunk and a worker flushes received data. Abrupt closure can leave partial or unplayable files. Storage is subject to quotas and eviction. Back up important recordings before uninstalling, clearing profile data or changing the extension path.
- After stop, the extension streams the completed file to each configured directory. Allow space for every copy. There is no automatic expiration. Delete unneeded profile copies regularly.

See [Privacy](PRIVACY.md) for permissions and data handling.

## Smoke test

Install Playwright for Node and Chrome for Testing, with ffmpeg and ffprobe on PATH. Run `node smoke.cjs` from this directory. Run `node smoke.cjs --cloud-check` separately to test the options page with simulated authorization and cloud services, including byte comparisons across the three copies. Set CHROME to the executable if needed. The test uses an ephemeral profile, a synthetic microphone, an intercepted test page playing a quiet 523 Hz tone and Chrome's tab capture test allowlist in place of a toolbar gesture. It checks audio, mute, both video resolutions, export, persistence, deletion and stopping on tab close. Two test directories in the temporary profile substitute for the OS picker. Drive authorization and HTTP responses are simulated for all three modes and mid-call upload. The test compares received bytes with real captures, including an interrupted request. Run `node --test drive.test.mjs providers.test.mjs` for range and recovery tests. No personal cloud account is used.
