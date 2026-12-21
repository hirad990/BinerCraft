# BinerCraft

Minecraft community website built with React + Vite and a PHP API for shared hosting.

- Frontend source: `BCN/binercraft/binercraft-frontend/`
- PHP API: `BCN/binercraft/bapi/`
- Deployment instructions: `BCN/binercraft/DEPLOYMENT_FA.md`
- Staff console: /staff with role-based access controls
- Launcher landing page: ZentrixPad
- ZarinPal v4 Sandbox payment flow: BCN/binercraft/bapi/extensions.php
- Build and API validation workflow: .github/workflows/ci.yml

Push to `three`, `master`, or `main` to run frontend build and PHP syntax validation. The frontend artifact is separate from the PHP backend. Keep payment configuration and the Sandbox merchant ID on the hosting environment, never in Git.
