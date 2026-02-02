import pytest
from httpx import ASGITransport, AsyncClient


def _auth_headers(user_id: int) -> dict:
    from worknotes.core.security import issue_jwt
    return {"Authorization": f"Bearer {issue_jwt(user_id)}"}


async def _seed_user_id() -> int:
    from worknotes.services.user_service import get_or_create_user_by_tg
    user = await get_or_create_user_by_tg(990011, "ru")
    return user.id


@pytest.mark.asyncio
async def test_duplicate_domain_rule_returns_409(app):
    user_id = await _seed_user_id()
    headers = _auth_headers(user_id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "domain": "example.com",
            "mode": "manual",
            "tag_name": "#example",
            "include_subdomains": True,
            "is_pinned": False,
        }
        r1 = await client.post("/api/me/domain_rules", headers=headers, json=payload)
        assert r1.status_code == 200

        r2 = await client.post("/api/me/domain_rules", headers=headers, json=payload)
        assert r2.status_code == 409


@pytest.mark.asyncio
async def test_conflicting_domain_rule_returns_409(app):
    user_id = await _seed_user_id()
    headers = _auth_headers(user_id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        base_payload = {
            "domain": "example.com",
            "mode": "manual",
            "tag_name": "#base",
            "include_subdomains": True,
            "is_pinned": False,
        }
        r1 = await client.post("/api/me/domain_rules", headers=headers, json=base_payload)
        assert r1.status_code == 200

        conflict_payload = {
            "domain": "sub.example.com",
            "mode": "manual",
            "tag_name": "#sub",
            "include_subdomains": False,
            "is_pinned": False,
        }
        r2 = await client.post("/api/me/domain_rules", headers=headers, json=conflict_payload)
        assert r2.status_code == 409
        body = r2.json()
        detail = body.get("detail") if isinstance(body, dict) else None
        assert isinstance(detail, str)
        assert detail.startswith("RULE_CONFLICT")


@pytest.mark.asyncio
async def test_duplicate_file_kind_rule_returns_409(app):
    user_id = await _seed_user_id()
    headers = _auth_headers(user_id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        payload = {
            "file_kind": ".pdf",
            "action": "move_to_domain",
            "target_id": "docs",
        }
        r1 = await client.post("/api/me/file_kind_rules", headers=headers, json=payload)
        assert r1.status_code == 200

        r2 = await client.post("/api/me/file_kind_rules", headers=headers, json=payload)
        assert r2.status_code == 409


@pytest.mark.asyncio
async def test_conflicting_file_kind_rule_returns_409(app):
    user_id = await _seed_user_id()
    headers = _auth_headers(user_id)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        base_payload = {
            "file_kind": ".pdf",
            "action": "move_to_domain",
            "target_id": "docs",
        }
        r1 = await client.post("/api/me/file_kind_rules", headers=headers, json=base_payload)
        assert r1.status_code == 200

        conflict_payload = {
            "file_kind": ".pdf",
            "action": "delete",
            "target_id": "trash",
        }
        r2 = await client.post("/api/me/file_kind_rules", headers=headers, json=conflict_payload)
        assert r2.status_code == 409
        body = r2.json()
        detail = body.get("detail") if isinstance(body, dict) else None
        assert isinstance(detail, str)
        assert detail.startswith("RULE_CONFLICT")
