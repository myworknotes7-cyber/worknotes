from celery import Celery

from worknotes.core.settings import settings


def _build_celery_app() -> Celery:
    broker = (settings.celery_broker_url or "").strip()
    backend = (settings.celery_result_backend or "").strip()
    app = Celery("worknotes", broker=broker or None, backend=backend or None)
    app.conf.update(
        task_always_eager=bool(settings.celery_always_eager),
        task_ignore_result=True,
        broker_connection_retry_on_startup=True,
    )
    app.autodiscover_tasks(["worknotes.tasks"])
    return app


celery_app = _build_celery_app()
