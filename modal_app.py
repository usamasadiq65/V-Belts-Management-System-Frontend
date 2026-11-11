import subprocess

import modal

app = modal.App("vbelts-frontend")
image = (
    modal.Image.from_registry("node:22-slim", add_python="3.11")
    .workdir("/app")
    .add_local_dir(
        ".",
        remote_path="/app",
        ignore=[".git", "node_modules", ".next", ".env", "*.sqlite", "*.db"],
        copy=True,
    )
    .run_commands(
        "npm ci",
        "npm run build",
        "mkdir -p .next/standalone/.next && cp -R .next/static .next/standalone/.next/static && cp -R public .next/standalone/public && test -d .next/standalone/.next/static && test -d .next/standalone/public",
    )
)


@app.function(
    image=image,
    secrets=[modal.Secret.from_name("vbelts-frontend")],
    env={"NODE_ENV": "production", "PORT": "3000", "HOSTNAME": "0.0.0.0"},
    min_containers=0,
    max_containers=1,
    scaledown_window=300,
)
@modal.web_server(port=3000, startup_timeout=120)
def serve():
    subprocess.Popen(["node", ".next/standalone/server.js"], cwd="/app")
