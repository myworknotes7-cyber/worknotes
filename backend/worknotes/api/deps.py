from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from worknotes.core.security import decode_jwt
from worknotes.services.file_source import build_file_source

bearer = HTTPBearer(auto_error=False)


def get_file_source(request: Request):
    fs = getattr(request.app.state, "file_source", None)
    if fs is None:
        fs = build_file_source()
        request.app.state.file_source = fs
    return fs


async def current_user_id(creds: HTTPAuthorizationCredentials = Depends(bearer)) -> int:
    if creds is None:
        raise HTTPException(status_code=401, detail="Missing token")
    try:
        return decode_jwt(creds.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid token")
