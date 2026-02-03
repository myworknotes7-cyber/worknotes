from pydantic import BaseModel, Field, root_validator
from typing import Literal, Optional

NoteType = Literal["text","link","photo","document","voice","audio","video","other"]
BoxId = Literal["inbox","video","audio","photo","doc","linkfile","archived","deleted"]

class UserOut(BaseModel):
    id: int
    locale: str

class AuthResponse(BaseModel):
    access_token: str
    user: UserOut

class DomainRuleIn(BaseModel):
    domain: str
    mode: Literal["auto","suggest","manual"] = "manual"
    tag_name: str
    include_subdomains: bool = True
    is_pinned: bool = True

class DomainRuleOut(DomainRuleIn):
    id: int
    created_at: str

class FileKindRuleIn(BaseModel):
    file_kind: str
    action: Literal["move_to_domain", "move_to_inbox", "delete"] = "move_to_domain"
    target_id: str

class FileKindRuleOut(FileKindRuleIn):
    id: int
    created_at: str


class DocMetaOut(BaseModel):
    id: int
    title: str
    kind: Literal["pdf", "text", "other"]
    mime: str
    updated_at: str
    tg_file_id: Optional[str] = None
    has_local_content: bool = False
    size_bytes: Optional[int] = None
    folder_id: Optional[int] = None


class DocContentResponse(BaseModel):
    mode: Literal["editable", "readonly"]
    content: Optional[str] = None
    size_bytes: Optional[int] = None
    version: Optional[int] = None


class DocContentUpdateBody(BaseModel):
    content: str
    version: Optional[int] = None
    content_version: Optional[int] = None

    @root_validator(pre=True)
    def _normalize_version(cls, values):
        if values.get("version") is None and values.get("content_version") is not None:
            values["version"] = values.get("content_version")
        return values


class DocContentUpdateResponse(BaseModel):
    ok: bool = True
    version: int
    updated_at: str


class UserFolderOut(BaseModel):
    id: int
    name: str
    sort_order: int = 0


class UserFoldersResponse(BaseModel):
    items: list[UserFolderOut]


class CreateFolderBody(BaseModel):
    name: str


class RenameFolderBody(BaseModel):
    name: str


class DeleteFolderResponse(BaseModel):
    ok: bool = True
    unassigned_docs: int = 0


class UserDocListItem(BaseModel):
    id: int
    title: str
    mime: str
    updated_at: str
    folder_id: Optional[int] = None


class UserDocsResponse(BaseModel):
    items: list[UserDocListItem]
    total: int


class CreateUserDocBody(BaseModel):
    title: Optional[str] = None
    format: Literal["md", "txt"]
    folder_id: Optional[int] = None


class CreateUserDocResponse(BaseModel):
    id: int


class PatchUserDocBody(BaseModel):
    title: Optional[str] = None
    folder_id: Optional[int] = None


class PatchUserDocResponse(BaseModel):
    ok: bool = True

FolderMatcherType = Literal["domain", "file_ext", "mime"]


class NoteFolderOut(BaseModel):
    id: int
    name: str
    matcher_type: FolderMatcherType
    matcher_value: str
    created_at: str


class NoteFoldersResponse(BaseModel):
    items: list[NoteFolderOut]


class CreateNoteFolderBody(BaseModel):
    name: str
    matcher_type: FolderMatcherType
    matcher_value: str


class PatchNoteFolderBody(BaseModel):
    name: Optional[str] = None
    matcher_type: Optional[FolderMatcherType] = None
    matcher_value: Optional[str] = None


class NoteFolderDeleteResponse(BaseModel):
    ok: bool = True
    unassigned_notes: int = 0


class ObservedPatternTarget(BaseModel):
    id: str
    title: str


class ObservedPatternSuggestion(BaseModel):
    id: int
    file_kind: str
    action: Literal["move_to_domain", "move_to_inbox", "delete", "move_to_folder"]
    target: ObservedPatternTarget
    count: int

