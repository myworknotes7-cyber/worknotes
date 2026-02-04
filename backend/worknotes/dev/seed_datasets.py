from __future__ import annotations

from worknotes.dev.seed_common import (
    NR_SEED_MARKER,
    SEED_MARKER,
    FILES_SEED_MARKER,
    SEED_DOMAINS,
    NR_SEED_DOMAINS,
    USER_TAGS,
    LARGE_USER_TAGS,
    SYSTEM_TAGS,
    RULES_PAYLOAD,
    _create_note,
    _ensure_tags,
    _get_or_create_tag,
    _seed_text,
    _totals,
    SessionLocal,
    settings,
    Note,
    User,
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

async def seed_large(user_id: int, reset: bool = False) -> dict:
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
        user_tags, created_user_tags = await _ensure_tags(s, user_id, LARGE_USER_TAGS)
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

        # A) Tagged active notes (system boxes)
        for i in range(12):
            await _create_note(
                s,
                user_id,
                "video",
                f"Video seed {i + 1}",
                tags=[sys_tags["#video"]],
                is_pinned=(i < 2),
            )
        created["video"] = 12

        for i in range(12):
            ntype = "audio" if i < 8 else "voice"
            await _create_note(
                s,
                user_id,
                ntype,
                f"Audio seed {i + 1}",
                tags=[sys_tags["#audio"]],
                is_pinned=(i == 0),
            )
        created["audio"] = 12

        for i in range(12):
            await _create_note(s, user_id, "photo", f"Photo seed {i + 1}", tags=[sys_tags["#photo"]])
        created["photo"] = 12

        for i in range(12):
            await _create_note(s, user_id, "document", f"Doc seed {i + 1}", tags=[sys_tags["#doc"]])
        created["doc"] = 12

        for i in range(12):
            await _create_note(
                s,
                user_id,
                "link",
                f"https://files.example.com/seed/{i + 1}.pdf",
                tags=[sys_tags["#linkfile"]],
            )
        created["linkfile"] = 12

        # B) Manual inbox (untagged, no URL)
        base_texts = [
            "Daily log: review backlog and prioritize tasks.",
            "Meeting notes: sync with design and product.",
            "Idea: build weekly review template for planning.",
            "Checklist:\n- build\n- test\n- deploy\n- verify",
            "Draft: onboarding steps for new users.",
            "Notes on UX improvements from last sprint.",
            "Action items: finalize copy, update layout, ship.",
            "Thoughts: reduce friction in tag assignment flow.",
            "Reminder: update analytics dashboard for MVP.",
            "Retro: focus on reliability and speed.",
        ]
        manual_count = 0
        for txt in base_texts:
            await _create_note(s, user_id, "text", txt)
            manual_count += 1
        for i in range(60):
            await _create_note(s, user_id, "text", f"Manual inbox note {i + 1}")
            manual_count += 1
        created["inbox_manual"] = manual_count

        # C) Inbox with URLs for autosort preview
        domains = [
            "youtube.com",
            "docs.google.com",
            "github.com",
            "arxiv.org",
            "news.ycombinator.com",
            "medium.com",
            "backend.local",
            "example.com",
            "cdn.example.net",
            "files.example.com",
            "media.example.org",
            "podcasts.example.com",
        ]
        autosort_count = 0
        for domain in domains:
            for i in range(18):
                await _create_note(
                    s,
                    user_id,
                    "link",
                    f"https://{domain}/seed/{i + 1}",
                )
                autosort_count += 1

        # Needs-review conflicts: multiple domains in one note
        conflict_pairs = [
            ("youtube.com", "docs.google.com"),
            ("github.com", "arxiv.org"),
            ("news.ycombinator.com", "medium.com"),
        ]
        for idx, (domain_a, domain_b) in enumerate(conflict_pairs, start=1):
            await _create_note(
                s,
                user_id,
                "link",
                f"https://{domain_a}/conflict/{idx} https://{domain_b}/conflict/{idx}",
            )
            autosort_count += 1

        created["inbox_autosort"] = autosort_count

        # D) Archived / deleted
        for i in range(8):
            tags = [user_tags["#work"]] if i == 0 else None
            await _create_note(s, user_id, "text", f"Archived note {i + 1}", status="archived", tags=tags)
        for i in range(6):
            await _create_note(s, user_id, "photo", f"Archived photo {i + 1}", status="archived")
        created["archived"] = 14

        for i in range(5):
            tags = [user_tags["#read"]] if i == 2 else None
            await _create_note(s, user_id, "text", f"Deleted note {i + 1}", status="deleted", tags=tags)
        created["deleted"] = 5

        await s.commit()

        totals = await _totals(s, user_id)
        return {"created": created, "updated": updated, "totals": totals}

async def seed_file_types(user_id: int, reset: bool = False) -> dict:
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

        if user.rules != RULES_PAYLOAD:
            user.rules = RULES_PAYLOAD
            updated["rules"] = True
            await s.commit()

        if not reset:
            existing = int(
                (
                    await s.execute(
                        select(func.count())
                        .select_from(Note)
                        .where(Note.user_id == user_id, Note.text.ilike(f"%{FILES_SEED_MARKER}%"))
                    )
                ).scalar_one()
            )
            if existing > 0:
                totals = await _totals(s, user_id)
                return {"created": created, "updated": updated, "totals": totals}

        if reset:
            await s.execute(delete(Note).where(Note.user_id == user_id, Note.text.ilike(f"%{FILES_SEED_MARKER}%")))
            await s.commit()

        sys_tags, _ = await _ensure_tags(s, user_id, SYSTEM_TAGS)
        user_tags, created_user_tags = await _ensure_tags(s, user_id, USER_TAGS)
        created["user_tags"] = created_user_tags

        file_samples = [
            ("document", "invoice-2025.pdf", "application/pdf", "#work", "https://docs.example.com/invoices/2025"),
            ("document", "product-spec.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "#work", "https://docs.example.com/specs"),
            ("document", "budget-2025.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "#work", "https://docs.example.com/budget"),
            ("document", "slides-q4.pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "#plan", "https://slides.example.com/q4"),
            ("document", "contract-final.pdf", "application/pdf", "#read", "https://legal.example.com/contracts"),
            ("photo", "mockup-hero.png", "image/png", "#design", "https://cdn.example.com/images/mockup"),
            ("photo", "diagram-architecture.svg", "image/svg+xml", "#docs", "https://cdn.example.com/diagrams/arch"),
            ("photo", "photo-asset.jpg", "image/jpeg", "#idea", "https://media.example.com/photos/asset"),
            ("audio", "interview-clip.mp3", "audio/mpeg", "#work", "https://media.example.com/audio/interview"),
            ("audio", "voice-note.wav", "audio/wav", "#idea", "https://media.example.com/audio/voice"),
            ("video", "demo-cut.mp4", "video/mp4", "#mvp", "https://media.example.com/video/demo"),
            ("document", "email-thread.eml", "message/rfc822", "#read", "https://mail.example.com/thread/123"),
            ("document", "archive.zip", "application/zip", "#work", "https://files.example.com/archive/seed"),
            ("document", "data.csv", "text/csv", "#research", "https://data.example.com/datasets/seed"),
            ("document", "notes.txt", "text/plain", "#todo", "https://files.example.com/notes/seed"),
            ("document", "README.md", "text/markdown", "#code", "https://github.com/example/repo"),
            ("document", "report.rtf", "application/rtf", "#docs", "https://docs.example.com/reports/rtf"),
            ("document", "scan.tiff", "image/tiff", "#work", "https://cdn.example.com/scans/scan"),
            ("document", "presentation.key", "application/x-iwork-keynote-sffkey", "#plan", "https://docs.example.com/keynote"),
            ("document", "sketch.sketch", "application/octet-stream", "#design", "https://assets.example.com/sketch"),
        ]

        inbox_count = 0
        for idx, (note_type, file_name, mime, tag, url) in enumerate(file_samples, start=1):
            note = Note(
                user_id=user_id,
                type=note_type,
                text=_seed_text(f"{FILES_SEED_MARKER} {file_name} {url}"),
                file_id=None,
                file_name=file_name,
                mime=mime,
                status="active",
            )
            if tag in user_tags:
                note.tags = [user_tags[tag]]
            s.add(note)
            inbox_count += 1

        extra_urls = [
            "https://example.com/files/sample.pdf",
            "https://example.com/files/sample.png",
            "https://example.com/files/sample.docx",
            "https://example.com/files/sample.xls",
            "https://example.com/files/sample.eml",
            "https://example.com/files/sample.txt",
        ]
        for url in extra_urls:
            await _create_note(s, user_id, "link", f"{FILES_SEED_MARKER} {url}", tags=[sys_tags["#linkfile"]])
            inbox_count += 1

        created["inbox_manual"] = inbox_count
        created["doc"] = len([s for s in file_samples if s[0] == "document"])
        created["photo"] = len([s for s in file_samples if s[0] == "photo"])
        created["audio"] = len([s for s in file_samples if s[0] == "audio"])
        created["video"] = len([s for s in file_samples if s[0] == "video"])
        created["linkfile"] = len(extra_urls)

        await s.commit()

        totals = await _totals(s, user_id)
        return {"created": created, "updated": updated, "totals": totals}
