from dataclasses import dataclass

from worknotes.schemas import UserRules
from worknotes.services.autosort_engine import build_autosort_plan


@dataclass
class TagStub:
    name: str


@dataclass
class NoteStub:
    id: int
    type: str
    text: str | None
    tags: list[TagStub]


@dataclass
class RuleStub:
    id: int
    domain: str
    tag_name: str
    include_subdomains: bool = True
    mode: str = "auto"


def _plan_item(note: NoteStub, rules: list[RuleStub]):
    plan = build_autosort_plan([note], rules, UserRules())
    return plan["items"][0]


def test_alias_youtu_be():
    note = NoteStub(id=1, type="link", text="Watch https://youtu.be/abc123", tags=[])
    rules = [RuleStub(id=10, domain="youtube.com", tag_name="#video")]
    item = _plan_item(note, rules)
    assert item["primary_domain"] == "youtube.com"
    assert item["matched_rule"]["domain"] == "youtube.com"
    assert item["reason"] == "alias_applied"
    assert "#video" in item["tags_to_add"]


def test_punctuation_around_urls():
    note = NoteStub(id=2, type="link", text="See (https://example.com/path), ok", tags=[])
    item = _plan_item(note, [])
    assert item["detected_urls"] == ["https://example.com/path"]
    assert item["primary_domain"] == "example.com"


def test_multiple_domains_conflict_needs_review():
    note = NoteStub(
        id=3,
        type="link",
        text="https://youtube.com/a https://github.com/b",
        tags=[],
    )
    rules = [
        RuleStub(id=1, domain="youtube.com", tag_name="#video"),
        RuleStub(id=2, domain="github.com", tag_name="#code"),
    ]
    item = _plan_item(note, rules)
    assert item["needs_review"] is True
    assert item["reason"] == "multiple_domains_first_in_text"


def test_longest_match_rule_priority():
    note = NoteStub(id=4, type="link", text="https://video.example.com/watch", tags=[])
    rules = [
        RuleStub(id=1, domain="example.com", tag_name="#root", include_subdomains=True),
        RuleStub(id=2, domain="video.example.com", tag_name="#video", include_subdomains=True),
    ]
    item = _plan_item(note, rules)
    assert item["matched_rule"]["domain"] == "video.example.com"


def test_idempotent_tags_skip_existing_domain_tag():
    note = NoteStub(
        id=5,
        type="link",
        text="https://youtube.com/watch?v=123",
        tags=[TagStub(name="#video")],
    )
    rules = [RuleStub(id=10, domain="youtube.com", tag_name="#video")]
    item = _plan_item(note, rules)
    assert item["matched_rule"]["domain"] == "youtube.com"
    assert "#video" not in item["tags_to_add"]


def test_primary_domain_tie_breaker_first_in_text():
    note = NoteStub(
        id=6,
        type="link",
        text="https://first.example https://second.example",
        tags=[],
    )
    item = _plan_item(note, [])
    assert item["primary_domain"] == "first.example"
    assert item["reason"] == "multiple_domains_first_in_text"
