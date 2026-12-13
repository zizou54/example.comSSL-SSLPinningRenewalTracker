# SSL & SSL Pinning Renewal Tracker

An interactive, 100% offline static web application for planning, tracking, and coordinating annual wildcard SSL certificate renewals and **SSL Pinning** rollouts across client and server-side teams.

Built with zero external CDN dependencies or build steps — ready to host on any static web server, internal portal, or GitHub Pages.

---

## Features

- **Backward Schedule Calculator:** Enter a target certificate expiration date (`DD/MM/YYYY`, restricted to tomorrow or later) to compute the recommended order start date, weekend workday adjustment, and per-step windows.
- **10-Step, 3-Phase Action Taxonomy:**
  - **Phase 1:** Certificate procurement, Test Admin GUI upload, dual-cert validation, overnight LB setup, E2E client testing, and Production Admin GUI upload.
  - **Phase 2 (Critical 90%+ Gate):** Parallel dual-certificate transition and production client rollout until adoption exceeds 90%.
  - **Phase 3:** Server-side updates across 12 downstream systems/gateways and post-cutover babysitting.
- **Interactive Scenario Modeling:** Adjust step durations (Steps 1–10), additional safety buffer days, and post-expiry babysitting behavior in real time via the **Update Scenario** panel.
- **Visual Timeline (Gantt) & Baseline Comparison:** View phase windows, the 90%+ adoption gate, the expiry cutoff, and a comparison against a 39-day prior-year baseline.
- **Team Workload Breakdown:** Automatically aggregates days and action progress per action-owner team plus supporting dependency teams.
- **Copyable Status Summary:** Generates an up-to-date, email-ready status report reflecting checked steps and completed server systems.
- **Persistent State & Theme Toggle:** Progress, dates, durations, and Light/Dark mode preferences are persisted in `localStorage`.

---

## Project Structure

```text
.
├── index.html             # Application layout and static markup
├── README.md              # Documentation
└── assets/
    ├── css/
    │   └── styles.css     # Offline corporate Light/Dark theme and utility CSS
    └── js/
        └── app.js         # Schedule calculation, state management, and UI rendering
```

---

## Quick Start

1. **Open locally:** Double-click `index.html` in any modern browser.
2. **Serve via static HTTP server** (optional):
   ```bash
   python -m http.server 8080
   ```
   Then open `http://localhost:8080`.
3. **Host on GitHub Pages:** Push this folder to a GitHub repository and enable **Settings → Pages → Deploy from branch**.

---

## Customization

All organization-specific placeholders can be updated directly in `index.html` and `assets/js/app.js`:

- **Domain & URLs:** Update `*.example.com` and `https://admin-tst.example.com` in `index.html` and `assets/js/app.js`.
- **Brand Badges & Footer:** Customize the inline SVG badges (`ACME CORP`, `APP+`) and footer attribution in `index.html`.
- **Teams & Ownership:** Edit `TEAM_META` and step metadata inside `getPhasesData()` in `assets/js/app.js` (and matching `<select id="filterTeam">` options in `index.html`).
- **Default Durations:** Modify `DEFAULT_STEP_DAYS` in `assets/js/app.js`.
- **Server-Side Systems (Step 9):** Edit `SERVER_PLATFORMS` (`9.1`–`9.12`) in `assets/js/app.js`.
- **Theme Colors:** Adjust CSS custom properties under `:root` and `html.dark-mode` in `assets/css/styles.css`.

---

## Disclaimer

All domain names (`example.com`), URLs (`admin-tst.example.com`), organization labels (`ACME CORP`, `APP+`), team identifiers (`TEAM-CLIENT-OPS`, `TEAM-MOBILE-QA`, `TEAM-BACKEND-OPS`, `TEAM-PLATFORM-SRE`, `TEAM-SEC-PKI`), and server platform names in this repository are **sanitized dummy placeholders** provided for demonstration and template reuse.
