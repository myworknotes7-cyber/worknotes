import asyncio
import importlib
import os

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient


@pytest.fixture(scope="session")
def test_db_url(tmp_path_factory) -> str:
    db_path = tmp_path_factory.mktemp("db") / "test.db"
    return f"sqlite+aiosqlite:///{db_path.as_posix()}"


@pytest.fixture(scope="session")
def app(test_db_url):
    os.environ["DATABASE_URL"] = test_db_url
    os.environ["BOT_TOKEN"] = "test-bot-token"
    os.environ["JWT_SECRET"] = "test-jwt-secret"
    os.environ["JWT_TTL_SECONDS"] = "3600"
    os.environ["DEV_MODE"] = "true"

    import worknotes.core.settings as settings_module
    importlib.reload(settings_module)
    import worknotes.db.session as session_module
    importlib.reload(session_module)
    import worknotes.db.init_db as init_db_module
    importlib.reload(init_db_module)
    import worknotes.services.user_service as user_service_module
    importlib.reload(user_service_module)
    import worknotes.services.domain_service as domain_service_module
    importlib.reload(domain_service_module)
    import worknotes.services.note_service as note_service_module
    importlib.reload(note_service_module)
    import worknotes.services.billing_service as billing_service_module
    importlib.reload(billing_service_module)
    import worknotes.api_main as api_main_module
    importlib.reload(api_main_module)

    asyncio.run(init_db_module.init_db())
    return api_main_module.app


@pytest_asyncio.fixture
async def client(app):
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def async_client(client):
    yield client
