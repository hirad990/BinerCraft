# BinerCraft

Minecraft community website built with React + Vite and a PHP API for shared hosting.

- Frontend source: `BCN/binercraft/binercraft-frontend/`
- PHP API: `BCN/binercraft/bapi/`
- MariaDB setup and host deployment: `BCN/binercraft/DEPLOYMENT_FA.md`
- Frontend-only GitHub Actions workflow: `.github/workflows/ci.yml`

Push to `master` or run `workflow_dispatch` to build the frontend. The workflow deliberately does not inspect, package, or deploy the PHP backend. Configure the PHP API and MariaDB credentials in the server-side `bapi/config.php` only.

Do not commit `bapi/data/db.json` or `bapi/data/.auth-secret`; both are runtime files and are excluded by `.gitignore`.
