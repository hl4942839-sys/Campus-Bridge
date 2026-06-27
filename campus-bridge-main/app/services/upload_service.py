from pathlib import Path
from uuid import uuid4
import shutil

from flask import current_app
from PIL import Image, UnidentifiedImageError
from werkzeug.datastructures import FileStorage
from werkzeug.utils import secure_filename


class UploadError(ValueError):
    pass


def _file_size(file: FileStorage) -> int:
    stream = file.stream
    current = stream.tell()
    stream.seek(0, 2)
    size = stream.tell()
    stream.seek(current)
    return size


def _verify_image(file: FileStorage) -> None:
    pos = file.stream.tell()
    file.stream.seek(0)
    try:
        image = Image.open(file.stream)
        image.verify()
    except (UnidentifiedImageError, OSError) as exc:
        raise UploadError("上传文件不是有效图片。") from exc
    finally:
        file.stream.seek(pos)


def _upload_suffix(file: FileStorage) -> str:
    original_suffix = Path(file.filename or "").suffix.lower()
    if original_suffix:
        return original_suffix
    return Path(secure_filename(file.filename or "")).suffix.lower()


def _save_file(file: FileStorage, subdir: str, suffix: str) -> str:
    upload_root = Path(current_app.static_folder) / "uploads" / subdir
    upload_root.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid4().hex}{suffix}"
    destination = upload_root / filename
    file.stream.seek(0)
    file.save(destination)
    _mirror_to_frontend_public(destination, subdir, filename)
    return f"uploads/{subdir}/{filename}"


def save_upload(file: FileStorage, subdir: str, max_size: int) -> str | None:
    if not file or not file.filename:
        return None
    suffix = _upload_suffix(file)
    if suffix not in current_app.config["UPLOAD_EXTENSIONS"]:
        raise UploadError("只支持 jpg、jpeg、png、gif、webp 图片。")
    if _file_size(file) > max_size:
        raise UploadError("图片大小超过限制。")
    _verify_image(file)

    return _save_file(file, subdir, suffix)


def save_chat_attachment(file: FileStorage, subdir: str, max_size: int) -> str | None:
    if not file or not file.filename:
        return None
    suffix = _upload_suffix(file)
    if suffix not in current_app.config["CHAT_ATTACHMENT_EXTENSIONS"]:
        raise UploadError("只支持图片、Word、Excel、PDF 和 Markdown 文件。")
    if _file_size(file) > max_size:
        raise UploadError("文件大小超过限制。")
    if suffix in current_app.config["UPLOAD_EXTENSIONS"]:
        _verify_image(file)
    return _save_file(file, subdir, suffix)


def save_multiple(files: list[FileStorage], subdir: str, limit: int, max_size: int) -> list[str]:
    selected = [file for file in files if file and file.filename]
    if len(selected) > limit:
        raise UploadError(f"最多只能上传 {limit} 张图片。")
    return [path for file in selected if (path := save_upload(file, subdir, max_size))]


def _mirror_to_frontend_public(source: Path, subdir: str, filename: str) -> None:
    frontend_static = Path(current_app.root_path).parent / "frontend" / "public" / "static" / "uploads" / subdir
    if not frontend_static.parent.parent.exists():
        return
    try:
        frontend_static.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, frontend_static / filename)
    except OSError:
        current_app.logger.warning("Could not mirror upload to Angular public assets: %s", source)
