"""Ferramenta: Comprimir PDF.

Três níveis:

- **Sem perder qualidade** (`lossless`): só compacta os fluxos de conteúdo
  e remove objetos repetidos ou órfãos. Nada visual muda.
- **Recomendado** (`balanced`): além disso, reduz imagens para no máximo
  150 DPI e regrava em JPEG com qualidade 70.
- **Máxima** (`strong`): imagens a 96 DPI, JPEG qualidade 50. Bom para
  enviar por e-mail; impressão pode perder nitidez.

Cuidados para não estragar o documento:
- Imagens com transparência (/SMask, /Mask), máscaras de 1 bit
  (assinaturas e documentos escaneados em preto e branco), CMYK e
  imagens pequenas não são tocadas.
- Uma imagem só é trocada se a versão nova ficar pelo menos 10% menor.
- Se o PDF final não ficar menor que o original, o original é copiado
  como está: o resultado nunca é maior do que a entrada.

O DPI é estimado pelo tamanho da página: uma imagem nunca precisa ter
mais pixels do que o necessário para ocupar a página inteira no DPI
escolhido.
"""

from __future__ import annotations

import io
import shutil
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import List

from PIL import Image
from pypdf import PdfReader, PdfWriter

from ..utils.batch import BatchResult, BatchRunner, CancelToken, raise_if_cancelled
from ..utils.file_scanner import PdfFile
from ..utils.helpers import bytes_to_human
from ..utils.naming import unique_path
from ..utils.output_paths import compute_output_path, has_multiple_roots
from ..utils.paths import ensure_dir

OUTPUT_FOLDER_NAME = "PDFs_Comprimidos"


@dataclass(frozen=True)
class Level:
    key: str
    dpi: int  # 0 = não mexe nas imagens
    quality: int


LEVELS = {
    "lossless": Level("lossless", 0, 0),
    "balanced": Level("balanced", 150, 70),
    "strong": Level("strong", 96, 50),
}
DEFAULT_LEVEL = "balanced"

_MIN_IMAGE_SIDE = 300  # px: imagens menores não compensam
_MIN_IMAGE_BYTES = 40 * 1024
_MIN_GAIN = 0.9  # a imagem nova precisa ter no máximo 90% do tamanho antigo


def _raw_size(xobj) -> int:
    data = getattr(xobj, "_data", None)
    if data is not None:
        return len(data)
    try:
        return int(xobj.get("/Length", 0))
    except (TypeError, ValueError):
        return 0


def _skip_image(xobj) -> bool:
    if xobj.get("/SMask") is not None or xobj.get("/Mask") is not None:
        return True
    if xobj.get("/ImageMask"):
        return True
    if int(xobj.get("/BitsPerComponent", 8) or 8) < 8:
        return True
    filters = xobj.get("/Filter")
    names = [str(f) for f in filters] if isinstance(filters, list) else [str(filters)] if filters else []
    if any(n in ("/JBIG2Decode", "/CCITTFaxDecode", "/JPXDecode") for n in names):
        return True
    return False


def _recompress_images(writer: PdfWriter, level: Level, token: CancelToken) -> None:
    done_ids = set()
    for page in writer.pages:
        raise_if_cancelled(token)
        box = page.mediabox
        page_inches = max(float(box.width), float(box.height)) / 72.0
        max_side = max(int(page_inches * level.dpi), _MIN_IMAGE_SIDE)
        try:
            images = list(page.images)
        except Exception:  # noqa: BLE001 - recursos estranhos: deixa a página como está
            continue
        for image_file in images:
            ref = image_file.indirect_reference
            if ref is None or ref.idnum in done_ids:
                continue
            done_ids.add(ref.idnum)
            try:
                xobj = ref.get_object()
                if _skip_image(xobj):
                    continue
                old_size = _raw_size(xobj)
                if old_size < _MIN_IMAGE_BYTES:
                    continue
                pil = image_file.image
                if pil is None or pil.mode not in ("RGB", "L"):
                    continue
                if max(pil.size) > max_side:
                    scale = max_side / max(pil.size)
                    pil = pil.resize(
                        (max(1, round(pil.width * scale)), max(1, round(pil.height * scale))), Image.LANCZOS
                    )
                # Mede antes de trocar: só vale a pena se ficar bem menor.
                probe = io.BytesIO()
                pil.save(probe, "JPEG", quality=level.quality, optimize=True)
                if probe.tell() > old_size * _MIN_GAIN:
                    continue
                image_file.replace(pil, quality=level.quality)
            except Exception:  # noqa: BLE001 - uma imagem problemática não estraga o PDF
                continue


