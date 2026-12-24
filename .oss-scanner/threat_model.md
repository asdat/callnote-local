# Threat model: Callnote Local

Callnote Local is a Manifest V3 Chrome extension with no backend and no build step. A click
on the toolbar icon opens a recorder window for the current tab. The recorder captures the
tab's audio (and optionally video) through `chrome.tabCapture`, optionally mixes in the
microphone, writes WebM to the extension's origin-private file system through a dedicated
worker and, after stop, copies the file into up to two folders the user picked with
`showDirectoryPicker`.

## In scope

- `extension/manifest.json`: permissions (`activeTab`, `tabCapture`), the content security
  policy, the absence of host permissions, content scripts and web-accessible resources.
- `extension/worker.js`: the service worker that opens or focuses the recorder and passes it
  the tab id.
- `extension/recorder.js`, `extension/recorder.html`: tab selection, capture, recording,
  the list of saved copies (playback, download, delete).
- `extension/disk.js`: the worker that writes chunks to the origin-private file system.
- `extension/folders.js`: directory handles stored in IndexedDB, permission requests and
  export of finished files.

## Adversarial inputs

1. **Web pages in any tab**, including the captured call page. A page can try to message the
   extension, open or frame `recorder.html`, steer which tab is captured, keep capture running
   after the user leaves the call, or reach the recordings, the microphone or the exported
   folders. Pages have no content script of ours and no `externally_connectable` channel.
2. **Other extensions** installed in the same profile, which can send runtime messages to
   any extension id.
3. **Tab metadata**: the URL and host of the captured tab are shown in the recorder.
4. **The exported folders**: files that already exist there under the name of a new
   recording, symlinks or a folder that disappears or loses permission.
5. **Captured media**: arbitrary audio and video from the tab, which must only ever be
   stored, never parsed as anything but media by Chrome.

## Trusted

- The user, the clicks they make in the recorder window and the folders they pick.
- Chrome itself: the permission prompts, `activeTab` grants, `tabCapture`, the file system
  access API and the origin-private file system.
- The operating system and the sync clients behind the chosen folders.

## Out of scope

- Anything a person with access to the unlocked Chrome profile or the exported folders can
  do (recordings are not encrypted; see PRIVACY.md).
- Content that the call itself shows in the captured tab (messages, notifications).
- Consent of call participants: it is the user's responsibility and is stated in the UI.
- Chrome bugs, and extensions with permissions that already allow capture or file access.

## Severity rubric

- **Critical**: a web page or another extension starts a recording, captures a tab or the
  microphone without the user's click, or reads or exfiltrates recordings (for example a
  message handler that starts `tabCapture` for a page-supplied tab id).
- **High**: a web page gets script execution in an extension page (XSS through a tab title,
  host or file name), or an export writes outside the chosen folder or overwrites an
  existing file there.
- **Medium**: capture keeps running on a different site after a navigation the user cannot
  see, the recorder shows the wrong site for the tab it records, or a page redirects the
  recording to a tab other than the one the user clicked on.
- **Low**: recordings lost or corrupted without an error, permissions broader than needed,
  CSP weaker than needed, a page making the recorder unusable (denial of service).

## Useful proofs of concept

- A test page served through `tab.route(...)` in `smoke.cjs` that tries the attack (for
  example `chrome.runtime.sendMessage(extensionId, ...)`, opening
  `chrome-extension://<id>/recorder.html#<tab id>`, navigating during a recording), plus the
  assertion that shows the extension misbehaving.
- A folder state (an existing file, a symlink) prepared with the stubbed
  `showDirectoryPicker` in `smoke.cjs`, followed by a recording and a check of the folder.
