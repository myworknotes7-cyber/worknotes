import pytest
from fastapi.testclient import TestClient


def _get_dev_token(client: TestClient) -> str:
    resp = client.post("/api/dev/token")
    resp.raise_for_status()
    return resp.json()["access_token"]


def _note_in_pinned_list(client: TestClient, headers: dict, note_id: int) -> bool:
    """Return True if note_id exists anywhere in the pinned=true list (paginate safely)."""
    page = 1
    page_size = 100  # keep conservative in case API caps page_size

    while True:
        resp = client.get(
            "/api/notes",
            params={"status": "active", "pinned": True, "page": page, "page_size": page_size},
            headers=headers,
        )
        resp.raise_for_status()
        data = resp.json()
        items = data.get("items", []) or []
        if any(it.get("id") == note_id for it in items):
            return True

        total = int(data.get("total", 0) or 0)
        if page * page_size >= total:
            return False
        page += 1


def test_pin_toggle_and_pinned_filter(app):
    """Deterministic pin toggle test.

    - Does not assume initial pin state.
    - Verifies that toggle flips state.
    - Verifies pinned filter reflects the state (across pagination).
    """
    client = TestClient(app)
    token = _get_dev_token(client)
    headers = {"Authorization": f"Bearer {token}"}

    # Deterministic dataset for this user (best effort).
    resp = client.post("/api/dev/seed", params={"reset": True}, headers=headers)
    assert resp.status_code == 200

    # Pick a video note (prefer unpinned to make the first toggle go True).
    resp = client.get("/api/boxes/video", params={"limit": 200, "offset": 0}, headers=headers)
    resp.raise_for_status()
    items = resp.json().get("items", []) or []
    assert items, "Expected at least one video note after seed"

    pick = next((x for x in items if not bool(x.get("is_pinned"))), items[0])
    note_id = int(pick["id"])
    initial_is_pinned = bool(pick.get("is_pinned"))

    # Toggle 1: should flip state
    resp = client.post(f"/api/notes/{note_id}/pin/toggle", headers=headers)
    resp.raise_for_status()
    after_1 = bool(resp.json()["is_pinned"])
    assert after_1 is (not initial_is_pinned)

    assert _note_in_pinned_list(client, headers, note_id) is after_1

    # Toggle 2: should return to original state
    resp = client.post(f"/api/notes/{note_id}/pin/toggle", headers=headers)
    resp.raise_for_status()
    after_2 = bool(resp.json()["is_pinned"])
    assert after_2 is initial_is_pinned

    assert _note_in_pinned_list(client, headers, note_id) is after_2
