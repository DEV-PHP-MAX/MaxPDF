"""Ferramenta: Numerar páginas e Marca d'água.

O texto é desenhado com a reportlab em uma página transparente do mesmo
tamanho e depois sobreposto à página original (`merge_page`). O conteúdo
original não é recomprimido nem alterado.

Páginas giradas (/Rotate) são tratadas sem mexer na página: o texto é
desenhado já girado, para aparecer na posição certa e na horizontal
para quem lê. As fontes padrão do PDF (Helvetica) cobrem o português
(acentos, ç, travessão), mas não emojis ou alfabetos não latinos.
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple

from pypdf import PdfReader, PdfWriter
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

from ..utils.batch import BatchRunner, CancelToken, raise_if_cancelled
from ..utils.file_scanner import PdfFile
from ..utils.naming import unique_path
from ..utils.output_paths import compute_output_path, has_multiple_roots
from ..utils.paths import ensure_dir

NUMBERS = "numbers"
WATERMARK = "watermark"
MODES = (NUMBERS, WATERMARK)
NUMBERS_FOLDER_NAME = "PDFs_Numerados"
WATERMARK_FOLDER_NAME = "PDFs_Marca_Dagua"

FONT = "Helvetica"
FONT_BOLD = "Helvetica-Bold"
MARGIN = 28  # pt (~1 cm) da borda

POSITIONS = ("bl", "bc", "br", "tl", "tc", "tr")
FORMATS = {
    "n": "{n}",
    "page_n": "Página {n}",
    "page_n_of_t": "Página {n} de {t}",
    "n_of_t": "{n}/{t}",
}
NUMBER_SIZES = {"small": 9, "medium": 11, "large": 14}
OPACITIES = {"light": 0.12, "medium": 0.25, "strong": 0.4}
COLORS = {"gray": (0.35, 0.37, 0.42), "red": (0.85, 0.12, 0.15), "blue": (0.12, 0.35, 0.85)}
WATERMARK_MAX_LEN = 60


@dataclass(frozen=True)
class NumberOptions:
    position: str = "bc"
    fmt: str = "page_n_of_t"
    start: int = 1
    skip_first: bool = False
    size: str = "medium"


@dataclass(frozen=True)
class WatermarkOptions:
    text: str = "CONFIDENCIAL"
    opacity: str = "medium"
    diagonal: bool = True
    color: str = "gray"


def text_problem(text: str) -> str:
    """Mensagem de erro se o texto não puder ser desenhado com as fontes padrão."""
    if not text.strip():
        return "Digite o texto da marca d'água."
    if len(text) > WATERMARK_MAX_LEN:
        return f"Use no máximo {WATERMARK_MAX_LEN} caracteres."
    try:
        text.encode("cp1252")
    except UnicodeEncodeError:
        return "Use só letras, números e sinais comuns (emojis e outros alfabetos não são suportados)."
    return ""


def _visual_box(page) -> Tuple[float, float, float, float, int]:
    """(x0, y0, largura, altura, rotação) da área visível da página."""
    box = page.cropbox
    rotation = int(page.get("/Rotate", 0) or 0) % 360
    return float(box.left), float(box.bottom), float(box.width), float(box.height), rotation


def _begin_visual(c: canvas.Canvas, x0: float, y0: float, w: float, h: float, rotation: int) -> Tuple[float, float]:
    """Ajusta o canvas para desenhar em coordenadas "como a página aparece".

    Devolve a largura e a altura visíveis. Para /Rotate 90 o leitor gira a
    página no sentido horário; aqui fazemos a transformação inversa.
    """
    if rotation == 90:
        c.transform(0, 1, -1, 0, x0 + w, y0)
        return h, w
    if rotation == 180:
        c.transform(-1, 0, 0, -1, x0 + w, y0 + h)
        return w, h
    if rotation == 270:
        c.transform(0, -1, 1, 0, x0, y0 + h)
        return h, w
    c.translate(x0, y0)
    return w, h


def _draw_number(c: canvas.Canvas, vw: float, vh: float, label: str, opts: NumberOptions) -> None:
    size = NUMBER_SIZES.get(opts.size, 11)
    c.setFont(FONT, size)
    c.setFillColorRGB(0.15, 0.16, 0.2)
    vertical, horizontal = opts.position[0], opts.position[1]
    y = MARGIN if vertical == "b" else vh - MARGIN - size
    if horizontal == "l":
        c.drawString(MARGIN, y, label)
    elif horizontal == "r":
        c.drawRightString(vw - MARGIN, y, label)
    else:
        c.drawCentredString(vw / 2, y, label)


def _draw_watermark(c: canvas.Canvas, vw: float, vh: float, opts: WatermarkOptions) -> None:
    text = opts.text.strip()
    r, g, b = COLORS.get(opts.color, COLORS["gray"])
    c.setFillColorRGB(r, g, b, alpha=OPACITIES.get(opts.opacity, 0.25))
    span = (vw * vw + vh * vh) ** 0.5 if opts.diagonal else vw
    unit = stringWidth(text, FONT_BOLD, 1) or 1
    size = max(12.0, min(160.0, span * 0.62 / unit))
    c.setFont(FONT_BOLD, size)
    c.translate(vw / 2, vh / 2)
    if opts.diagonal:
        import math

        c.rotate(math.degrees(math.atan2(vh, vw)))
    c.drawCentredString(0, -size * 0.35, text)


def _overlay(reader: PdfReader, mode: str, options) -> PdfReader:
    """Um PDF com uma página transparente por página do original."""
    buffer = io.BytesIO()
    c = canvas.Canvas(buffer)
    total = len(reader.pages)
    for index, page in enumerate(reader.pages):
        x0, y0, w, h, rotation = _visual_box(page)
        mb = page.mediabox
        c.setPageSize((float(mb.right), float(mb.top)))
        c.saveState()
        vw, vh = _begin_visual(c, x0, y0, w, h, rotation)
        if mode == NUMBERS:
            if not (options.skip_first and index == 0):
                n = options.start + index
                label = FORMATS[options.fmt].format(n=n, t=options.start + total - 1)
                _draw_number(c, vw, vh, label, options)
        else:
            _draw_watermark(c, vw, vh, options)
        c.restoreState()
        c.showPage()
    c.save()
    buffer.seek(0)
    return PdfReader(buffer)


def stamp_one(
    pdf_file: PdfFile,
    dest_root: Path,
    mode: str,
    options,
    keep_structure: bool,
    multiple_roots: bool,
    token: CancelToken,
) -> Path:
    raise_if_cancelled(token)
    try:
        reader = PdfReader(str(pdf_file.path))
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"Não foi possível abrir o PDF: {exc}") from exc
    if reader.is_encrypted and not reader.decrypt(""):
        raise RuntimeError("PDF protegido por senha. Tire a senha antes com a ferramenta Senha do PDF.")
    if len(reader.pages) == 0:
        raise RuntimeError("O PDF não possui páginas.")

    overlay = _overlay(reader, mode, options)
    writer = PdfWriter(clone_from=reader)
    for page, layer in zip(writer.pages, overlay.pages):
        raise_if_cancelled(token)
        page.merge_page(layer)

    out_path = compute_output_path(pdf_file, dest_root, keep_structure, multiple_roots)
    ensure_dir(out_path.parent)
    out_path = unique_path(out_path)
    with open(out_path, "wb") as handle:
        writer.write(handle)
    return out_path


def build_options(mode: str, raw: dict):
    """Converte as opções vindas da interface, com valores seguros."""
    if mode == NUMBERS:
        try:
            start = max(1, min(99999, int(raw.get("start", 1))))
        except (TypeError, ValueError):
            start = 1
        return NumberOptions(
            position=raw.get("position") if raw.get("position") in POSITIONS else "bc",
            fmt=raw.get("format") if raw.get("format") in FORMATS else "page_n_of_t",
            start=start,
            skip_first=bool(raw.get("skipFirst", False)),
            size=raw.get("size") if raw.get("size") in NUMBER_SIZES else "medium",
        )
    return WatermarkOptions(
        text=str(raw.get("text", "")).strip(),
        opacity=raw.get("opacity") if raw.get("opacity") in OPACITIES else "medium",
        diagonal=raw.get("layout", "diagonal") != "horizontal",
        color=raw.get("color") if raw.get("color") in COLORS else "gray",
    )


def run_stamp_batch(
    files: List[PdfFile],
    dest_root: Path,
    mode: str,
    options,
    keep_structure: bool,
    on_progress,
    on_done,
) -> BatchRunner:
    if mode not in MODES:
        raise ValueError(f"Modo inválido: {mode}")
    multiple_roots = has_multiple_roots(files)
    ensure_dir(dest_root)

    def process(pdf_file: PdfFile, token: CancelToken) -> None:
        stamp_one(pdf_file, dest_root, mode, options, keep_structure, multiple_roots, token)

    runner: BatchRunner = BatchRunner(
        items=files,
        process_one=process,
        label_of=lambda f: f.display_path,
        on_progress=on_progress,
        on_done=on_done,
        output_dir=str(dest_root),
    )
    runner.start()
    return runner
