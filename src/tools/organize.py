"""Ferramenta: Organizar páginas.

O usuário vê as páginas de um PDF como miniaturas e define a nova ordem,
quais páginas girar e quais excluir. Esta camada faz duas coisas:

- `PageThumbnailer`: abre o PDF com o PDFium (pypdfium2) só para
  desenhar miniaturas. O PDFium não é seguro para uso em várias threads
  ao mesmo tempo, por isso todo acesso passa por um lock.
- `run_organize`: gera o PDF final com a pypdf, reaproveitando os objetos
  de página (sem rasterizar nem recomprimir nada).

O plano chega da interface como uma lista ordenada de
`{"i": índice_original, "rot": graus}`; páginas excluídas simplesmente
não aparecem nela.
"""

from __future__ import annotations

import base64
import io
import threading
import time
from pathlib import Path
from typing import Callable, Dict, List, Optional

from pypdf import PdfReader, PdfWriter

from ..utils.batch import BatchError, BatchResult, CancelToken
from ..utils.naming import unique_path
from ..utils.paths import ensure_dir

THUMB_MAX_SIDE = 280  # px; a interface mostra em ~140 px, nítido em telas 2x
THUMB_QUALITY = 80
VALID_ROTATIONS = (0, 90, 180, 270)


class PageThumbnailer:
    """Mantém um PDF aberto no PDFium e desenha miniaturas sob demanda."""

    def __init__(self, path: Path) -> None:
        import pypdfium2 as pdfium

        self._lock = threading.Lock()
        self._cache: Dict[int, str] = {}
        try:
            self._doc = pdfium.PdfDocument(str(path))
        except pdfium.PdfiumError as exc:
            message = str(exc).lower()
            if "password" in message:
                raise RuntimeError("Este PDF tem senha. Tire a senha antes com a ferramenta Senha do PDF.") from exc
            raise RuntimeError(f"Não foi possível abrir o PDF: {exc}") from exc
        self.path = path

    def page_sizes(self) -> List[Dict[str, float]]:
        """Largura e altura de cada página como ela aparece (já girada)."""
        with self._lock:
            sizes = []
            for index in range(len(self._doc)):
                width, height = self._doc[index].get_size()
                sizes.append({"w": round(width, 1), "h": round(height, 1)})
            return sizes

    def thumbnail(self, index: int) -> Optional[str]:
        """Miniatura da página `index` como data URL JPEG (ou None se falhar)."""
        if index in self._cache:
            return self._cache[index]
        with self._lock:
            if not 0 <= index < len(self._doc):
                return None
            try:
                page = self._doc[index]
                width, height = page.get_size()
                scale = THUMB_MAX_SIDE / max(width, height, 1)
                image = page.render(scale=scale).to_pil().convert("RGB")
            except Exception:  # noqa: BLE001 - página corrompida: a interface mostra um aviso
                return None
        buffer = io.BytesIO()
        image.save(buffer, format="JPEG", quality=THUMB_QUALITY, optimize=True)
        data = "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode("ascii")
        self._cache[index] = data
        return data

    def close(self) -> None:
        with self._lock:
            try:
                self._doc.close()
            except Exception:  # noqa: BLE001
                pass


def validate_plan(plan: List[dict], page_count: int) -> List[tuple]:
    """Confere o plano vindo da interface e devolve [(índice, rotação), ...]."""
    if not plan:
        raise ValueError("Mantenha pelo menos uma página.")
    steps = []
    for step in plan:
        index = int(step.get("i", -1))
        rotation = int(step.get("rot", 0)) % 360
        if not 0 <= index < page_count:
            raise ValueError(f"Página inválida: {index + 1}")
        if rotation not in VALID_ROTATIONS:
            raise ValueError(f"Rotação inválida: {rotation}")
        steps.append((index, rotation))
    return steps


class OrganizeRunner(threading.Thread):
    def __init__(
        self,
        input_path: Path,
        plan: List[dict],
        output_path: Path,
        on_progress: Callable[[int, int, str], None],
        on_done: Callable[[BatchResult], None],
    ) -> None:
        super().__init__(daemon=True)
        self._input_path = input_path
        self._plan = plan
        self._output_path = output_path
        self._on_progress = on_progress
        self._on_done = on_done
        self._token = CancelToken()

    def cancel(self) -> None:
        self._token.cancel()

    def run(self) -> None:
        start = time.monotonic()
        result = BatchResult(total=len(self._plan), output_dir=str(self._output_path.parent))
        try:
            reader = PdfReader(str(self._input_path))
            if reader.is_encrypted and not reader.decrypt(""):
                raise RuntimeError("Este PDF tem senha. Tire a senha antes com a ferramenta Senha do PDF.")
            steps = validate_plan(self._plan, len(reader.pages))
            writer = PdfWriter()
            for position, (index, rotation) in enumerate(steps, start=1):
                if self._token.is_cancelled():
                    result.cancelled = True
                    break
                self._on_progress(position, len(steps), f"página {index + 1}")
                page = writer.add_page(reader.pages[index])
                if rotation:
                    page.rotate(rotation)
                result.succeeded += 1
            if not result.cancelled:
                if reader.metadata:
                    writer.add_metadata({k: v for k, v in reader.metadata.items() if isinstance(v, str)})
                ensure_dir(self._output_path.parent)
                final_path = unique_path(self._output_path)
                with open(final_path, "wb") as handle:
                    writer.write(handle)
                result.output_dir = str(final_path.parent)
        except Exception as exc:  # noqa: BLE001
            result.succeeded = 0
            result.output_dir = None
            result.errors.append(BatchError(item_label=self._input_path.name, message=str(exc)))
        result.elapsed_seconds = time.monotonic() - start
        self._on_done(result)


def run_organize(
    input_path: Path,
    plan: List[dict],
    output_path: Path,
    on_progress,
    on_done,
) -> OrganizeRunner:
    runner = OrganizeRunner(input_path, plan, output_path, on_progress, on_done)
    runner.start()
    return runner
