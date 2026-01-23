from dataclasses import dataclass

from worknotes.schemas import UserRules
from worknotes.services.autosort_engine import build_autosort_plan


@dataclass
class DummyRule:
    id: int
    domain: str
    tag_name: str
    mode: str
    include_subdomains: bool = True


@dataclass
class DummyNote:
    id: int
    type: str
    text: str
    tags: list[str]


def test_preview_includes_rule_modes():
    rules = [
        DummyRule(id=1, domain="example.com", tag_name="#alpha", mode="suggest"),
        DummyRule(id=2, domain="example.org", tag_name="#beta", mode="manual"),
    ]
    note = DummyNote(
        id=101,
        type="link",
        text="https://example.com/a https://example.org/b",
        tags=[],
    )
    plan = build_autosort_plan([note], rules, UserRules())
    assert plan["items"], "Expected preview items"

    item = plan["items"][0]
    matched = item.get("matched_rule") or {}
    assert matched.get("mode") == "suggest"

    candidates = item.get("candidate_rules") or []
    modes = {c.get("rule_id"): c.get("mode") for c in candidates}
    assert modes.get("1") == "suggest"
    assert modes.get("2") == "manual"
