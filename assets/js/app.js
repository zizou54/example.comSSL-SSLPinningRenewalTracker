(function () {
  const STORAGE_KEY = "ssl_renewal_plan_v1";
  const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAYS_SHORT_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const TEAM_META = {
    CLIENT_OPS: { label: "TEAM-CLIENT-OPS", short: "CLIENT-OPS", color: "var(--chart-1)" },
    MOBILE_QA: { label: "TEAM-MOBILE-QA", short: "MOBILE-QA", color: "var(--chart-2)" },
    BACKEND_OPS: { label: "TEAM-BACKEND-OPS", short: "BACKEND-OPS", color: "var(--chart-3)" },
    PLATFORM_SRE: { label: "TEAM-PLATFORM-SRE", short: "PLATFORM-SRE", color: "var(--chart-4)" }
  };

  const SERVER_PLATFORMS = [
    { id: "9.1", name: "SSL Pinning Config Service (Backend Admin GUI)" },
    { id: "9.2", name: "Client, Web, Backend & CDN Test Environments" },
    { id: "9.3", name: "Internal API Gateway" },
    { id: "9.4", name: "External API Gateway" },
    { id: "9.5", name: "Web Application" },
    { id: "9.6", name: "Automation / RPA Service" },
    { id: "9.7", name: "SmartTV / Connected Device App" },
    { id: "9.8", name: "Core Media Platform" },
    { id: "9.9", name: "Core Backend Services (MW + API)" },
    { id: "9.10", name: "Edge / Proxy CDN" },
    { id: "9.11", name: "DRM / License Server" },
    { id: "9.12", name: "Media Ingest / Headend Nodes" }
  ];

  const DEFAULT_STEP_DAYS = {
    "1": 1, "2": 1, "3": 1, "4": 1, "5": 3,
    "6": 0, "7": 0, "8": 30, "9": 10, "10": 2
  };

  const state = {
    activeTab: "taxonomy",
    expiryDate: "2027-02-10",
    stepDays: Object.assign({}, DEFAULT_STEP_DAYS),
    babysittingBeforeExpiry: true,
    bufferDays: 0,
    selectedStepId: "1",
    filterTeam: "all",
    filterCompletion: "all",
    collapsedPhases: { "phase-1": true, "phase-2": true, "phase-3": true },
    expandPlatformsInTree: true,
    completedSteps: {},
    completedPlatforms: {}
  };

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        if (parsed.completedSteps) state.completedSteps = parsed.completedSteps;
        if (parsed.completedPlatforms) state.completedPlatforms = parsed.completedPlatforms;
        if (typeof parsed.expiryDate === "string") state.expiryDate = parsed.expiryDate;
        if (parsed.stepDays && typeof parsed.stepDays === "object") {
          state.stepDays = Object.assign({}, DEFAULT_STEP_DAYS, parsed.stepDays);
        }
      }
    } catch (e) { /* sandboxed iframe storage fallback */ }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        completedSteps: state.completedSteps,
        completedPlatforms: state.completedPlatforms,
        expiryDate: state.expiryDate,
        stepDays: state.stepDays
      }));
    } catch (e) { /* ignore */ }
  }

  function parseLocalDate(yyyyMmDd) {
    const parts = yyyyMmDd.split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function addDays(dateObj, delta) {
    const d = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
    d.setDate(d.getDate() + delta);
    return d;
  }

  function formatShortDate(d) {
    return d.getDate() + " " + MONTHS_EN[d.getMonth()] + " " + d.getFullYear();
  }

  function formatDdMmYyyy(d) {
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    return dd + "/" + mm + "/" + d.getFullYear();
  }

  function parseDdMmYyyyToIso(str) {
    const m = String(str || "").trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    const test = new Date(year, month - 1, day);
    if (test.getFullYear() !== year || test.getMonth() !== month - 1 || test.getDate() !== day) {
      return null;
    }
    return year + "-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function getTomorrowDate() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  }

  function getTomorrowIso() {
    const t = getTomorrowDate();
    return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
  }

  function isTomorrowOrLater(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return false;
    return parseLocalDate(iso).getTime() >= getTomorrowDate().getTime();
  }

  function formatDayMonth(d) {
    return d.getDate() + " " + MONTHS_EN[d.getMonth()];
  }

  function getSuggestedWorkday(d) {
    const day = d.getDay();
    if (day === 6) return addDays(d, -1);
    if (day === 0) return addDays(d, -2);
    return d;
  }

  function formatDaysCount(n) {
    return n + (n === 1 ? " day" : " days");
  }

  function computeSchedule() {
    const hasExpiry = /^\d{4}-\d{2}-\d{2}$/.test(state.expiryDate || "");
    const expiry = hasExpiry ? parseLocalDate(state.expiryDate) : null;
    const d1 = state.stepDays["1"];
    const d2 = state.stepDays["2"];
    const d3 = state.stepDays["3"];
    const d4 = state.stepDays["4"];
    const d5 = state.stepDays["5"];
    const d6 = state.stepDays["6"];
    const d7 = state.stepDays["7"];
    const d8 = state.stepDays["8"];
    const d9 = state.stepDays["9"];
    const d10 = state.stepDays["10"];

    const s1 = 0;
    const s2 = s1 + d1;
    const s3 = s2 + d2;
    const s4 = s3 + d3;
    const s5 = s4 + d4;
    const s6 = s5 + d5;
    const phase1Days = d1 + d2 + d3 + d4 + d5 + d6;

    const step7Parallel = d7 === 0;
    const s7 = phase1Days;
    const s8 = step7Parallel ? phase1Days : (phase1Days + d7);
    const phase2Days = step7Parallel ? d8 : (d7 + d8);

    const s9 = phase1Days + phase2Days;
    const s10 = s9 + d9;
    const phase3PreExpiryDays = d9 + (state.babysittingBeforeExpiry ? d10 : 0);
    const phase3TotalDays = d9 + d10;

    const coreDays = phase1Days + phase2Days + phase3PreExpiryDays;
    const totalDays = coreDays + state.bufferDays;
    const ganttSpan = Math.max(1, totalDays, coreDays + (state.babysittingBeforeExpiry ? 0 : d10));

    const orderDate = hasExpiry ? addDays(expiry, -totalDays) : null;
    const orderWorkday = hasExpiry ? getSuggestedWorkday(orderDate) : null;

    const stepsWin = {
      "1": { start: s1, dur: d1, seqDur: d1 },
      "2": { start: s2, dur: d2, seqDur: d2 },
      "3": { start: s3, dur: d3, seqDur: d3 },
      "4": { start: s4, dur: d4, seqDur: d4 },
      "5": { start: s5, dur: d5, seqDur: d5 },
      "6": { start: s6, dur: d6, seqDur: d6, milestone: d6 === 0 },
      "7": { start: s7, dur: step7Parallel ? d8 : d7, seqDur: step7Parallel ? 0 : d7, parallel: step7Parallel },
      "8": { start: s8, dur: d8, seqDur: d8 },
      "9": { start: s9, dur: d9, seqDur: d9 },
      "10": {
        start: s10,
        dur: d10,
        seqDur: state.babysittingBeforeExpiry ? d10 : 0
      }
    };

    const bufferSeg = { start: coreDays, dur: state.bufferDays };

    let completedSeqDays = 0;
    let completedStepsCount = 0;
    Object.keys(stepsWin).forEach(function (k) {
      if (state.completedSteps[k]) {
        completedStepsCount++;
        completedSeqDays += stepsWin[k].seqDur;
      }
    });
    const remainingCoreDays = Math.max(0, coreDays - completedSeqDays);

    let completedPlatformCount = 0;
    SERVER_PLATFORMS.forEach(function (p) {
      if (state.completedPlatforms[p.id]) completedPlatformCount++;
    });

    return {
      hasExpiry,
      expiry,
      orderDate,
      orderWorkday,
      phase1Days,
      phase2Days,
      phase3PreExpiryDays,
      phase3TotalDays,
      coreDays,
      totalDays,
      ganttSpan,
      stepsWin,
      bufferSeg,
      gateDay: phase1Days + phase2Days,
      completedSeqDays,
      remainingCoreDays,
      completedStepsCount,
      completedPlatformCount
    };
  }

  function getPhasesData(sched) {
    const d = state.stepDays;
    return [
      {
        id: "phase-1",
        code: "Phase 1",
        title: "Certificate Procurement, Test Environments & E2E Approval",
        color: "var(--chart-1)",
        durationLabel: formatDaysCount(sched.phase1Days),
        summary: "Steps 1–6: Certificate order, Test Admin GUI upload, dual-cert validation, overnight LB test setup, E2E client verification, and Prod Admin GUI upload.",
        steps: [
          {
            id: "1",
            code: "Step 1",
            title: "Certificate Order & Key Retrieval",
            teamKey: "CLIENT_OPS",
            ownerLabel: "TEAM-CLIENT-OPS",
            supportLabel: "TEAM-SEC-PKI",
            durationText: formatDaysCount(d["1"]),
            tags: ["Overnight DNS TXT", "Validity Starts"],
            prereq: "Annual renewal window opens",
            next: "Step 2 — Test Environment & SSL Pinning Setup",
            description: "TEAM-CLIENT-OPS orders the *.example.com wildcard certificate from TEAM-SEC-PKI. After overnight DNS TXT record validation completes, the certificate key pair is retrieved.",
            window: sched.stepsWin["1"]
          },
          {
            id: "2",
            code: "Step 2",
            title: "Test Environment & SSL Pinning Setup",
            teamKey: "CLIENT_OPS",
            ownerLabel: "TEAM-CLIENT-OPS",
            supportLabel: "Handover to TEAM-MOBILE-QA",
            durationText: formatDaysCount(d["2"]),
            tags: ["Test Admin GUI"],
            prereq: "Step 1 certificate & key retrieval",
            next: "Step 3 — Dual-Cert Compatibility Check",
            description: "The test certificate is delivered to the client engineering team (TEAM-MOBILE-QA) to initiate SSL Pinning workflows and uploaded to the Test Admin GUI (https://admin-tst.example.com).",
            window: sched.stepsWin["2"]
          },
          {
            id: "3",
            code: "Step 3",
            title: "Dual-Cert Compatibility Check",
            teamKey: "MOBILE_QA",
            ownerLabel: "TEAM-MOBILE-QA",
            supportLabel: "-",
            durationText: formatDaysCount(d["3"]),
            tags: ["New + Old Cert"],
            prereq: "Step 2 Test Admin GUI upload",
            next: "Step 4 — Backend MW Test Setup",
            description: "Verify in the test environment that clients configured with both the new and existing certificates communicate cleanly with test APIs still serving the existing certificate.",
            window: sched.stepsWin["3"]
          },
          {
            id: "4",
            code: "Step 4",
            title: "Backend MW Test Environment Setup",
            teamKey: "BACKEND_OPS",
            ownerLabel: "TEAM-BACKEND-OPS",
            supportLabel: "LB Team (Night Window)",
            durationText: formatDaysCount(d["4"]),
            tags: ["Night Maintenance", "LB Request"],
            prereq: "Step 3 client validation approval",
            next: "Step 5 — End-to-End Client Testing",
            description: "Once approved by the client team, renewal and update requests are filed so the Load Balancer (LB) team installs the new certificate on Backend MW test servers overnight.",
            window: sched.stepsWin["4"]
          },
          {
            id: "5",
            code: "Step 5",
            title: "End-to-End Client Testing (All Platforms)",
            teamKey: "MOBILE_QA",
            ownerLabel: "TEAM-MOBILE-QA",
            supportLabel: "All Client Platforms (Mobile/Web/SmartTV/IoT)",
            durationText: formatDaysCount(d["5"]),
            tags: ["All Clients", "E2E Sign-off"],
            prereq: "Step 4 Backend MW test setup",
            next: "Step 6 — Production Admin GUI Upload",
            description: "TEAM-MOBILE-QA executes full end-to-end verification across all supported client platforms (Mobile, Web, SmartTV, and IoT/Connected Devices) and issues final QA sign-off.",
            window: sched.stepsWin["5"]
          },
          {
            id: "6",
            code: "Step 6",
            title: "Production Admin GUI Upload",
            teamKey: "BACKEND_OPS",
            ownerLabel: "TEAM-BACKEND-OPS",
            supportLabel: "-",
            durationText: d["6"] === 0 ? "0 days (Instant)" : formatDaysCount(d["6"]),
            tags: ["Milestone", "Prod GUI"],
            prereq: "Step 5 E2E test sign-off",
            next: "Steps 7 & 8 — Dual-Cert Transition & Live Rollout",
            description: "Following E2E test completion, the new certificate is uploaded to the Backend MW Production Admin GUI.",
            window: sched.stepsWin["6"]
          }
        ]
      },
      {
        id: "phase-2",
        code: "Phase 2",
        title: "Dual-Cert Transition & Live Client Adoption",
        color: "var(--chart-2)",
        durationLabel: formatDaysCount(sched.phase2Days) + (sched.phase2Days === 30 ? " (1 Month)" : ""),
        isCriticalGate: true,
        summary: "CRITICAL GATE (90%+): Steps 7 and 8 run in parallel. Server-side updates (Step 9) must NOT start until client adoption exceeds 90%.",
        steps: [
          {
            id: "7",
            code: "Step 7",
            title: "Dual-Cert Transition Window",
            teamKey: "BACKEND_OPS",
            ownerLabel: "TEAM-BACKEND-OPS",
            supportLabel: "SSL Pinning Client API",
            durationText: d["7"] === 0 ? ("Parallel (" + d["8"] + "d window)") : formatDaysCount(d["7"]),
            tags: ["Old + New Active", d["7"] === 0 ? "Parallel w/ Step 8" : "Sequential"],
            prereq: "Step 6 Prod Admin GUI upload",
            next: "90%+ adoption threshold before Step 9",
            description: "The SSL Pinning Client API begins fetching the updated certificate from Admin GUI. Both the old and new certificates remain active on the backend throughout this transition window.",
            window: sched.stepsWin["7"]
          },
          {
            id: "8",
            code: "Step 8",
            title: "Production Release & Rollout (90%+)",
            teamKey: "MOBILE_QA",
            ownerLabel: "TEAM-MOBILE-QA & Client Release Teams",
            supportLabel: "App Stores & Field Distribution",
            durationText: formatDaysCount(d["8"]) + (d["8"] === 30 ? " (1 Month)" : ""),
            tags: ["90%+ Threshold", "Critical Gate"],
            prereq: "Step 6 Prod Admin GUI + Step 7 active",
            next: "Step 9 — Server-Side Updates upon Client Ops approval",
            description: "Updated client releases carrying the new SSL pin are published to production across all app stores and platforms until active adoption exceeds 90%.",
            window: sched.stepsWin["8"]
          }
        ]
      },
      {
        id: "phase-3",
        code: "Phase 3",
        title: "Server-Side Updates (12 Systems) & Babysitting",
        color: "var(--chart-4)",
        durationLabel: formatDaysCount(sched.phase3TotalDays),
        summary: "With Client Ops approval, Platform SRE (TEAM-PLATFORM-SRE) updates all 12 server/platform systems and runs post-cutover babysitting.",
        steps: [
          {
            id: "9",
            code: "Step 9",
            title: "Server-Side System Updates",
            teamKey: "PLATFORM_SRE",
            ownerLabel: "TEAM-PLATFORM-SRE",
            supportLabel: "Platform SRE & Client Ops Sign-off",
            durationText: formatDaysCount(d["9"]),
            tags: ["12 Systems/Platforms"],
            prereq: "Step 8 (90%+ adoption) + Client Ops approval",
            next: "Step 10 — Monitoring & Babysitting",
            description: "Once client distribution reaches the required threshold and Client Ops approves, Platform SRE rolls out the new certificate across all 12 server-side platforms and gateways.",
            platforms: SERVER_PLATFORMS,
            window: sched.stepsWin["9"]
          },
          {
            id: "10",
            code: "Step 10",
            title: "Monitoring & Post-Cutover Babysitting",
            teamKey: "PLATFORM_SRE",
            ownerLabel: "TEAM-PLATFORM-SRE",
            supportLabel: "Operations Monitoring",
            durationText: formatDaysCount(d["10"]),
            tags: [state.babysittingBeforeExpiry ? "Before Expiry" : "After Expiry"],
            prereq: "Step 9 server-side updates completed",
            next: "Annual Renewal Completed",
            description: "Closely monitor system health, TLS handshakes, pinning error metrics, and service stability after cutover.",
            window: sched.stepsWin["10"]
          }
        ]
      }
    ];
  }

  function renderKPIs(sched) {
    document.getElementById("kpiExpiryText").textContent = sched.hasExpiry
      ? (formatShortDate(sched.expiry) + " (" + DAYS_SHORT_EN[sched.expiry.getDay()] + ")")
      : "—";
    document.getElementById("kpiExpirySub").textContent = "Certificate expiration day";

    document.getElementById("kpiTotalDays").textContent = formatDaysCount(sched.totalDays) + " total";
    document.getElementById("kpiTotalBreakdown").textContent =
      "Remaining: " + sched.remainingCoreDays + "d • P1:" + sched.phase1Days + " + P2:" + sched.phase2Days + " + P3:" + sched.phase3PreExpiryDays +
      (state.bufferDays > 0 ? " + " + state.bufferDays + "d buffer" : "");

    if (sched.hasExpiry) {
      document.getElementById("kpiOrderDate").textContent =
        formatShortDate(sched.orderDate) + " (" + DAYS_SHORT_EN[sched.orderDate.getDay()] + ")";
      const isWeekend = sched.orderDate.getDay() === 0 || sched.orderDate.getDay() === 6;
      document.getElementById("kpiOrderSub").textContent = isWeekend
        ? "Weekend! Workday: " + formatShortDate(sched.orderWorkday) + " (Fri)"
        : "Starts exactly " + sched.totalDays + " days prior";
    } else {
      document.getElementById("kpiOrderDate").textContent = "—";
      document.getElementById("kpiOrderSub").textContent = "Calculated once target expiry date is entered";
    }

    const pct = Math.round((sched.completedStepsCount / 10) * 100);
    document.getElementById("kpiProgressPct").textContent = pct + "%";
    document.getElementById("kpiCompletedCounts").textContent = sched.completedStepsCount + " / 10 steps";
    document.getElementById("kpiPlatformCount").textContent = "Server systems: " + sched.completedPlatformCount + " / 12";
    document.getElementById("kpiProgressBar").style.width = pct + "%";
  }

  function renderTaxonomy(sched) {
    const phases = getPhasesData(sched);
    const container = document.getElementById("taxonomyTreeContainer");
    let html = "";

    const allCollapsed = ["phase-1", "phase-2", "phase-3"].every(function (pid) { return !!state.collapsedPhases[pid]; });
    const toggleAllBtn = document.getElementById("toggleAllPhasesBtn");
    if (toggleAllBtn) {
      toggleAllBtn.textContent = allCollapsed ? "Expand All" : "Collapse All";
    }

    phases.forEach(function (phase) {
      const filtered = phase.steps.filter(function (s) {
        const teamOk = state.filterTeam === "all" || s.teamKey === state.filterTeam;
        const isDone = !!state.completedSteps[s.id];
        const compOk = state.filterCompletion === "all" ||
          (state.filterCompletion === "done" && isDone) ||
          (state.filterCompletion === "pending" && !isDone);
        return teamOk && compOk;
      });
      if (filtered.length === 0) return;

      const isCollapsed = !!state.collapsedPhases[phase.id];
      const phaseDoneCount = phase.steps.filter(function (s) { return !!state.completedSteps[s.id]; }).length;
      const stepCountLabel = filtered.length + (filtered.length === 1 ? " step" : " steps");
      const togglePillHtml = isCollapsed
        ? '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--primary)] text-[var(--primary-foreground)] border border-[var(--primary)] shadow-sm shrink-0">Expand (' + stepCountLabel + ')<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg></span>'
        : '<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] shadow-sm shrink-0">Collapse<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"/></svg></span>';

      html += '<div class="space-y-2">';
      html += '  <button type="button" data-phase-toggle="' + phase.id + '" aria-expanded="' + (!isCollapsed) + '" class="w-full text-left rounded-xl border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] hover:bg-[var(--sidebar)] active:translate-y-px px-4 py-3 shadow-sm transition-all duration-150 cursor-pointer block">';
      html += '    <div class="flex flex-wrap items-center justify-between gap-2">';
      html += '      <div class="flex flex-wrap items-center gap-2 min-w-0">';
      html += '        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:' + phase.color + ';"></span>';
      html += '        <span class="text-xs font-semibold px-2 py-0.5 rounded border border-[var(--border)] bg-[var(--card)]">' + phase.code + '</span>';
      html += '        <span class="font-semibold text-sm text-[var(--foreground)]">' + phase.title + '</span>';
      html += '      </div>';
      html += '      <div class="flex flex-wrap items-center gap-1.5">';
      if (phase.isCriticalGate) {
        html += '        <span class="px-2 py-0.5 rounded-full text-xs font-medium" style="background: color-mix(in srgb, var(--error) 15%, transparent); color: var(--error);">Critical Gate: 90%+</span>';
      }
      html += '        <span class="px-2 py-0.5 rounded-full text-xs tabular-nums bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)]">' + phaseDoneCount + '/' + phase.steps.length + '</span>';
      html += '        <span class="px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums bg-[var(--card)] border border-[var(--border)]">' + phase.durationLabel + '</span>';
      html +=          togglePillHtml;
      html += '      </div>';
      html += '    </div>';
      html += '    <p class="text-xs text-[var(--muted-foreground)] mt-1 ' + (isCollapsed ? 'truncate' : '') + '">' + phase.summary + '</p>';
      html += '  </button>';

      if (!isCollapsed) {
        html += '  <div class="tree-branch space-y-2.5">';
        filtered.forEach(function (step) {
          const isDone = !!state.completedSteps[step.id];
          const tm = TEAM_META[step.teamKey];
          let winLabel = "—";
          if (sched.hasExpiry) {
            const winStart = formatDayMonth(addDays(sched.orderDate, step.window.start));
            const winEnd = formatDayMonth(addDays(sched.orderDate, step.window.start + step.window.dur));
            winLabel = step.window.dur === 0 ? winStart : winStart + " → " + winEnd;
          }

          html += '    <div class="tree-leaf rounded-xl border border-[var(--border)] bg-[var(--card)] p-3.5 transition space-y-2">';
          html += '      <div class="flex items-start gap-2.5">';
          html += '        <input type="checkbox" data-step-check="' + step.id + '" ' + (isDone ? "checked" : "") + ' title="Mark step as completed" class="mt-1 accent-[var(--success)] cursor-pointer shrink-0" />';
          html += '        <div class="flex-1 min-w-0 space-y-1.5">';
          html += '          <div class="flex flex-wrap items-start justify-between gap-2">';
          html += '            <div class="space-y-1 min-w-0">';
          html += '              <div class="flex flex-wrap items-center gap-1.5">';
          html += '                <span class="font-mono text-xs font-semibold px-1.5 py-0.5 rounded bg-[var(--content)] border border-[var(--border)]">' + step.code + '</span>';
          html += '                <span class="font-semibold text-sm ' + (isDone ? 'line-through text-[var(--muted-foreground)]' : 'text-[var(--foreground)]') + '">' + step.title + '</span>';
          html += '              </div>';
          html += '              <div class="flex flex-wrap items-center gap-1.5 pt-0.5">';
          html += '                <span class="px-2 py-0.5 rounded-full text-xs font-medium" style="background: color-mix(in srgb, ' + tm.color + ' 15%, transparent); color: ' + tm.color + ';">' + step.ownerLabel + '</span>';
          if (isDone) {
            html += '              <span class="px-2 py-0.5 rounded-full text-xs font-medium" style="background: color-mix(in srgb, var(--success) 16%, transparent); color: var(--success);">Completed</span>';
          }
          step.tags.forEach(function (tag) {
            html += '              <span class="px-2 py-0.5 rounded-full text-xs bg-[var(--content)] text-[var(--muted-foreground)] border border-[var(--border)]">' + tag + '</span>';
          });
          html += '              </div>';
          html += '            </div>';
          html += '            <span class="text-xs font-semibold tabular-nums px-2.5 py-1 rounded-lg bg-[var(--content)] border border-[var(--border)] shrink-0">' + step.durationText + '</span>';
          html += '          </div>';

          html += '          <p class="text-xs text-[var(--muted-foreground)] leading-relaxed">' + step.description + '</p>';
          html += '          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1.5 border-t border-[var(--card-border)] text-[var(--muted-foreground)]">';
          html += '            <span><strong class="text-[var(--foreground)] font-medium">Window:</strong> <span class="tabular-nums">' + winLabel + '</span></span>';
          if (step.supportLabel && step.supportLabel !== "-") {
            html += '          <span><strong class="text-[var(--foreground)] font-medium">Support / Related:</strong> ' + step.supportLabel + '</span>';
          }
          html += '            <span><strong class="text-[var(--foreground)] font-medium">Prerequisite:</strong> ' + step.prereq + '</span>';
          html += '          </div>';
          html += '        </div>';
          html += '      </div>';

          if (step.platforms) {
            html += '      <div class="mt-2 pt-2.5 border-t border-[var(--card-border)] space-y-2">';
            html += '        <div class="flex items-center justify-between text-xs">';
            html += '          <button type="button" id="togglePlatformsTreeBtn" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[var(--border)] bg-[var(--content)] hover:border-[var(--primary)] hover:bg-[var(--sidebar)] shadow-sm font-medium text-[var(--foreground)] cursor-pointer transition-all duration-150">';
            html +=              (state.expandPlatformsInTree ? "▾ Level 3: Impacted 12 Systems & Platforms (" + sched.completedPlatformCount + "/12) — Collapse" : "▸ Level 3: Show 12 Systems & Platforms (" + sched.completedPlatformCount + "/12)");
            html += '          </button>';
            html += '        </div>';
            if (state.expandPlatformsInTree) {
              html += '      <div class="tree-branch grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">';
              step.platforms.forEach(function (plat) {
                const pDone = !!state.completedPlatforms[plat.id];
                html += '        <label class="tree-leaf flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--border)] bg-[var(--content)] text-xs cursor-pointer hover:bg-[var(--sidebar)]">';
                html += '          <input type="checkbox" data-plat-check="' + plat.id + '" ' + (pDone ? "checked" : "") + ' class="accent-[var(--success)] shrink-0" />';
                html += '          <span class="truncate ' + (pDone ? 'line-through text-[var(--muted-foreground)]' : 'text-[var(--foreground)]') + '"><span class="font-mono text-[var(--muted-foreground)] mr-1">' + plat.id + '</span>' + plat.name + '</span>';
                html += '        </label>';
              });
              html += '      </div>';
            }
            html += '      </div>';
          }

          html += '    </div>';
        });
        html += '  </div>';
      }
      html += '</div>';
    });

    if (!html) {
      html = '<div class="text-xs text-[var(--muted-foreground)] p-4 text-center border border-[var(--border)] rounded-xl bg-[var(--content)]">No steps match the selected filters.</div>';
    }
    container.innerHTML = html;

    container.querySelectorAll("[data-phase-toggle]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const pid = btn.getAttribute("data-phase-toggle");
        state.collapsedPhases[pid] = !state.collapsedPhases[pid];
        renderTaxonomy(computeSchedule());
      });
    });

    container.querySelectorAll("[data-step-check]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        const sid = cb.getAttribute("data-step-check");
        state.completedSteps[sid] = cb.checked;
        saveState();
        renderAll();
      });
    });

    container.querySelectorAll("[data-plat-check]").forEach(function (cb) {
      cb.addEventListener("change", function () {
        const pid = cb.getAttribute("data-plat-check");
        state.completedPlatforms[pid] = cb.checked;
        saveState();
        renderAll();
      });
    });

    const togglePlatBtn = document.getElementById("togglePlatformsTreeBtn");
    if (togglePlatBtn) {
      togglePlatBtn.addEventListener("click", function () {
        state.expandPlatformsInTree = !state.expandPlatformsInTree;
        renderTaxonomy(computeSchedule());
      });
    }
  }

  function renderGantt(sched) {
    const span = sched.ganttSpan;
    const subtitle = document.getElementById("ganttSubtitle");
    subtitle.textContent = sched.hasExpiry
      ? ("Order: " + formatShortDate(sched.orderDate) + " → 90%+ Gate: " +
         formatDayMonth(addDays(sched.orderDate, sched.gateDay)) + " → Expiry: " + formatShortDate(sched.expiry))
      : "Enter a Target SSL Expire Date (DD/MM/YYYY) above to calculate schedule dates.";

    const rows = [
      { id: "1", label: "1. Cert Order & Key (CLIENT-OPS)", seg: sched.stepsWin["1"], color: "var(--chart-1)" },
      { id: "2", label: "2. Test Env & Pinning (CLIENT-OPS)", seg: sched.stepsWin["2"], color: "var(--chart-1)" },
      { id: "3", label: "3. Dual-Cert Check (MOBILE-QA)", seg: sched.stepsWin["3"], color: "var(--chart-2)" },
      { id: "4", label: "4. MW Test Setup (BACKEND + LB Night)", seg: sched.stepsWin["4"], color: "var(--chart-3)" },
      { id: "5", label: "5. E2E Client Testing (MOBILE-QA)", seg: sched.stepsWin["5"], color: "var(--chart-2)" },
      { id: "6", label: "6. Prod Admin GUI (BACKEND-OPS)", seg: sched.stepsWin["6"], color: "var(--chart-3)" },
      { id: "7", label: "7. Dual-Cert Transition [Parallel] (BACKEND)", seg: sched.stepsWin["7"], color: "var(--chart-3)", dashed: true },
      { id: "8", label: "8. Live Rollout & 90%+ (MOBILE-QA)", seg: sched.stepsWin["8"], color: "var(--chart-2)" },
      { id: "9", label: "9. Server-Side 12 Systems (PLATFORM-SRE)", seg: sched.stepsWin["9"], color: "var(--chart-4)" },
      { id: "10", label: "10. Monitoring & Babysitting (PLATFORM-SRE)", seg: sched.stepsWin["10"], color: "var(--chart-4)" }
    ];

    if (state.bufferDays > 0) {
      rows.push({ id: "buf", label: "Additional Safety Buffer", seg: sched.bufferSeg, color: "var(--success)", isBuffer: true });
    }

    const gatePct = (sched.gateDay / span) * 100;
    const expiryPct = (sched.totalDays / span) * 100;

    let html = "";
    html += '<div class="flex items-center text-xs text-[var(--muted-foreground)] pb-1 border-b border-[var(--card-border)]">';
    html += '  <div class="w-64 shrink-0 pr-2 font-medium">Step &amp; Action Owner</div>';
    html += '  <div class="flex-1 flex justify-between tabular-nums">';
    html += '    <span>' + (sched.hasExpiry ? formatDayMonth(sched.orderDate) + ' (Day 0)' : 'Day 0') + '</span>';
    html += '    <span>90%+ Gate: ' + (sched.hasExpiry ? formatDayMonth(addDays(sched.orderDate, sched.gateDay)) : 'Day ' + sched.gateDay) + '</span>';
    html += '    <span style="color: var(--error);" class="font-semibold">' + (sched.hasExpiry ? formatDayMonth(sched.expiry) + ' (Expiry)' : 'Day ' + sched.totalDays + ' (Expiry)') + '</span>';
    html += '  </div>';
    html += '</div>';

    rows.forEach(function (r) {
      const isDone = !r.isBuffer && !!state.completedSteps[r.id];
      const leftPct = (r.seg.start / span) * 100;
      const widthPct = r.seg.milestone ? 1.5 : Math.max(2, (r.seg.dur / span) * 100);
      let dateText;
      if (sched.hasExpiry) {
        const startD = formatDayMonth(addDays(sched.orderDate, r.seg.start));
        const endD = formatDayMonth(addDays(sched.orderDate, r.seg.start + r.seg.dur));
        dateText = r.seg.milestone
          ? startD + " (0d)"
          : (startD + "–" + endD + " (" + r.seg.dur + "d)" + (r.dashed ? " [Parallel]" : ""));
      } else {
        dateText = r.seg.milestone ? "0d" : (r.seg.dur + "d" + (r.dashed ? " [Parallel]" : ""));
      }
      const barColor = isDone ? "var(--success)" : r.color;

      html += '<div class="flex items-center text-xs">';
      html += '  <div class="w-64 shrink-0 pr-2 truncate ' + (isDone ? 'line-through text-[var(--muted-foreground)]' : 'text-[var(--foreground)]') + '" title="' + r.label + '">' + (isDone ? "✓ " : "") + r.label + '</div>';
      html += '  <div class="flex-1 h-7 rounded-md bg-[var(--content)] border border-[var(--border)] relative overflow-hidden">';
      html += '    <div title="90%+ Client Adoption Gate" style="left:' + gatePct + '%; border-left: 1px dashed var(--error);" class="absolute top-0 bottom-0 z-10 pointer-events-none"></div>';
      html += '    <div title="Certificate Expiry Date" style="left:' + expiryPct + '%; border-left: 2px solid var(--error); opacity:0.6;" class="absolute top-0 bottom-0 z-10 pointer-events-none"></div>';
      const barStyle = r.dashed
        ? "left:" + leftPct + "%; width:" + widthPct + "%; background:" + barColor + "; opacity:0.55; border: 1px dashed var(--foreground);"
        : "left:" + leftPct + "%; width:" + widthPct + "%; background:" + barColor + "; opacity:" + (isDone ? "0.95" : "0.85") + ";";
      html += '    <div style="' + barStyle + '" class="absolute top-1 bottom-1 rounded"></div>';
      html += '    <span class="relative z-20 px-2 leading-7 text-xs tabular-nums font-medium text-[var(--foreground)]">' + dateText + '</span>';
      html += '  </div>';
      html += '</div>';
    });

    document.getElementById("ganttContainer").innerHTML = html;

    const maxScale = Math.max(55, sched.totalDays, 39);
    document.getElementById("barPrevYear").style.width = ((39 / maxScale) * 100) + "%";
    document.getElementById("barCurrent").style.width = ((sched.totalDays / maxScale) * 100) + "%";
    document.getElementById("barCurrentLabel").textContent = formatDaysCount(sched.totalDays);

    const cmp = document.getElementById("benchmarkComparisonText");
    if (sched.totalDays <= 39) {
      cmp.textContent = "Fits within Previous Year actual (39d) (" + (39 - sched.totalDays) + "d margin)";
      cmp.style.color = "var(--success)";
    } else {
      cmp.textContent = "+" + (sched.totalDays - 39) + " days longer than Previous Year (39d) → Start order earlier";
      cmp.style.color = "var(--warning)";
    }
  }

  function renderTeams(sched) {
    const phases = getPhasesData(sched);
    const allSteps = [];
    phases.forEach(function (p) { p.steps.forEach(function (s) { allSteps.push(s); }); });

    const d = state.stepDays;
    const clientOpsDays = d["1"] + d["2"];
    const mobileQaDays = d["3"] + d["5"] + d["8"];
    const backendSeqDays = d["4"] + d["6"] + d["7"];
    const platformSreDays = d["9"] + d["10"];

    const fmtWin = function (sOff, eOff) {
      return sched.hasExpiry
        ? (formatDayMonth(addDays(sched.orderDate, sOff)) + " → " + formatDayMonth(addDays(sched.orderDate, eOff)))
        : "—";
    };

    const teams = [
      {
        key: "CLIENT_OPS",
        name: "TEAM-CLIENT-OPS",
        role: "Certificate Order & Test Environment Setup",
        days: clientOpsDays,
        daysLabel: formatDaysCount(clientOpsDays),
        window: fmtWin(sched.stepsWin["1"].start, sched.stepsWin["2"].start + sched.stepsWin["2"].dur),
        stepIds: ["1", "2"]
      },
      {
        key: "MOBILE_QA",
        name: "TEAM-MOBILE-QA",
        role: "Client Compatibility, E2E Testing & 90%+ Rollout",
        days: mobileQaDays,
        daysLabel: formatDaysCount(mobileQaDays),
        window: fmtWin(sched.stepsWin["3"].start, sched.gateDay),
        stepIds: ["3", "5", "8"]
      },
      {
        key: "BACKEND_OPS",
        name: "TEAM-BACKEND-OPS",
        role: "MW Test (LB Night), Prod GUI & Dual-Cert Transition",
        days: Math.max(1, backendSeqDays),
        daysLabel: backendSeqDays + "d" + (d["7"] === 0 ? " + " + d["8"] + "d parallel" : ""),
        window: fmtWin(sched.stepsWin["4"].start, sched.gateDay),
        stepIds: ["4", "6", "7"]
      },
      {
        key: "PLATFORM_SRE",
        name: "TEAM-PLATFORM-SRE (Platform SRE)",
        role: "12-System Server-Side Rollout & Babysitting",
        days: platformSreDays,
        daysLabel: formatDaysCount(platformSreDays),
        window: fmtWin(sched.gateDay, sched.gateDay + platformSreDays),
        stepIds: ["9", "10"]
      }
    ];

    const maxDays = Math.max.apply(null, teams.map(function (t) { return t.days; }));
    let barHtml = "";
    teams.forEach(function (t) {
      const tm = TEAM_META[t.key];
      const wPct = Math.max(5, (t.days / maxDays) * 100);
      barHtml += '<div class="flex items-center gap-3 text-xs">';
      barHtml += '  <div class="w-48 shrink-0 font-medium text-[var(--foreground)] truncate">' + t.name + '</div>';
      barHtml += '  <div class="flex-1 h-5 rounded bg-[var(--content)] border border-[var(--border)] overflow-hidden">';
      barHtml += '    <div style="width:' + wPct + '%; background:' + tm.color + ';" class="h-full rounded transition-all"></div>';
      barHtml += '  </div>';
      barHtml += '  <div class="w-28 text-right tabular-nums font-semibold">' + t.daysLabel + '</div>';
      barHtml += '</div>';
    });
    document.getElementById("teamBarChart").innerHTML = barHtml;

    let cardsHtml = "";
    teams.forEach(function (t) {
      const tm = TEAM_META[t.key];
      const teamSteps = allSteps.filter(function (s) { return t.stepIds.indexOf(s.id) !== -1; });
      const doneCnt = teamSteps.filter(function (s) { return !!state.completedSteps[s.id]; }).length;

      cardsHtml += '<div class="bg-[var(--card)] border border-[var(--border)] rounded-xl p-4 space-y-2.5">';
      cardsHtml += '  <div class="flex items-start justify-between gap-2">';
      cardsHtml += '    <div>';
      cardsHtml += '      <div class="flex items-center gap-2">';
      cardsHtml += '        <span class="w-2.5 h-2.5 rounded-full" style="background:' + tm.color + ';"></span>';
      cardsHtml += '        <h3 class="text-sm font-semibold text-[var(--foreground)]">' + t.name + '</h3>';
      cardsHtml += '      </div>';
      cardsHtml += '      <div class="text-xs text-[var(--muted-foreground)] mt-0.5">' + t.role + '</div>';
      cardsHtml += '    </div>';
      cardsHtml += '    <span class="text-xs font-semibold tabular-nums px-2.5 py-1 rounded-lg bg-[var(--content)] border border-[var(--border)] shrink-0">' + t.daysLabel + '</span>';
      cardsHtml += '  </div>';
      cardsHtml += '  <div class="flex flex-wrap items-center justify-between gap-2 text-xs">';
      cardsHtml += '    <span class="text-[var(--muted-foreground)]">Window: <strong class="text-[var(--foreground)] tabular-nums">' + t.window + '</strong></span>';
      cardsHtml += '    <span class="px-2 py-0.5 rounded-full bg-[var(--content)] border border-[var(--border)] text-[var(--muted-foreground)] tabular-nums">' + doneCnt + '/' + teamSteps.length + ' actions done</span>';
      cardsHtml += '  </div>';
      cardsHtml += '  <ul class="space-y-1.5 pt-1 border-t border-[var(--card-border)] text-xs">';
      teamSteps.forEach(function (s) {
        const ok = !!state.completedSteps[s.id];
        cardsHtml += '    <li class="flex items-start gap-2">';
        cardsHtml += '      <span class="shrink-0 font-semibold" style="color:' + (ok ? 'var(--success)' : 'var(--muted-foreground)') + ';">' + (ok ? "✓" : "•") + '</span>';
        cardsHtml += '      <span class="' + (ok ? 'line-through text-[var(--muted-foreground)]' : 'text-[var(--foreground)]') + '"><strong>' + s.code + ':</strong> ' + s.title + ' <span class="text-[var(--muted-foreground)]">(' + s.durationText + ')</span></span>';
        cardsHtml += '    </li>';
      });
      cardsHtml += '  </ul>';
      cardsHtml += '</div>';
    });
    document.getElementById("teamCardsGrid").innerHTML = cardsHtml;
  }

  function renderChecklistAndSummary(sched) {
    const phases = getPhasesData(sched);
    const allSteps = [];
    phases.forEach(function (p) { p.steps.forEach(function (s) { allSteps.push(s); }); });

    const doneNames = allSteps.filter(function (s) { return !!state.completedSteps[s.id]; }).map(function (s) { return s.code; });
    const nextStep = allSteps.find(function (s) { return !state.completedSteps[s.id]; });

    const emailText = [
      "Subject: *.example.com SSL & SSL Pinning Renewal Plan and Status Summary",
      "",
      "Target Certificate Expiry Date: " + (sched.hasExpiry ? (formatDdMmYyyy(sched.expiry) + " (" + DAYS_EN[sched.expiry.getDay()] + ")") : "Not set"),
      "Total Plan Duration: " + formatDaysCount(sched.totalDays) + " (" + sched.coreDays + "d core" + (state.bufferDays > 0 ? " + " + state.bufferDays + "d buffer" : "") + ")",
      "Recommended Order Date: " + (sched.hasExpiry
        ? (formatShortDate(sched.orderDate) +
            (sched.orderDate.getDay() === 0 || sched.orderDate.getDay() === 6
              ? " (Adjusted to workday: " + formatShortDate(sched.orderWorkday) + ")"
              : ""))
        : "Not set"),
      "Previous Year Baseline: 39 days",
      "",
      "Current Progress:",
      "- Completed Steps (" + sched.completedStepsCount + "/10): " + (doneNames.length ? doneNames.join(", ") : "None yet"),
      "- Estimated Remaining Duration: " + formatDaysCount(sched.remainingCoreDays),
      "- Next Pending Action: " + (nextStep ? nextStep.code + " - " + nextStep.title + " (" + nextStep.ownerLabel + ")" : "All steps completed"),
      "- Step 9 (12 Server Systems): " + sched.completedPlatformCount + "/12 completed",
      "",
      "Workload Breakdown by Team:",
      "- TEAM-CLIENT-OPS: " + formatDaysCount(state.stepDays["1"] + state.stepDays["2"]) + " (Steps 1, 2 | Support: TEAM-SEC-PKI)",
      "- TEAM-MOBILE-QA: " + formatDaysCount(state.stepDays["3"] + state.stepDays["5"] + state.stepDays["8"]) + " (Steps 3, 5 [All Clients], 8 [90%+])",
      "- TEAM-BACKEND-OPS: " + formatDaysCount(state.stepDays["4"] + state.stepDays["6"] + state.stepDays["7"]) + (state.stepDays["7"] === 0 ? " + " + state.stepDays["8"] + "d parallel dual-cert window" : "") + " (Steps 4 [LB Night], 6, 7)",
      "- TEAM-PLATFORM-SRE: " + formatDaysCount(state.stepDays["9"] + state.stepDays["10"]) + " (Steps 9 [12 systems], 10 [Babysitting])"
    ].join("\n");

    document.getElementById("emailPreview").value = emailText;

    const pctSummary = Math.round((sched.completedStepsCount / 10) * 100);
    document.getElementById("summaryProgress").textContent = sched.completedStepsCount + " / 10 steps (" + pctSummary + "%) • Remaining: " + sched.remainingCoreDays + "d";
    document.getElementById("summaryNextStep").textContent = nextStep ? (nextStep.code + " — " + nextStep.title) : "All steps completed ✓";
    document.getElementById("summaryPlatforms").textContent = sched.completedPlatformCount + " / 12 systems completed";
  }

  function syncControlsFromState() {
    const hasValid = /^\d{4}-\d{2}-\d{2}$/.test(state.expiryDate || "");
    document.getElementById("expiryDateInput").value = hasValid ? formatDdMmYyyy(parseLocalDate(state.expiryDate)) : "";
    const picker = document.getElementById("expiryDatePicker");
    picker.min = getTomorrowIso();
    picker.value = hasValid ? state.expiryDate : "";
    for (let i = 1; i <= 10; i++) {
      const key = String(i);
      const val = state.stepDays[key];
      document.getElementById("ctrlStep" + key).value = val;
      let label = formatDaysCount(val);
      if (key === "6" && val === 0) label = "0 days (Instant)";
      if (key === "7" && val === 0) label = "Parallel (0d)";
      document.getElementById("valStep" + key).textContent = label;
    }
    document.getElementById("ctrlBabyBefore").checked = state.babysittingBeforeExpiry;
    document.getElementById("ctrlBuffer").value = state.bufferDays;
    document.getElementById("valBuffer").textContent = formatDaysCount(state.bufferDays);
  }

  function renderAll() {
    syncControlsFromState();
    const sched = computeSchedule();
    renderKPIs(sched);
    renderTaxonomy(sched);
    renderGantt(sched);
    renderTeams(sched);
    renderChecklistAndSummary(sched);
  }

  function setActiveTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".tab-btn").forEach(function (btn) {
      const isActive = btn.getAttribute("data-tab") === tabName;
      btn.className = "tab-btn flex-1 inline-flex items-center justify-center text-center whitespace-nowrap gap-1.5 px-3.5 py-2.5 rounded-lg text-xs sm:text-sm border transition-all duration-150 active:translate-y-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] " +
        (isActive
          ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-md font-semibold"
          : "bg-[var(--content)] text-[var(--foreground)] border-[var(--border)] shadow-sm font-medium hover:border-[var(--primary)] hover:bg-[var(--sidebar)]");
    });
    document.querySelectorAll(".tab-panel").forEach(function (panel) {
      panel.classList.toggle("hidden", panel.id !== "panel-" + tabName);
    });
  }

  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      setActiveTab(btn.getAttribute("data-tab"));
    });
  });

  function showExpiryHint() {
    const hint = document.getElementById("expiryDateHint");
    hint.classList.remove("hidden");
    setTimeout(function () { hint.classList.add("hidden"); }, 3000);
  }

  function applyTextExpiryInput() {
    const input = document.getElementById("expiryDateInput");
    const trimmed = String(input.value || "").trim();
    if (!trimmed) {
      state.expiryDate = "";
      saveState();
      renderAll();
      return;
    }
    const iso = parseDdMmYyyyToIso(trimmed);
    if (iso && isTomorrowOrLater(iso)) {
      document.getElementById("expiryDateHint").classList.add("hidden");
      state.expiryDate = iso;
      saveState();
      renderAll();
    } else {
      if (iso && !isTomorrowOrLater(iso)) showExpiryHint();
      input.value = /^\d{4}-\d{2}-\d{2}$/.test(state.expiryDate || "")
        ? formatDdMmYyyy(parseLocalDate(state.expiryDate))
        : "";
    }
  }

  document.getElementById("expiryDateInput").addEventListener("change", applyTextExpiryInput);
  document.getElementById("expiryDateInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      e.preventDefault();
      applyTextExpiryInput();
      e.target.blur();
    }
  });

  document.getElementById("openDatePickerBtn").addEventListener("click", function () {
    const picker = document.getElementById("expiryDatePicker");
    if (picker.showPicker) {
      try { picker.showPicker(); } catch (err) { picker.click(); }
    } else {
      picker.focus();
      picker.click();
    }
  });

  document.getElementById("expiryDatePicker").addEventListener("change", function (e) {
    if (e.target.value) {
      if (!isTomorrowOrLater(e.target.value)) {
        showExpiryHint();
        syncControlsFromState();
        return;
      }
      document.getElementById("expiryDateHint").classList.add("hidden");
      state.expiryDate = e.target.value;
      saveState();
      renderAll();
    }
  });

  document.getElementById("resetDefaultsBtn").addEventListener("click", function () {
    state.expiryDate = "";
    state.stepDays = Object.assign({}, DEFAULT_STEP_DAYS);
    state.babysittingBeforeExpiry = true;
    state.bufferDays = 0;
    state.completedSteps = {};
    state.completedPlatforms = {};
    saveState();
    renderAll();
  });

  document.getElementById("filterTeam").addEventListener("change", function (e) {
    state.filterTeam = e.target.value;
    renderTaxonomy(computeSchedule());
  });

  document.getElementById("filterCompletion").addEventListener("change", function (e) {
    state.filterCompletion = e.target.value;
    renderTaxonomy(computeSchedule());
  });

  document.getElementById("toggleAllPhasesBtn").addEventListener("click", function (e) {
    const anyOpen = !state.collapsedPhases["phase-1"] || !state.collapsedPhases["phase-2"] || !state.collapsedPhases["phase-3"];
    ["phase-1", "phase-2", "phase-3"].forEach(function (pid) {
      state.collapsedPhases[pid] = anyOpen;
    });
    e.target.textContent = anyOpen ? "Expand All" : "Collapse All";
    renderTaxonomy(computeSchedule());
  });

  for (let i = 1; i <= 10; i++) {
    (function (key) {
      document.getElementById("ctrlStep" + key).addEventListener("input", function (e) {
        state.stepDays[key] = Number(e.target.value);
        saveState();
        renderAll();
      });
    })(String(i));
  }

  document.getElementById("ctrlBabyBefore").addEventListener("change", function (e) {
    state.babysittingBeforeExpiry = e.target.checked;
    renderAll();
  });
  document.getElementById("ctrlBuffer").addEventListener("input", function (e) {
    state.bufferDays = Number(e.target.value);
    renderAll();
  });

  document.getElementById("toggleScenarioBtn").addEventListener("click", function () {
    const panel = document.getElementById("scenarioPanel");
    const btn = document.getElementById("toggleScenarioBtn");
    const isHidden = panel.classList.toggle("hidden");
    btn.setAttribute("aria-expanded", String(!isHidden));
  });

  document.getElementById("closeScenarioBtn").addEventListener("click", function () {
    document.getElementById("scenarioPanel").classList.add("hidden");
    document.getElementById("toggleScenarioBtn").setAttribute("aria-expanded", "false");
  });

  document.getElementById("copyEmailBtn").addEventListener("click", function () {
    const textarea = document.getElementById("emailPreview");
    const feedback = document.getElementById("copyFeedback");
    function showMsg(msg) {
      feedback.textContent = msg;
      feedback.classList.remove("hidden");
      setTimeout(function () { feedback.classList.add("hidden"); }, 3000);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textarea.value).then(function () {
        showMsg("Plan and progress summary copied to clipboard.");
      }).catch(function () {
        textarea.select();
        showMsg("Text selected — press Ctrl+C to copy.");
      });
    } else {
      textarea.select();
      showMsg("Text selected — press Ctrl+C to copy.");
    }
  });

  const THEME_STORAGE_KEY = "ssl_renewal_theme_mode";
  function applyThemeMode(mode) {
    const isDark = mode === "dark";
    document.documentElement.classList.toggle("dark-mode", isDark);
    const label = document.getElementById("themeModeLabel");
    const icon = document.getElementById("themeModeIcon");
    if (label) label.textContent = isDark ? "Light Mode" : "Dark Mode";
    if (icon) {
      icon.innerHTML = isDark
        ? '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>'
        : '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';
    }
  }
  function initThemeMode() {
    let saved = "light";
    try {
      const val = localStorage.getItem(THEME_STORAGE_KEY);
      if (val === "dark" || val === "light") saved = val;
    } catch (e) {}
    applyThemeMode(saved);
  }
  document.getElementById("themeModeBtn").addEventListener("click", function () {
    const nextMode = document.documentElement.classList.contains("dark-mode") ? "light" : "dark";
    applyThemeMode(nextMode);
    try { localStorage.setItem(THEME_STORAGE_KEY, nextMode); } catch (e) {}
  });

  initThemeMode();
  loadSavedState();
  setActiveTab("taxonomy");
  renderAll();
})();
