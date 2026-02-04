from __future__ import annotations

from worknotes.dev.seed_common import (
    E2E_MARKER,
    E2E_SEED_VERSION,
    E2E_DOMAINS,
    RULES_PAYLOAD,
    _create_note,
    _ensure_tags,
    _seed_text,
    _totals,
    SessionLocal,
    settings,
    User,
    Note,
    DomainRule,
    ObservedPattern,
    FileKindRule,
    Doc,
    DocFolder,
    delete,
    select,
    func,
    datetime,
)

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