class PinnedDomainFolder(BaseModel):
    id: int
    domain: str
    tag_name: str
    count: int

class NoteOut(BaseModel):
    id: int
    type: NoteType
    text_preview: str = ""
    url: Optional[str] = None
    file_name: Optional[str] = None
    mime: Optional[str] = None
    created_at: str
    is_pinned: bool
    status: str
    tags: list[str] = []
    suggested_tag: Optional[str] = None
    suggested_domain: Optional[str] = None
    folder_id: Optional[int] = None
    content_status: Optional[Literal["processing", "ready"]] = None

class InboxNextResponse(BaseModel):
    note: Optional[NoteOut]
    remaining_count: int

class InboxCountResponse(BaseModel):
    count: int

class TagOut(BaseModel):
    id: int
    name: str

class PinToggleResponse(BaseModel):
    is_pinned: bool

class OkResponse(BaseModel):
    ok: bool = True

class DeleteAllResponse(BaseModel):
    ok: bool = True
    deleted: int

class AddTagBody(BaseModel):
    tag_name: str

class RemoveTagBody(BaseModel):
    tag_name: str

class UserRules(BaseModel):
    auto_video: bool = True
    auto_audio: bool = True
    auto_photo: bool = False
    auto_document: bool = False
    auto_link_files: bool = False
    link_file_exts: list[str] = Field(default_factory=lambda: ["pdf", "zip", "mp3", "mp4"])
    observed_pattern_mutes: list[str] = Field(default_factory=list)

class AutoSortStats(BaseModel):
    total: int
    video: int = 0
    audio: int = 0
    photo: int = 0
    document: int = 0
    linkfile: int = 0


class AutoSortPlanItemRule(BaseModel):
    rule_id: Optional[int] = None
    name: Optional[str] = None
    domain: Optional[str] = None
    mode: Optional[Literal["auto", "suggest", "manual"]] = None


class AutoSortCandidateRule(BaseModel):
    rule_id: str
    title: Optional[str] = None
    match_domain: str
    tags: list[str] = Field(default_factory=list)
    mode: Optional[Literal["auto", "suggest", "manual"]] = None


class AutoSortPlanItem(BaseModel):
    note_id: Optional[int] = None
    links: Optional[list[str]] = None
    detected_urls: Optional[list[str]] = None
    domains_raw: list[str] = Field(default_factory=list)
    domains_norm: list[str] = Field(default_factory=list)
    primary_domain: Optional[str] = None
    candidates_domains: list[str] = Field(default_factory=list)
    candidate_rules: list[AutoSortCandidateRule] = Field(default_factory=list)
    matched_rule: Optional[AutoSortPlanItemRule] = None
    selected_rule_id: Optional[str] = None
    tags_to_add: list[str] = Field(default_factory=list)
    system_tags_to_add: list[str] = Field(default_factory=list)
    domain_tags_to_add: list[str] = Field(default_factory=list)
    confidence: float = 0.0
    conflict_reason: Optional[Literal["MULTI_DOMAIN", "MULTI_RULE", "CONFLICT_TAGS"]] = None
    explanations: list[str] = Field(default_factory=list)
    needs_review: bool = False
    reason: str = ""
    ignored: bool = False


class AutoSortPreviewSummary(BaseModel):
    ready: int
    needs_review: int
    no_changes: int
    by_rule: dict[str, int] = Field(default_factory=dict)


class AutoSortPreviewBody(BaseModel):
    include_tagged: bool = False
    include_ignored: bool = False
    limit: Optional[int] = None
    offset: Optional[int] = None


class AutoSortPreviewResponse(BaseModel):
    plan_id: str
    created_at: str
    items: list[AutoSortPlanItem]
    summary: AutoSortPreviewSummary


class AutoSortApplyBody(BaseModel):
    plan_id: str
    note_ids: Optional[list[int]] = None
    apply_needs_review: bool = False


