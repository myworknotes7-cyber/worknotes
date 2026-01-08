from pydantic import BaseModel, Field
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
    created_at: str
    is_pinned: bool
    status: str
    tags: list[str] = []
    suggested_tag: Optional[str] = None
    suggested_domain: Optional[str] = None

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

class AutoSortStats(BaseModel):
    total: int
    video: int = 0
    audio: int = 0
    photo: int = 0
    document: int = 0
    linkfile: int = 0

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
