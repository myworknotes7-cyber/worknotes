from sqlalchemy import select, update
from worknotes.db.models import User
from worknotes.db.session import SessionLocal
from worknotes.schemas import UserRules

DEFAULT_RULES = UserRules().model_dump()

async def get_or_create_user_by_tg(tg_user_id: int, locale: str = "ru") -> User:
    async with SessionLocal() as s:
        res = await s.execute(select(User).where(User.tg_user_id == tg_user_id))
        u = res.scalar_one_or_none()
        if u:
            if not u.rules:
                u.rules = DEFAULT_RULES
                await s.commit()
            else:
                changed = False
                for k, v in DEFAULT_RULES.items():
                    if k not in u.rules:
                        u.rules[k] = v
                        changed = True
                if changed:
                    await s.commit()
            return u

        u = User(tg_user_id=tg_user_id, locale=locale or "ru", rules=DEFAULT_RULES)
        s.add(u)
        await s.commit()
        await s.refresh(u)
        return u

async def get_user_rules(user_id: int) -> dict:
    async with SessionLocal() as s:
        res = await s.execute(select(User).where(User.id == user_id))
        u = res.scalar_one()
        return u.rules or DEFAULT_RULES

async def set_user_rules(user_id: int, rules: dict) -> dict:
    merged = DEFAULT_RULES.copy()
    for k in DEFAULT_RULES.keys():
        if k in rules:
            merged[k] = rules[k]
    async with SessionLocal() as s:
        await s.execute(update(User).where(User.id == user_id).values(rules=merged))
        await s.commit()
    return merged
