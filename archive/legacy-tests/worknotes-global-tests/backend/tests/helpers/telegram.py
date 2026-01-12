import hashlib
import hmac
import json
from urllib.parse import parse_qsl, urlencode


def build_init_data(bot_token: str, user_payload: dict, auth_date: int, extra: dict | None = None) -> str:
    data = {
        "auth_date": str(auth_date),
        "user": json.dumps(user_payload, separators=(",", ":"), ensure_ascii=True),
    }
    if extra:
        data.update(extra)

    data_check_string = "\n".join([f"{k}={v}" for k, v in sorted(data.items())])
    secret_key = hashlib.sha256(bot_token.encode("utf-8")).digest()
    calc_hash = hmac.new(secret_key, data_check_string.encode("utf-8"), hashlib.sha256).hexdigest()
    data["hash"] = calc_hash
    return urlencode(data)


def tamper_init_data(init_data: str, key: str, new_value: str) -> str:
    pairs = parse_qsl(init_data, keep_blank_values=True)
    data = dict(pairs)
    if key not in data:
        raise KeyError(f"key not found: {key}")
    data[key] = new_value
    return urlencode(data)
