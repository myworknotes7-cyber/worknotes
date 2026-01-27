from __future__ import annotations

from abc import ABC, abstractmethod
from pathlib import Path
import json
from typing import BinaryIO

from worknotes.core.settings import settings


class FileSourceError(RuntimeError):
    pass


class FileSource(ABC):
    @abstractmethod
    def get_meta(self, tg_file_id: str) -> dict:
        raise NotImplementedError

    @abstractmethod
    def open_stream(self, tg_file_id: str) -> BinaryIO:
        raise NotImplementedError


class MockFileSource(FileSource):
    def __init__(self, root_dir: str | Path) -> None:
        self.root_dir = Path(root_dir)
        self.index_path = self.root_dir / "index.json"
        if not self.index_path.exists():
            raise FileSourceError(f"Mock index not found: {self.index_path}")
        with self.index_path.open("r", encoding="utf-8") as f:
            self.index = json.load(f)

    def _lookup(self, tg_file_id: str) -> tuple[dict, Path]:
        entry = self.index.get(tg_file_id)
        if not entry:
            raise FileSourceError(f"Mock file not found: {tg_file_id}")
        rel_path = entry.get("path")
        if not rel_path:
            raise FileSourceError(f"Mock file path missing: {tg_file_id}")
        path = (self.root_dir / rel_path).resolve()
        if not path.exists():
            raise FileSourceError(f"Mock file missing on disk: {path}")
        return entry, path

    def get_meta(self, tg_file_id: str) -> dict:
        entry, path = self._lookup(tg_file_id)
        size_bytes = int(path.stat().st_size)
        return {
            "mime": entry.get("mime") or "application/octet-stream",
            "file_name": entry.get("file_name") or path.name,
            "size_bytes": size_bytes,
            "path": str(path),
        }

    def open_stream(self, tg_file_id: str) -> BinaryIO:
        _entry, path = self._lookup(tg_file_id)
        return path.open("rb")


class TelegramFileSource(FileSource):
    def get_meta(self, tg_file_id: str) -> dict:
        raise FileSourceError("Telegram file source is not configured")

    def open_stream(self, tg_file_id: str) -> BinaryIO:
        raise FileSourceError("Telegram file source is not configured")


def build_file_source() -> FileSource:
    source = (settings.file_source or "").strip().lower() or "mock"
    if source == "mock":
        return MockFileSource(settings.tg_mock_dir)
    if source == "telegram":
        return TelegramFileSource()
    raise FileSourceError(f"Unknown file source: {source}")
