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


async def seed_e2e(user_id: int, reset: bool = True) -> dict:
    if not settings.dev_mode:
        raise RuntimeError("seed_e2e is DEV-only")

    async with SessionLocal() as s:
        res = await s.execute(select(User).where(User.id == user_id))
        user = res.scalar_one()
        if user.rules != RULES_PAYLOAD:
            user.rules = RULES_PAYLOAD
            await s.commit()

        if reset:
            await s.execute(delete(Note).where(Note.user_id == user_id, Note.text.ilike(f"%{E2E_MARKER}%")))
            await s.execute(
                delete(DomainRule).where(
                    DomainRule.user_id == user_id,
                    DomainRule.domain.in_([d for d, _ in E2E_DOMAINS]),
                )
            )
            await s.execute(
                delete(ObservedPattern).where(
                    ObservedPattern.user_id == user_id,
                    ObservedPattern.target_id.in_([d for d, _ in E2E_DOMAINS]),
                )
            )
            await s.execute(
                delete(FileKindRule).where(
                    FileKindRule.user_id == user_id,
                    FileKindRule.file_kind == ".pdf",
                )
            )
            await s.execute(
                delete(Doc).where(
                    Doc.user_id == user_id,
                    Doc.title.ilike(f"%{E2E_MARKER}%"),
                )
            )
            await s.execute(delete(DocFolder).where(DocFolder.user_id == user_id))
            await s.commit()

        for domain, tag_name in E2E_DOMAINS:
            res = await s.execute(
                select(DomainRule).where(DomainRule.user_id == user_id, DomainRule.domain == domain)
            )
            if res.scalar_one_or_none():
                continue
            rule = DomainRule(
                user_id=user_id,
                domain=domain,
                mode="manual",
                tag_name=tag_name,
                include_subdomains=True,
                is_pinned=False,
            )
            s.add(rule)

        sys_tags, _ = await _ensure_tags(s, user_id, ["#photo"])

        photo_note = await _create_note(
            s,
            user_id,
            "photo",
            f"{E2E_MARKER} PHOTO_1 seed",
        )
        photo_note.file_id = "tg_img_1"
        photo_note.file_name = "sample-image.svg"
        photo_note.mime = "image/svg+xml"

        mq_primary = await _create_note(
            s,
            user_id,
            "link",
            f"{E2E_MARKER} MQ_ITEM_1 https://e2e-primary.example/a https://e2e-secondary.example/b https://e2e-primary.example/c",
        )
        mq_secondary = await _create_note(
            s,
            user_id,
            "text",
            f"{E2E_MARKER} MQ_ITEM_2 simple note for manual queue",
        )
        mq_audio = await _create_note(
            s,
            user_id,
            "audio",
            f"{E2E_MARKER} MQ_AUDIO_1 seed",
        )
        mq_audio.file_id = "tg_audio_1"
        mq_audio.file_name = "sample.wav"
        mq_audio.mime = "audio/wav"

        observed_pdf_ids: list[int] = []
        for i in range(5):
            note = await _create_note(
                s,
                user_id,
                "link",
                f"{E2E_MARKER} OBS_PDF_{i + 1} https://e2e-pdf.example/file{i + 1}.pdf",
            )
            observed_pdf_ids.append(int(note.id))

        doc_pdf = Doc(
            user_id=user_id,
            title=f"{E2E_MARKER} Sample PDF",
            kind="pdf",
            mime="application/pdf",
            tg_file_id="tg_pdf_1",
            file_name="sample.pdf",
        )
        doc_text = Doc(
            user_id=user_id,
            title=f"{E2E_MARKER} Small Markdown",
            kind="text",
            mime="text/markdown",
            tg_file_id="tg_txt_1",
            file_name="small.md",
        )
        doc_big = Doc(
            user_id=user_id,
            title=f"{E2E_MARKER} Big Text",
            kind="text",
            mime="text/plain",
            tg_file_id="tg_txt_big",
            file_name="big.txt",
        )
        folder_work = DocFolder(user_id=user_id, name=f"{E2E_MARKER} Work")
        folder_personal = DocFolder(user_id=user_id, name=f"{E2E_MARKER} Personal")

        md_content = "\n".join(
            [
                "# E2E User MD Note",
                "",
                "- item 1",
                "- [ ] todo a",
                "- [x] done b",
                "",
                "> quote line",
                "",
                "`inline code`",
                "",
                "```bash",
                "echo \"hello\"",
                "```",
                "",
                "Link: https://example.com",
                "",
            ]
        )
        txt_content = "E2E User TXT Note\nLine 2\nLine 3\n"

        doc_user_md = Doc(
            user_id=user_id,
            title=f"{E2E_MARKER} User MD Note",
            kind="text",
            mime="text/markdown",
            tg_file_id=None,
            file_name="note.md",
            content=md_content,
            folder=folder_work,
        )
        doc_user_txt = Doc(
            user_id=user_id,
            title=f"{E2E_MARKER} User TXT Note",
            kind="text",
            mime="text/plain",
            tg_file_id=None,
            file_name="note.txt",
            content=txt_content,
            folder_id=None,
        )

        s.add_all([
            doc_pdf,
            doc_text,
            doc_big,
            folder_work,
            folder_personal,
            doc_user_md,
            doc_user_txt,
        ])

        await s.commit()

        return {
            "manual_queue": {
                "ids": [int(mq_primary.id), int(mq_secondary.id), int(mq_audio.id)],
                "primary_domain": "e2e-primary.example",
                "primary_id": int(mq_primary.id),
                "photo_id": int(photo_note.id),
            },
            "observed_pdf": {"ids": observed_pdf_ids},
            "docs": {
                "pdf_id": int(doc_pdf.id),
                "text_id": int(doc_text.id),
                "big_text_id": int(doc_big.id),
            },
            "user_folders": {
                "work_id": int(folder_work.id),
                "personal_id": int(folder_personal.id),
            },
            "user_docs": {
                "md_id": int(doc_user_md.id),
                "txt_id": int(doc_user_txt.id),
            },
            "meta": {
                "seed_version": E2E_SEED_VERSION,
                "created_at": datetime.utcnow().isoformat(),
            },
        }
