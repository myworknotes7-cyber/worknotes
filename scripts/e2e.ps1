param(
  [string]$ComposeFile = "frontend/e2e/docker-compose.e2e.yml",
  [string]$SpecArgs = "e2e/manual-queue-actions.spec.ts e2e/manual-queue-observed-pattern.spec.ts --headed --reporter=line"
)

$ErrorActionPreference = "Stop"

docker compose -f $ComposeFile up -d --build backend frontend
try {
  $cmd = "set -e; cd /work/frontend; bash e2e/run_docker_e2e.sh $SpecArgs"
  docker compose -f $ComposeFile run --rm playwright bash -lc $cmd
} finally {
  docker compose -f $ComposeFile down -v
}
