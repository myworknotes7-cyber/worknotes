import hashlib
import hmac
import time
from urllib.parse import parse_qsl

import jwt
from worknotes.core.settings import settings

def verify_telegram_webapp_init_data(init_data: str, bot_token: str) -> dict:
    pairs = parse_qsl(init_data, keep_blank_values=True)
    data = dict(pairs)
    if "hash" not in data:
        raise ValueError("init_data missing hash")
    received_hash = data.pop("hash")

    data_check_string = "\n".join([f"{k}={v}" for k, v in sorted(data.items())])
    secret_key = hashlib.sha256(bot_token.encode("utf-8")).digest()
    calc_hash = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()

    if not hmac.compare_digest(calc_hash, received_hash):
        raise ValueError("invalid init_data hash")
    return data

def issue_jwt(user_id: int) -> str:
    now = int(time.time())
    payload = {"sub": str(user_id), "iat": now, "exp": now + int(settings.jwt_ttl_seconds)}
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")

def decode_jwt(token: str) -> int:
    payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    return int(payload["sub"])
