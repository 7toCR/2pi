# -*- coding: utf-8 -*-
"""Page thumbnails tiled into a few contact sheets, so a long document is looked over in two or three images.

Usage: python contact_sheet.py <out-dir> <page.png>... [--cols 4] [--rows 3] [--width 360]
Writes <out-dir>/contact-1.png, contact-2.png, ... and prints their paths, one per line.
Exit code 3 when Pillow is missing (the caller then shows the page images themselves).
"""
import argparse
import os
import sys

try:
    from PIL import Image, ImageDraw
except ImportError:
    print('Pillow is not installed', file=sys.stderr)
    sys.exit(3)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out_dir')
    ap.add_argument('pages', nargs='+')
    ap.add_argument('--cols', type=int, default=4)
    ap.add_argument('--rows', type=int, default=3)
    ap.add_argument('--width', type=int, default=360)
    a = ap.parse_args()
    os.makedirs(a.out_dir, exist_ok=True)
    for name in os.listdir(a.out_dir):
        if name.startswith('contact-') and name.endswith('.png'):
            os.remove(os.path.join(a.out_dir, name))
    per = a.cols * a.rows
    gap, label = 12, 22
    for sheet, start in enumerate(range(0, len(a.pages), per), 1):
        batch = a.pages[start:start + per]
        thumbs = []
        for path in batch:
            im = Image.open(path).convert('RGB')
            h = round(im.height * a.width / im.width)
            thumbs.append(im.resize((a.width, h)))
        cell_h = max(t.height for t in thumbs) + label
        rows = (len(thumbs) + a.cols - 1) // a.cols
        cols = min(a.cols, len(thumbs))
        out = Image.new('RGB', (gap + cols * (a.width + gap), gap + rows * (cell_h + gap)), (200, 200, 200))
        draw = ImageDraw.Draw(out)
        for i, thumb in enumerate(thumbs):
            x = gap + (i % a.cols) * (a.width + gap)
            y = gap + (i // a.cols) * (cell_h + gap)
            out.paste(thumb, (x, y))
            draw.rectangle([x, y, x + thumb.width - 1, y + thumb.height - 1], outline=(120, 120, 120))
            draw.text((x + 4, y + thumb.height + 4), 'p.%d' % (start + i + 1), fill=(0, 0, 0))
        path = os.path.join(a.out_dir, 'contact-%d.png' % sheet)
        out.save(path, optimize=True)
        print(path)


if __name__ == '__main__':
    main()
