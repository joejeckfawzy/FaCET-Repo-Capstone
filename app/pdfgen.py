"""Minimal PDF writer (standard library only) for roster exports and sample manuscripts."""

PAGE_W, PAGE_H = 612, 792  # US Letter, points


def _esc(text):
    text = str(text).encode("latin-1", "replace").decode("latin-1")
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap(text, size, width):
    # Helvetica averages ~0.5em per character; good enough for layout.
    max_chars = max(10, int(width / (size * 0.5)))
    lines, line = [], ""
    for word in str(text).split():
        if len(line) + len(word) + 1 > max_chars:
            lines.append(line)
            line = word
        else:
            line = f"{line} {word}".strip()
    if line:
        lines.append(line)
    return lines or [""]


class Doc:
    def __init__(self):
        self.pages = []
        self.ops = []
        self.y = PAGE_H - 60
        self.new_page()

    def new_page(self):
        if self.ops:
            self.pages.append("\n".join(self.ops))
        self.ops = []
        self.y = PAGE_H - 60

    def _need(self, h):
        if self.y - h < 50:
            self.new_page()

    def rect(self, x, y, w, h, rgb):
        self.ops.append("{} {} {} rg {} {} {} {} re f 0 0 0 rg".format(*rgb, x, y, w, h))

    def text(self, x, y, s, size=10, bold=False, rgb=(0, 0, 0)):
        font = "F2" if bold else "F1"
        self.ops.append("BT /{} {} Tf {} {} {} rg {} {} Td ({}) Tj ET 0 0 0 rg".format(
            font, size, *rgb, x, y, _esc(s)))

    def heading(self, s, size=18):
        self._need(size + 14)
        self.text(50, self.y, s, size, bold=True, rgb=(0, 0.42, 0.18))
        self.y -= size + 10

    def para(self, s, size=10.5, bold=False, gap=6):
        for line in _wrap(s, size, PAGE_W - 100):
            self._need(size + 4)
            self.text(50, self.y, line, size, bold)
            self.y -= size + 4
        self.y -= gap

    def table(self, headers, data, widths):
        def draw_row(cells, bold, fill=None):
            wrapped = [_wrap(c, 8.5, w - 8) for c, w in zip(cells, widths)]
            h = max(len(w) for w in wrapped) * 11 + 6
            self._need(h)
            if fill:
                self.rect(50, self.y - h + 9, sum(widths), h, fill)
            x = 50
            for lines, w in zip(wrapped, widths):
                yy = self.y
                for ln in lines:
                    self.text(x + 4, yy, ln, 8.5, bold, (1, 1, 1) if fill == (0, 0.66, 0.28) else (0, 0, 0))
                    yy -= 11
                x += w
            self.y -= h
        draw_row(headers, True, (0, 0.66, 0.28))
        for i, r in enumerate(data):
            draw_row([str(c) for c in r], False, (0.94, 0.97, 0.95) if i % 2 else None)

    def build(self):
        self.new_page()
        objs = ["<< /Type /Catalog /Pages 2 0 R >>", None,
                "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
                "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"]
        kids = []
        for n, content in enumerate(self.pages, 1):
            footer = "BT /F1 8 Tf 0.5 0.5 0.5 rg 50 30 Td (FaCET-Repo  |  Page {} of {}) Tj ET".format(n, len(self.pages))
            stream = (content + "\n" + footer).encode("latin-1", "replace")
            objs.append(f"<< /Length {len(stream)} >>\nstream\n".encode() + stream + b"\nendstream")
            content_id = len(objs)
            objs.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PAGE_W} {PAGE_H}] "
                        f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_id} 0 R >>")
            kids.append(f"{len(objs)} 0 R")
        objs[1] = f"<< /Type /Pages /Kids [{' '.join(kids)}] /Count {len(kids)} >>"
        out = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
        offsets = []
        for i, o in enumerate(objs, 1):
            offsets.append(len(out))
            body = o if isinstance(o, bytes) else o.encode("latin-1")
            out += f"{i} 0 obj\n".encode() + body + b"\nendobj\n"
        xref = len(out)
        out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
        for off in offsets:
            out += f"{off:010d} 00000 n \n".encode()
        out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
        return bytes(out)
