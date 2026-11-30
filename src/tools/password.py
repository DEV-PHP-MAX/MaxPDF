"""Ferramenta: Senha do PDF (colocar ou tirar).

- Colocar senha: o PDF passa a pedir a senha para abrir. Usa AES-256,
  a criptografia mais forte do padrão PDF (precisa do pacote
  `cryptography`).
- Tirar senha: com a senha certa, gera uma cópia sem senha. Também tira
  só as restrições (impressão, cópia) de PDFs que abrem sem senha.

O conteúdo não é recomprimido: as páginas, marcadores e metadados são
copiados como estão. As senhas nunca são gravadas em log.
"""

from __future__ import annotations

from pathlib import Path
from typing import List

from pypdf import PdfReader, PdfWriter

from ..utils.batch import BatchRunner, CancelToken, raise_if_cancelled
from ..utils.file_scanner import PdfFile
from ..utils.naming import unique_path
from ..utils.output_paths import compute_output_path, has_multiple_roots
from ..utils.paths import ensure_dir

ADD = "add"
REMOVE = "remove"
MODES = (ADD, REMOVE)

ADD_FOLDER_NAME = "PDFs_Protegidos"
REMOVE_FOLDER_NAME = "PDFs_Sem_Senha"
ENCRYPTION_ALGORITHM = "AES-256"


def _protect(reader: PdfReader, password: str) -> PdfWriter:
    if reader.is_encrypted:
        # Um PDF que já tem senha precisaria ser aberto antes; o usuário
        # deve tirar a senha atual primeiro.
        if not reader.decrypt(""):
            raise RuntimeError("Este PDF já tem senha. Tire a senha atual antes de colocar outra.")
    writer = PdfWriter(clone_from=reader)
    writer.encrypt(user_password=password, owner_password=password, algorithm=ENCRYPTION_ALGORITHM)
    return writer


def _unprotect(reader: PdfReader, password: str) -> PdfWriter:
    if not reader.is_encrypted:
        raise RuntimeError("Este PDF não tem senha.")
    # decrypt() devolve 0 (NOT_DECRYPTED) quando a senha não confere.
    if not reader.decrypt(password):
        raise RuntimeError("Senha incorreta." if password else "Este PDF pede senha para abrir. Informe a senha.")
    return PdfWriter(clone_from=reader)


def process_one(
    pdf_file: PdfFile,
    dest_root: Path,
    mode: str,
    password: str,
    keep_structure: bool,
    multiple_roots: bool,
    token: CancelToken,
) -> Path:
    raise_if_cancelled(token)
    try:
        reader = PdfReader(str(pdf_file.path))
    except Exception as exc:  # noqa: BLE001
        raise RuntimeError(f"Não foi possível abrir o PDF: {exc}") from exc

    writer = _protect(reader, password) if mode == ADD else _unprotect(reader, password)

    raise_if_cancelled(token)
    out_path = compute_output_path(pdf_file, dest_root, keep_structure, multiple_roots)
    ensure_dir(out_path.parent)
    out_path = unique_path(out_path)
    with open(out_path, "wb") as handle:
        writer.write(handle)
    return out_path


def run_password_batch(
    files: List[PdfFile],
    dest_root: Path,
    mode: str,
    password: str,
    keep_structure: bool,
    on_progress,
    on_done,
) -> BatchRunner:
    if mode not in MODES:
        raise ValueError(f"Modo inválido: {mode}")
    if mode == ADD and not password:
        raise ValueError("Informe a senha.")
    multiple_roots = has_multiple_roots(files)
    ensure_dir(dest_root)

    def process(pdf_file: PdfFile, token: CancelToken) -> None:
        process_one(pdf_file, dest_root, mode, password, keep_structure, multiple_roots, token)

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
