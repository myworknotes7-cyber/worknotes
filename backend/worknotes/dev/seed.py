from __future__ import annotations

from typing import Iterable

from sqlalchemy import delete, func, select

from worknotes.core.settings import settings
from worknotes.db.models import DomainRule, Note, Tag, User
from worknotes.db.session import SessionLocal

SEED_MARKER = "[seed]"
NR_SEED_MARKER = "[nr-seed]"

SEED_DOMAINS = [
    ("youtube.com", "suggest", "#video", True, True),
    ("docs.google.com", "suggest", "#doc", True, True),
    ("backend.local", "suggest", "#backend", True, True),
]

NR_SEED_DOMAINS = [
    ("conflict-nr-a.example", "#alpha"),
    ("conflict-nr-b.example", "#beta"),
]

USER_TAGS = ["#work", "#idea", "#todo", "#read", "#code"]
SYSTEM_TAGS = ["#video", "#audio", "#photo", "#doc", "#linkfile"]

RULES_PAYLOAD = {
    "auto_video": True,
    "auto_audio": True,
    "auto_photo": True,
    "auto_document": True,
    "auto_link_files": True,
    "link_file_exts": ["pdf", "zip", "mp3", "mp4", "docx", "xlsx"],
}


def _seed_text(text: str) -> str:
    return f"{SEED_MARKER} {text}".strip()


async def _get_or_create_tag(s, user_id: int, name: str) -> tuple[Tag, bool]:
    res = await s.execute(select(Tag).where(Tag.user_id == user_id, Tag.name == name))
    tag = res.scalar_one_or_none()
    if tag:
        return tag, False
    tag = Tag(user_id=user_id, name=name)
    s.add(tag)
    await s.flush()
    return tag, True


async def _ensure_tags(s, user_id: int, names: Iterable[str]) -> tuple[dict[str, Tag], int]:
    out: dict[str, Tag] = {}
    created = 0
    for name in names:
        tag, is_new = await _get_or_create_tag(s, user_id, name)
        out[name] = tag
        if is_new:
            created += 1
    return out, created


async def _create_note(
    s,
    user_id: int,
    note_type: str,
    text: str,
    status: str = "active",
    tags: list[Tag] | None = None,
    mark_seed: bool = True,
) -> Note:
    """
    IMPORTANT (Async SQLAlchemy):
    - Do NOT use note.tags.append(...) / extend(...) after flush.
      It can trigger a lazy-load of the relationship and crash with MissingGreenlet.
    - Instead assign the collection once on a new object BEFORE flush/commit.
    """
    note = Note(
        user_id=user_id,
        type=note_type,
        text=_seed_text(text) if mark_seed else text,
        status=status,
    )

    # Assign relationship collection upfront (no lazy-load on a new Note)
    if tags:
        note.tags = list(tags)

    s.add(note)
    await s.flush()
    return note


async def _totals(s, user_id: int) -> dict:
    active = int(
        (
            await s.execute(
                select(func.count()).select_from(Note).where(Note.user_id == user_id, Note.status == "active")
            )
        ).scalar_one()
    )
    inbox = int(
        (
            await s.execute(
                select(func.count())
                .select_from(Note)
                .where(Note.user_id == user_id, Note.status == "active", ~Note.tags.any())
            )
        ).scalar_one()
    )
    return {"active_notes": active, "inbox_now": inbox}


async def seed_needs_review(user_id: int, reset: bool = False) -> dict:
    if not settings.dev_mode:
        raise RuntimeError("seed_user is DEV-only")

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
                        .where(Note.user_id == user_id, Note.text.ilike(f"%{NR_SEED_MARKER}%"))
                    )
                ).scalar_one()
            )
            if existing > 0:
                totals = await _totals(s, user_id)
                return {"created": created, "updated": updated, "totals": totals}

        # Reset: remove only NR seed data for this user
        if reset:
            await s.execute(delete(Note).where(Note.user_id == user_id, Note.text.ilike(f"%{NR_SEED_MARKER}%")))
            await s.execute(delete(DomainRule).where(DomainRule.user_id == user_id, DomainRule.domain.in_([d for d, _ in NR_SEED_DOMAINS])))
            await s.commit()

        # Rules for conflicting domains
        for domain, tag_name in NR_SEED_DOMAINS:
            res = await s.execute(select(DomainRule).where(DomainRule.user_id == user_id, DomainRule.domain == domain))
            if res.scalar_one_or_none():
                continue
            rule = DomainRule(
                user_id=user_id,
                domain=domain,
                mode="auto",
                tag_name=tag_name,
                include_subdomains=True,
                is_pinned=False,
            )
            s.add(rule)
            created["domain_rules"] += 1

        # Needs-review note (video + multiple domains)
        domain_a, domain_b = NR_SEED_DOMAINS[0][0], NR_SEED_DOMAINS[1][0]
        await _create_note(
            s,
            user_id,
            "video",
            f"{NR_SEED_MARKER} https://{domain_a}/a https://{domain_b}/b",
            mark_seed=False,
        )
        created["inbox_autosort"] = 1

        await s.commit()

        totals = await _totals(s, user_id)
        return {"created": created, "updated": updated, "totals": totals}


async def seed_user(user_id: int, reset: bool = False, dataset: str | None = None) -> dict:
    if not settings.dev_mode:
        raise RuntimeError("seed_user is DEV-only")

    if dataset:
        key = str(dataset).strip().upper()
        if key.startswith("NR"):
            return await seed_needs_review(user_id, reset=reset)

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
