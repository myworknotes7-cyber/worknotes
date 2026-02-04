from __future__ import annotations

from sqlalchemy import delete, func, select

from worknotes.core.settings import settings
from worknotes.db.models import DomainRule, Note, User
from worknotes.db.session import SessionLocal
from worknotes.dev.seed_common import (
    SEED_MARKER,
    SEED_DOMAINS,
    RULES_PAYLOAD,
    SYSTEM_TAGS,
    USER_TAGS,
    _ensure_tags,
    _create_note,
    _totals,
)
from worknotes.dev.seed_datasets import seed_needs_review, seed_large, seed_file_types
from worknotes.dev.seed_e2e import seed_e2e

async def seed_user(user_id: int, reset: bool = False, dataset: str | None = None) -> dict:
    if not settings.dev_mode:
        raise RuntimeError("seed_user is DEV-only")

    if dataset:
        key = str(dataset).strip().upper()
        if key.startswith("NR"):
            return await seed_needs_review(user_id, reset=reset)
        if key in {"LARGE", "BIG", "FULL"}:
            return await seed_large(user_id, reset=reset)
        if key in {"FILES", "FILE_TYPES", "FILETYPES"}:
            return await seed_file_types(user_id, reset=reset)

    created = {
        "video": 0,
        "audio": 0,
        "photo": 0,
        "doc": 0,
        "linkfile": 0,
        "inbox_manual": 0,
        "inbox_autosort": 0,
        "archived": 0,
        "deleted": 0,
        "user_tags": 0,
        "domain_rules": 0,
    }
    updated = {"rules": False}

    async with SessionLocal() as s:
        res = await s.execute(select(User).where(User.id == user_id))
        user = res.scalar_one()

        # Ensure rules are set (used by autosort logic)
        if user.rules != RULES_PAYLOAD:
            user.rules = RULES_PAYLOAD
            updated["rules"] = True
            await s.commit()

        # Idempotency check (skip if already seeded)
        if not reset:
            existing = int(
                (
                    await s.execute(
                        select(func.count())
                        .select_from(Note)
                        .where(Note.user_id == user_id, Note.text.ilike(f"%{SEED_MARKER}%"))
                    )
                ).scalar_one()
            )
            if existing > 0:
                totals = await _totals(s, user_id)
                return {"created": created, "updated": updated, "totals": totals}

        # Reset: remove only seed data for this user
        if reset:
            await s.execute(delete(Note).where(Note.user_id == user_id, Note.text.ilike(f"%{SEED_MARKER}%")))
            await s.execute(
                delete(DomainRule).where(
                    DomainRule.user_id == user_id,
                    DomainRule.domain.in_([d for d, *_ in SEED_DOMAINS]),
                )
            )
            await s.commit()

        # Tags (system + user)
        sys_tags, _ = await _ensure_tags(s, user_id, SYSTEM_TAGS)
        user_tags, created_user_tags = await _ensure_tags(s, user_id, USER_TAGS)
        created["user_tags"] = created_user_tags

        # Domain rules (suggest)
        for domain, mode, tag_name, include_subdomains, is_pinned in SEED_DOMAINS:
            res = await s.execute(select(DomainRule).where(DomainRule.user_id == user_id, DomainRule.domain == domain))
            if res.scalar_one_or_none():
                continue
            rule = DomainRule(
                user_id=user_id,
                domain=domain,
                mode=mode,
                tag_name=tag_name,
                include_subdomains=include_subdomains,
                is_pinned=is_pinned,
            )
            s.add(rule)
            created["domain_rules"] += 1

        # A) Tagged active notes
        for i in range(6):
            await _create_note(s, user_id, "video", f"Video clip {i + 1}", tags=[sys_tags["#video"]])
        created["video"] = 6

        for i in range(4):
            ntype = "audio" if i < 2 else "voice"
            await _create_note(s, user_id, ntype, f"Audio snippet {i + 1}", tags=[sys_tags["#audio"]])
        created["audio"] = 4

        for i in range(8):
            await _create_note(s, user_id, "photo", f"Photo note {i + 1}", tags=[sys_tags["#photo"]])
        created["photo"] = 8

        for i in range(7):
            await _create_note(s, user_id, "document", f"Document note {i + 1}", tags=[sys_tags["#doc"]])
        created["doc"] = 7

        linkfile_urls = [
            "https://example.com/file1.pdf",
            "https://example.com/archive.zip",
            "https://example.com/track.mp3",
            "https://example.com/video.mp4",
            "https://example.com/report.docx",
        ]
        for url in linkfile_urls:
            await _create_note(s, user_id, "link", url, tags=[sys_tags["#linkfile"]])
        created["linkfile"] = 5

        # B) Manual inbox (untagged)
        text_notes = [
            "Short note about groceries.",
            "Checklist:\n- item one\n- item two\n- item three",
            "A longer note describing a meeting summary and action items.",
            "Markdown sample:\n# Title\n- bullet\n- bullet",
            "Code sample:\n```\nprint('hello')\n```",
            "Idea dump: build a reading workflow and weekly review.",
        ]
        for txt in text_notes:
            await _create_note(s, user_id, "text", txt)

        for i in range(2):
            await _create_note(s, user_id, "other", f"Misc note {i + 1}")

        manual_links = [
            "https://youtube.com/watch?v=seed001",
            "https://youtube.com/watch?v=seed002",
            "https://docs.google.com/document/d/seed001",
            "https://docs.google.com/document/d/seed002",
            "https://files.example.com/seed1.pdf",
            "https://files.example.com/seed2.pdf",
            "https://files.example.com/seed3.pdf",
            "https://files.example.com/seed4.pdf",
            "https://files.example.com/seed5.pdf",
        ]
        for url in manual_links:
            await _create_note(s, user_id, "link", url)

        saved_messages = [
            "Invoice from finance: report.pdf",
            "Voice memo file: interview.mp3",
            "Image drop: IMG_2048.png",
            "Backup archive: backup_2024.zip",
            "Contract draft.docx for review",
            "Budget sheet.xlsx Q4",
            "https://files.example.com/report.pdf",
            "https://cdn.example.net/audio/track.mp3",
            "https://media.example.org/images/photo.jpg",
        ]
        for text in saved_messages:
            await _create_note(s, user_id, "text", text)

        created["inbox_manual"] = 12 + len(saved_messages) + len(manual_links)

        # C) Inbox for autosort (untagged)
        autosort_notes = [
            ("video", "https://youtube.com/watch?v=auto001"),
            ("video", "https://youtube.com/watch?v=auto002"),
            ("audio", "Audio memo 1"),
            ("audio", "Audio memo 2"),
            ("photo", "Photo item 1"),
            ("photo", "Photo item 2"),
            ("document", "Spec draft 1"),
            ("document", "Spec draft 2"),
            ("link", "https://example.com/autosort.pdf"),
            ("link", "https://example.com/autosort.zip"),
            # Needs-review seed: two domains with different rules.
            ("link", "https://youtube.com/watch?v=conflict001 https://docs.google.com/document/d/conflict001"),
        ]
        for ntype, txt in autosort_notes:
            await _create_note(s, user_id, ntype, txt)
        created["inbox_autosort"] = 11

        # D) Archived / deleted
        for i in range(3):
            await _create_note(
                s,
                user_id,
                "text",
                f"Archived note {i + 1}",
                status="archived",
                tags=[user_tags["#work"]] if i == 0 else None,
            )
        for i in range(3):
            await _create_note(s, user_id, "photo", f"Archived photo {i + 4}", status="archived")
        created["archived"] = 6

        for i in range(3):
            tags = [user_tags["#read"]] if i == 1 else None
            await _create_note(s, user_id, "text", f"Deleted note {i + 1}", status="deleted", tags=tags)
        created["deleted"] = 3

        await s.commit()

        totals = await _totals(s, user_id)
        return {"created": created, "updated": updated, "totals": totals}