def compress_one(
    pdf_file: PdfFile,
    dest_root: Path,
    level: Level,
    keep_structure: bool,
    multiple_roots: bool,
    token: CancelToken,
) -> tuple:
    """Comprime um PDF. Devolve (tamanho_original, tamanho_final)."""
    raise_if_cancelled(token)
    before = pdf_file.path.stat().st_size
    try:
        reader = PdfReader(str(pdf_file.path))
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"Não foi possível abrir o PDF: {exc}") from exc
    if reader.is_encrypted and not reader.decrypt(""):
        raise RuntimeError("PDF protegido por senha. Tire a senha antes com a ferramenta Senha do PDF.")

    writer = PdfWriter(clone_from=reader)
    if level.dpi:
        _recompress_images(writer, level, token)
    for page in writer.pages:
        raise_if_cancelled(token)
        try:
            page.compress_content_streams(level=9)
        except Exception:  # noqa: BLE001
            pass
    writer.compress_identical_objects(remove_identicals=True, remove_orphans=True)

    buffer = io.BytesIO()
    writer.write(buffer)
    raise_if_cancelled(token)

    out_path = compute_output_path(pdf_file, dest_root, keep_structure, multiple_roots)
    ensure_dir(out_path.parent)
    out_path = unique_path(out_path)
    if buffer.tell() < before:
        out_path.write_bytes(buffer.getvalue())
        return before, buffer.tell()
    # Não ficou menor: entrega o original intacto em vez de um arquivo maior.
    shutil.copyfile(pdf_file.path, out_path)
    return before, before


def summarize(total_before: int, total_after: int, count: int) -> str:
    if count == 0:
        return ""
    if total_after >= total_before:
        return "Os arquivos já estavam otimizados: nada pôde ser reduzido."
    saved = 1 - total_after / total_before
    return (
        f"De {bytes_to_human(total_before)} para {bytes_to_human(total_after)} "
        f"({saved:.0%} menor, {bytes_to_human(total_before - total_after)} economizados)."
    )


def run_compress_batch(
    files: List[PdfFile],
    dest_root: Path,
    level_key: str,
    keep_structure: bool,
    on_progress,
    on_done,
) -> BatchRunner:
    level = LEVELS.get(level_key)
    if level is None:
        raise ValueError(f"Nível de compressão inválido: {level_key}")
    multiple_roots = has_multiple_roots(files)
    ensure_dir(dest_root)
    totals = {"before": 0, "after": 0, "count": 0}
    lock = threading.Lock()

    def process(pdf_file: PdfFile, token: CancelToken) -> None:
        before, after = compress_one(pdf_file, dest_root, level, keep_structure, multiple_roots, token)
        with lock:
            totals["before"] += before
            totals["after"] += after
            totals["count"] += 1

    def done(result: BatchResult) -> None:
        result.summary = summarize(totals["before"], totals["after"], totals["count"]) or None
        on_done(result)

    runner: BatchRunner = BatchRunner(
        items=files,
        process_one=process,
        label_of=lambda f: f.display_path,
        on_progress=on_progress,
        on_done=done,
        output_dir=str(dest_root),
    )
    runner.start()
    return runner
