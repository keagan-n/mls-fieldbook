"""Wrap the existing iconset PNGs in a Windows icon container."""

from pathlib import Path
import struct
import sys


def make_icon(folder, out):
    sizes = [16, 32, 64, 128, 256]
    pngs = [
        (
            folder / ("icon_32x32@2x.png" if n == 64 else f"icon_{n}x{n}.png")
        ).read_bytes()
        for n in sizes
    ]
    offset = 6 + len(sizes) * 16
    with out.open("wb") as file:
        file.write(struct.pack("<HHH", 0, 1, len(sizes)))
        for n, data in zip(sizes, pngs):
            assert data[:8] == b"\x89PNG\r\n\x1a\n"
            assert struct.unpack(">II", data[16:24]) == (n, n)
            file.write(
                struct.pack("<4BHHII", n % 256, n % 256, 0, 0, 1, 32, len(data), offset)
            )
            offset += len(data)
        for data in pngs:
            file.write(data)


if __name__ == "__main__":
    make_icon(Path(sys.argv[1]), Path(__file__).with_name("Fieldbook.ico"))
