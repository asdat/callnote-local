"""Build the first CWS draft or a package bound to a verified store item."""
from argparse import ArgumentParser
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json
import re

root = Path(__file__).resolve().parents[1]
src = root / 'extension'
parser = ArgumentParser()
parser.add_argument('--item-id')
parser.add_argument('--google-client')
args = parser.parse_args()
manifest = json.loads((src / 'manifest.json').read_text())
manifest.pop('key')
version = manifest['version']
kind = 'draft'
if args.item_id or args.google_client:
    if not re.fullmatch('[a-p]{32}', args.item_id or ''):
        parser.error('Supply the Chrome Web Store item ID')
    if not re.fullmatch(r'[0-9]+-[a-z0-9-]+\.apps\.googleusercontent\.com', args.google_client or ''):
        parser.error('Supply the public Chrome Extension OAuth client ID for this item')
    if args.google_client == manifest['oauth2']['client_id'] and args.item_id != 'aljbagolkafmfgipjdidlpmmmadggmla':
        parser.error('Create a separate Google client for the new store ID')
    manifest['oauth2']['client_id'] = args.google_client
    kind = 'store'
    for provider in ['dropbox', 'onedrive']:
        print(f'https://{args.item_id}.chromiumapp.org/{provider}')
out = root / 'output' / f'Callnote-Local-{version}-{kind}.zip'
out.parent.mkdir(exist_ok=True)
with ZipFile(out, 'w', compression=ZIP_DEFLATED) as archive:
    archive.writestr('manifest.json', json.dumps(manifest, indent=2))
    for file in sorted(src.rglob('*')):
        if file.is_symlink():
            raise ValueError(file)
        if not file.is_file():
            continue
        name = file.relative_to(src).as_posix()
        if re.fullmatch(r'[a-z-]+\.(?:html|css|m?js)|icons/(?:16|32|48|128)\.png|_locales/(?:en|ru|uk|pl)/messages\.json', name):
            archive.write(file, name)
with ZipFile(out) as archive:
    assert archive.testzip() is None
    assert 'key' not in json.loads(archive.read('manifest.json'))
    for path in [*manifest['icons'].values(), manifest['background']['service_worker'], manifest['options_page'], 'recorder.html', 'setup.html']:
        assert path in archive.namelist()
    for lang in ['en','pl','ru','uk']:
        messages = json.loads(archive.read(f'_locales/{lang}/messages.json'))
        assert 0 < len(messages['description']['message']) <= 132
print(out)
