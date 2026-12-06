#!/usr/bin/env python3
"""Enable Yandex Tiles in an approved static deployment artifact."""
import argparse
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('artifact', type=Path, help='Static site directory outside every Git checkout')
    args = parser.parse_args()
    artifact = args.artifact.resolve()
    config = artifact / 'map-provider-config.js'
    logo = artifact / 'media/yandex-tiles-logo-ru.svg'
    source = Path(__file__).resolve().parents[1] / config.name

    if any((directory / '.git').exists() for directory in (artifact, *artifact.parents)):
        parser.error('Use the deployment artifact outside any Git checkout')
    if (config.is_symlink() or not config.is_file() or not logo.is_file()
            or config.read_bytes() != source.read_bytes()):
        parser.error('Expected an unstaged artifact with the disabled config and official logo')
    key = os.environ.get('HOPER_YANDEX_TILES_CLIENT_KEY', '')
    if not key or len(key) > 256 or any(c.isspace() or ord(c) < 32 or ord(c) == 127 for c in key):
        parser.error('Set HOPER_YANDEX_TILES_CLIENT_KEY in the approved publishing environment')

    payload = json.dumps({'enabled': True, 'key': key}, ensure_ascii=True)
    with NamedTemporaryFile(mode='w', encoding='utf-8', dir=artifact, delete=False) as staged:
        temporary = Path(staged.name)
        try:
            staged.write(f'export const yandexClientConfig = Object.freeze({payload});\n')
            staged.flush()
            temporary.chmod(0o644)
            temporary.replace(config)
        finally:
            temporary.unlink(missing_ok=True)


if __name__ == '__main__':
    main()