class AutoSortApplyResponse(BaseModel):
    run_id: str
    applied_count: int
    skipped_count: int
    by_rule: dict[str, int] = Field(default_factory=dict)
    by_tag: dict[str, int] = Field(default_factory=dict)


class AutoSortResolveApplyBody(BaseModel):
    note_id: int
    chosen_domain: str
    chosen_rule_id: Optional[str] = None
    apply_system_tags: bool = True
    remember_primary_domain: bool = False


class AutoSortResolveApplyResponse(BaseModel):
    run_id: str
    applied: bool
    added_tags: list[str] = Field(default_factory=list)
    already_present: list[str] = Field(default_factory=list)
    note_id: int


class AutoSortUndoBody(BaseModel):
    run_id: Optional[str] = None


class AutoSortUndoResponse(BaseModel):
    undone_count: int
    by_tag: dict[str, int] = Field(default_factory=dict)


class AutoSortIgnoreBody(BaseModel):
    note_id: int
    ignored: bool = True


class AutoSortIgnoreBulkBody(BaseModel):
    note_ids: list[int]
    ignored: bool = True


class AutoSortIgnoreBulkResponse(BaseModel):
    ok: bool = True
    updated_count: int


class AutoSortQuickApplyResponse(AutoSortStats):
    run_id: Optional[str] = None
    applied_count: int = 0
    skipped_count: int = 0

class BoxesSummary(BaseModel):
    inbox: int
    video: int
    audio: int
    photo: int
    doc: int
    linkfile: int
    archived: int
    deleted: int

class NotesPage(BaseModel):
    items: list[NoteOut]
    total: int
    offset: int
    limit: int


# --- Manual inbox flow (notes list + PATCH tags) ---
class NotesListResponse(BaseModel):
    items: list[NoteOut]
    total: int
    page: int
    page_size: int


class NotePatchBody(BaseModel):
    tags: list[str] = Field(default_factory=list)


class MoveNoteToFolderBody(BaseModel):
    folder_id: Optional[int] = None


class BulkActionBody(BaseModel):
    action: Literal["archive","add_tag"]
    note_ids: list[int]
    tag_name: Optional[str] = None

class BulkActionResult(BaseModel):
    ok: bool = True
    updated: int



class SubscriptionOut(BaseModel):
    provider: str
    plan: str
    status: str
    current_period_end: Optional[str] = None

class CheckoutLinksOut(BaseModel):
    telegram_url: Optional[str] = None
    web_url: Optional[str] = None


class SeedCreated(BaseModel):
    video: int
    audio: int
    photo: int
    doc: int
    linkfile: int
    inbox_manual: int
    inbox_autosort: int
    archived: int
    deleted: int
    user_tags: int
    domain_rules: int


class SeedUpdated(BaseModel):
    rules: bool


class SeedTotals(BaseModel):
    active_notes: int
    inbox_now: int


class SeedStats(BaseModel):
    created: SeedCreated
    updated: SeedUpdated
    totals: SeedTotals


class SeedE2EManualQueue(BaseModel):
    ids: list[int]
    primary_domain: str
    primary_id: int
    photo_id: int


class SeedE2EObservedPdf(BaseModel):
    ids: list[int]


class SeedE2EDocs(BaseModel):
    pdf_id: int
    text_id: int
    big_text_id: int


class SeedE2EUserFolders(BaseModel):
    work_id: int
    personal_id: int


class SeedE2EUserDocs(BaseModel):
    md_id: int
    txt_id: int


class SeedE2EMeta(BaseModel):
    seed_version: str
    created_at: str


class SeedE2EResponse(BaseModel):
    manual_queue: SeedE2EManualQueue
    observed_pdf: SeedE2EObservedPdf
    docs: SeedE2EDocs
    user_folders: SeedE2EUserFolders
    user_docs: SeedE2EUserDocs
    meta: SeedE2EMeta
