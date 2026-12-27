/* Pure functional self-model, operational health, investigative introspection,
 * persistent development history, and measurable improvement engine for DIARY75 FRIDAY.
 *
 * Scientific note: Implements observable functional self-monitoring only.
 * Never claims genuine consciousness, emotions, or access to hidden model thoughts.
 */
(function (root) {
  'use strict';

  const SELF_MODEL_SCHEMA_VERSION = 1;
  const MAX_TELEMETRY_EVENTS = 100;
  const MAX_BACKLOG_ITEMS = 40;
  const MAX_HISTORY_ENTRIES = 60;
  const MAX_LESSONS = 40;

  const HEALTH_STATES = Object.freeze({
    HEALTHY: 'HEALTHY',
    DEGRADED: 'DEGRADED',
    UNAVAILABLE: 'UNAVAILABLE',
    NOT_CONFIGURED: 'NOT CONFIGURED',
    PERMISSION_REQUIRED: 'PERMISSION REQUIRED',
    UNKNOWN: 'UNKNOWN',
  });

  const ALLOWED_EVENT_TYPES = new Set([
    'api_error',
    'api_fallback',
    'ws_lifecycle',
    'tts_fallback',
    'sync_result',
    'sync_conflict',
    'stream_recovery',
    'sse_trailing_flush',
    'sandbox_run',
    'proposal_outcome',
    'user_correction',
    'memory_conflict',
    'unhandled_intent',
    'diagnostic_run',
    'connector_result',
    'self_repair',
  ]);

  const IDENTITY_PROFILE = Object.freeze({
    name: 'FRIDAY',
    role: 'Personal planning, study, engineering, and reflective co-pilot inside DIARY75',
    personaVersion: '2.0',
    locale: 'en-GB',
    voiceName: 'Zephyr',
    scientificNote:
      'I use functional self-monitoring (real status checks, event logs, and verified history). I do not have genuine consciousness, feelings, or access to hidden internal reasoning.',
    autonomyBoundary:
      'I can run live self-repair checks (unsticking audio/voice state, clearing transient cooldowns, activating cached updates, drafting inspectable code patches, and pushing them to isolated friday/repair_* branches) autonomously. Modifying main, security rules, production deployments, external connections, or deleting user data always requires explicit human approval.',
  });

  // Persistent baseline development history (separate from temporary runtime operational state)
  const DEVELOPMENT_HISTORY = Object.freeze([
    Object.freeze({
      id: 'dev_memory_5layer',
      category: 'capability',
      title: '5-layer structured memory engine',
      summary: 'Separated PERSONAL, LONG_TERM, WORKING, EPISODIC, and DOMAIN memory with conflict superseding, tombstones, and 96-dim local semantic vectors.',
      status: 'completed',
      outcome: 'Persistent recall across sessions with user-controlled editing and deletion.',
    }),
    Object.freeze({
      id: 'dev_live_voice',
      category: 'capability',
      title: 'Bidirectional live voice & VAD barge-in',
      summary: 'Added /ws/friday-live streaming voice calls with AudioWorklet mic pipeline, adaptive VAD interruption, and HTTP speech fallback.',
      status: 'completed',
      outcome: 'Real-time voice conversation with automatic turn fallback when WebSocket is unavailable.',
    }),
    Object.freeze({
      id: 'dev_origin_hardening',
      category: 'fix',
      title: 'Proxy-aware origin validation & error classification',
      summary: 'Unified URL.origin normalization across HTTP CORS and /ws/friday-live, enforced first-hop X-Forwarded-Host checks, restricted Sec-Fetch-Site fallback to HTTPS, and expanded secret/JWT redaction.',
      status: 'completed',
      outcome: 'Verified locally against a fresh server.js process (403 on spoofed origins, 401 on missing auth, 204 on approved preflight).',
    }),
    Object.freeze({
      id: 'dev_sync_optimization',
      category: 'upgrade',
      title: 'Cross-device sync hardening & read reduction',
      summary: 'Fixed 7-collection deletion tombstones, isolated per-UID Google tokens, added schema v2 thread merging, and cut automatic sync reads from 14 to 7.',
      status: 'completed',
      outcome: '107/107 baseline automated tests verified passing prior to self-awareness rollout.',
    }),
    Object.freeze({
      id: 'dev_self_awareness_v1',
      category: 'capability',
      title: 'Functional self-awareness & investigative introspection v1',
      summary: 'Added persistent self-model, 6-state operational health probes, sanitized telemetry ring buffer, evidence-backed recommendations, and measurable improvement tracking.',
      status: 'completed',
      outcome: 'Self-diagnostic commands operate deterministically from live local checks without extra LLM calls.',
    }),
    Object.freeze({
      id: 'dev_phase5_conversational_intelligence',
      category: 'capability',
      title: 'Phase 5: Conversational intelligence & Iron Man persona refinement',
      summary: 'Natural greetings without unsolicited stats, contextual follow-ups, strict action approval gating, verified completion reporting, and improved browser voice turn-taking.',
      status: 'completed',
      outcome: 'Elevated conversational intelligence with zero unsolicited diagnostics in casual dialogue.',
    }),
  ]);

  const KNOWN_PLATFORM_LIMITATIONS = Object.freeze([
    'Cannot possess genuine consciousness, emotions, or inspect hidden model thoughts.',
    'Cannot modify my own source code, security rules, or deploy updates without explicit human approval.',
    'Background periodic sync and passive microphone access are restricted by browser/PWA policies (especially on iOS Safari).',
    'Cloudflare Worker free-tier backend handles stateless HTTP/SSE chat turns without persistent /ws/friday-live WebSockets or background server cron loops.',
    'GitHub Pages builds default to the Cloudflare Worker HTTPS backend and use browser SpeechRecognition / speechSynthesis for Call Mode.',
  ]);

  function sanitizeTelemetryDetail(raw, maxLen = 140) {
    if (raw === null || raw === undefined) return '';
    let out = String(raw)
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
      .replace(/([?&](?:token|key|apiKey|access_token)=)[^&\s]+/gi, '$1[redacted]')
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-jwt]')
      .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[redacted-key]')
      .replace(/\bsk-[0-9A-Za-z_-]{12,}\b/g, '[redacted-key]')
      .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}\b/g, '[redacted-token]')
      .replace(/\bgithub_pat_[0-9A-Za-z_]{20,}\b/g, '[redacted-token]')
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[redacted-email]')
      .replace(/\s+/g, ' ')
      .trim();
    return out.slice(0, maxLen);
  }

  function sanitizeTelemetryEvent(raw, now = Date.now()) {
    if (!raw || typeof raw !== 'object') return null;
    const type = String(raw.type || '').trim();
    if (!ALLOWED_EVENT_TYPES.has(type)) return null;
    const entry = {
      id: typeof raw.id === 'string' && /^[A-Za-z0-9_-]{3,40}$/.test(raw.id)
        ? raw.id
        : `ev_${Number(now).toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      ts: Number.isFinite(Number(raw.ts)) && Number(raw.ts) > 0 ? Math.floor(Number(raw.ts)) : Math.floor(now),
    };
    if (typeof raw.route === 'string') entry.route = sanitizeTelemetryDetail(raw.route.split('?')[0], 64);
    if (typeof raw.from === 'string') entry.from = sanitizeTelemetryDetail(raw.from, 40);
    if (typeof raw.to === 'string') entry.to = sanitizeTelemetryDetail(raw.to, 40);
    if (typeof raw.errorCode === 'string') entry.errorCode = sanitizeTelemetryDetail(raw.errorCode, 40);
    if (typeof raw.reason === 'string') entry.reason = sanitizeTelemetryDetail(raw.reason, 80);
    if (typeof raw.collection === 'string') entry.collection = sanitizeTelemetryDetail(raw.collection, 32);
    if (typeof raw.op === 'string') entry.op = sanitizeTelemetryDetail(raw.op, 24);
    if (typeof raw.outcome === 'string') entry.outcome = sanitizeTelemetryDetail(raw.outcome, 32);
    if (typeof raw.detail === 'string') entry.detail = sanitizeTelemetryDetail(raw.detail, 120);
    if (Number.isFinite(Number(raw.status))) entry.status = Math.max(0, Math.min(599, Math.floor(Number(raw.status))));
    if (Number.isFinite(Number(raw.closeCode))) entry.closeCode = Math.max(0, Math.min(4999, Math.floor(Number(raw.closeCode))));
    if (Number.isFinite(Number(raw.latencyMs))) entry.latencyMs = Math.max(0, Math.min(300000, Math.round(Number(raw.latencyMs))));
    if (typeof raw.ok === 'boolean') entry.ok = raw.ok;
    if (typeof raw.extrasFallbackUsed === 'boolean') entry.extrasFallbackUsed = raw.extrasFallbackUsed;
    return entry;
  }

  function appendTelemetryEvent(list, rawEvent, now = Date.now()) {
    const clean = sanitizeTelemetryEvent(rawEvent, now);
    const cur = Array.isArray(list) ? list.filter(Boolean) : [];
    if (!clean) return cur.slice(-MAX_TELEMETRY_EVENTS);
    return [...cur, clean].slice(-MAX_TELEMETRY_EVENTS);
  }

  function computeMetrics(events, windowDays = 7, now = Date.now()) {
    const cutoff = now - Math.max(1, windowDays) * 86_400_000;
    const recent = (Array.isArray(events) ? events : []).filter(e => e && Number(e.ts) >= cutoff);

    const apiErrors = recent.filter(e => e.type === 'api_error');
    const apiFallbacks = recent.filter(e => e.type === 'api_fallback');
    const wsEvents = recent.filter(e => e.type === 'ws_lifecycle');
    const wsConnected = wsEvents.filter(e => e.outcome === 'connected').length;
    const wsFallbacks = wsEvents.filter(e => e.outcome === 'fallback_to_http' || e.outcome === 'failed').length;
    const wsAttempts = wsConnected + wsFallbacks;

    const ttsFallbacks = recent.filter(e => e.type === 'tts_fallback');
    const syncEvents = recent.filter(e => e.type === 'sync_result');
    const syncFailures = syncEvents.filter(e => e.ok === false).length;
    const extrasFallbackHits = syncEvents.filter(e => e.extrasFallbackUsed === true).length;

    const proposalEvents = recent.filter(e => e.type === 'proposal_outcome');
    const propApproved = proposalEvents.filter(e => e.outcome === 'approved').length;
    const propDismissed = proposalEvents.filter(e => e.outcome === 'dismissed').length;
    const propUndone = proposalEvents.filter(e => e.outcome === 'undone').length;
    const propDecisions = propApproved + propDismissed;

    const undoByCollection = {};
    for (const ev of proposalEvents) {
      if (ev.outcome === 'undone' && ev.collection) {
        undoByCollection[ev.collection] = (undoByCollection[ev.collection] || 0) + 1;
      }
    }

    const errorCodeCounts = {};
    for (const ev of apiErrors) {
      const code = ev.errorCode || (ev.status ? `http_${ev.status}` : 'unknown');
      errorCodeCounts[code] = (errorCodeCounts[code] || 0) + 1;
    }
    const repeatedErrors = Object.entries(errorCodeCounts)
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => ({ code, count }));

    const latencies = recent
      .filter(e => Number.isFinite(e.latencyMs) && e.latencyMs > 0)
      .map(e => e.latencyMs);
    const avgLatencyMs = latencies.length
      ? Math.round(latencies.reduce((s, v) => s + v, 0) / latencies.length)
      : null;

    const correctionCount = recent.filter(e => e.type === 'user_correction').length;
    const memoryConflicts = recent.filter(e => e.type === 'memory_conflict').length;
    const unhandledIntents = recent.filter(e => e.type === 'unhandled_intent').length;
    const connectorFailures = recent.filter(e => e.type === 'connector_result' && e.ok === false).length;

    return {
      windowDays,
      totalEvents: recent.length,
      apiErrorCount: apiErrors.length,
      apiFallbackCount: apiFallbacks.length,
      repeatedErrors,
      wsConnected,
      wsFallbacks,
      wsAttempts,
      wsFallbackRate: wsAttempts > 0 ? Math.round((wsFallbacks / wsAttempts) * 100) / 100 : null,
      ttsFallbackCount: ttsFallbacks.length,
      syncAttempts: syncEvents.length,
      syncFailures,
      extrasFallbackHits,
      proposalApproved: propApproved,
      proposalDismissed: propDismissed,
      proposalUndone: propUndone,
      proposalAcceptRate: propDecisions > 0 ? Math.round((propApproved / propDecisions) * 100) / 100 : null,
      undoRate: propApproved > 0 ? Math.round((propUndone / propApproved) * 100) / 100 : null,
      undoByCollection,
      avgLatencyMs,
      correctionCount,
      memoryConflicts,
      unhandledIntents,
      connectorFailures,
      recentErrors: apiErrors.slice(-8).reverse().map(e => ({
        ts: e.ts,
        route: e.route || 'unknown',
        status: e.status || 0,
        errorCode: e.errorCode || 'unknown',
        reason: e.reason || '',
      })),
    };
  }

  function evaluateCapabilities(input = {}) {
    const now = Number(input.now) || Date.now();
    const online = input.online !== false;
    const backendChecked = input.backendChecked === true;
    const backendOk = input.backendOk === true;
    const serverStatus = input.serverStatus && typeof input.serverStatus === 'object' ? input.serverStatus : null;
    const workerOverride = Boolean(input.workerOverride);
    const apiOriginMissing = Boolean(input.apiOriginMissing) && !workerOverride;
    const syncState = input.syncState && typeof input.syncState === 'object' ? input.syncState : null;
    const metrics = input.metrics || computeMetrics([]);
    const micPerm = String(input.micPermission || 'unknown').toLowerCase();
    const memStats = input.memoryStats || null;
    const swActive = input.swActive;
    const connectorsCount = Number(input.connectorsCount) || 0;
    const liveWsState = String(input.liveWsState || 'idle');
    const lastChecked = Number(input.lastProbeAt) || (backendChecked ? now : 0);

    const row = (id, label, status, source, detail) => ({
      id,
      label,
      status,
      source,
      lastCheckedAt: lastChecked || now,
      detail: sanitizeTelemetryDetail(detail, 120),
    });

    const missingOriginMsg = 'Backend origin (diary75-api-origin) not configured for this GitHub Pages host.';

    const isWorkerMode = Boolean(workerOverride || serverStatus?.workerMode || serverStatus?.mode === 'worker');
    const ownerMissing = Boolean(isWorkerMode && serverStatus && serverStatus.ownerLocked === false);

    const backendStatus = !online
      ? HEALTH_STATES.UNAVAILABLE
      : apiOriginMissing
        ? HEALTH_STATES.NOT_CONFIGURED
        : !backendChecked
          ? HEALTH_STATES.UNKNOWN
          : !backendOk
            ? HEALTH_STATES.UNAVAILABLE
            : ownerMissing
              ? HEALTH_STATES.NOT_CONFIGURED
              : (serverStatus?.primaryCooldownActive ? HEALTH_STATES.DEGRADED : HEALTH_STATES.HEALTHY);
    const backendDetail = !online
      ? 'Browser reports offline.'
      : apiOriginMissing
        ? missingOriginMsg
        : !backendChecked
          ? 'Backend has not been probed yet.'
          : !backendOk
            ? 'Backend health probe failed.'
            : ownerMissing
              ? 'Worker FRIDAY_OWNER_EMAIL secret is not configured (fail-closed).'
              : (serverStatus?.primaryCooldownActive
                ? `Running on fallback model (${serverStatus.fallbackModel || 'fallback'}).`
                : `Reachable (${serverStatus?.activeChatModel || serverStatus?.model || 'configured'}).`);

    const chatStatus = !online
      ? HEALTH_STATES.UNAVAILABLE
      : workerOverride
        ? HEALTH_STATES.HEALTHY
        : apiOriginMissing
          ? HEALTH_STATES.NOT_CONFIGURED
          : !backendChecked
            ? HEALTH_STATES.UNKNOWN
            : !serverStatus?.configured
              ? HEALTH_STATES.NOT_CONFIGURED
              : serverStatus?.primaryCooldownActive
                ? HEALTH_STATES.DEGRADED
                : HEALTH_STATES.HEALTHY;

    const liveVoiceStatus = !online
      ? HEALTH_STATES.UNAVAILABLE
      : isWorkerMode || apiOriginMissing
        ? HEALTH_STATES.NOT_CONFIGURED
        : !backendChecked
          ? HEALTH_STATES.UNKNOWN
          : !serverStatus?.liveVoiceReady
            ? HEALTH_STATES.NOT_CONFIGURED
            : (metrics.wsAttempts >= 2 && (metrics.wsFallbackRate || 0) >= 0.35)
              ? HEALTH_STATES.DEGRADED
              : HEALTH_STATES.HEALTHY;

    const ttsStatus = !online
      ? HEALTH_STATES.UNAVAILABLE
      : apiOriginMissing
        ? HEALTH_STATES.NOT_CONFIGURED
        : !backendChecked
          ? HEALTH_STATES.UNKNOWN
          : serverStatus?.elevenLabsConfigured
            ? (metrics.ttsFallbackCount >= 3 ? HEALTH_STATES.DEGRADED : HEALTH_STATES.HEALTHY)
            : (isWorkerMode && serverStatus?.configured && serverStatus?.ttsProvider === 'browser')
              ? HEALTH_STATES.HEALTHY
              : serverStatus?.configured
                ? (metrics.ttsFallbackCount >= 3 ? HEALTH_STATES.DEGRADED : HEALTH_STATES.HEALTHY)
                : HEALTH_STATES.NOT_CONFIGURED;
    const ttsDetail = apiOriginMissing
      ? missingOriginMsg
      : !backendChecked
        ? 'Voice engine not probed yet.'
        : serverStatus?.elevenLabsConfigured
          ? `ElevenLabs configured (${serverStatus.elevenLabsModel || 'studio UK voice'}).`
          : (isWorkerMode && serverStatus?.configured && serverStatus?.ttsProvider === 'gemini')
            ? `Gemini Studio TTS active (${serverStatus.ttsVoice || 'Zephyr'}) via Cloudflare Worker.`
            : (isWorkerMode && serverStatus?.configured && serverStatus?.ttsProvider === 'browser')
              ? 'Browser Web Speech active (Cloudflare Worker zero-cost voice mode).'
              : serverStatus?.configured
                ? `Gemini Studio TTS active (${serverStatus.ttsVoice || 'Zephyr'}).`
                : 'Server TTS key not configured; browser speech only.';

    const authStatus = !syncState
      ? HEALTH_STATES.UNKNOWN
      : syncState.signedIn
        ? HEALTH_STATES.HEALTHY
        : HEALTH_STATES.PERMISSION_REQUIRED;

    const syncErr = syncState?.lastSyncError || syncState?.lastContinuityError || '';
    const syncStatus = !syncState
      ? HEALTH_STATES.UNKNOWN
      : !syncState.signedIn
        ? HEALTH_STATES.PERMISSION_REQUIRED
        : !online
          ? HEALTH_STATES.UNAVAILABLE
          : syncErr
            ? HEALTH_STATES.DEGRADED
            : syncState.extrasFallbackUsed || syncState.continuityFallbackUsed
              ? HEALTH_STATES.DEGRADED
              : syncState.autoSync || syncState.pending
                ? HEALTH_STATES.HEALTHY
                : HEALTH_STATES.NOT_CONFIGURED;
    const syncDetail = !syncState
      ? 'Sync state unavailable.'
      : !syncState.signedIn
        ? 'Sign in required for cloud sync.'
        : !online
          ? 'Offline — local changes queued.'
          : syncErr
            ? `Last sync issue: ${syncErr}`
            : syncState.extrasFallbackUsed
              ? 'Using resources fallback doc for extras/state.'
              : syncState.continuityFallbackUsed
                ? 'Using resources fallback doc for friday_continuity.'
                : syncState.pending
                  ? 'Auto-sync active — saving latest changes.'
                  : syncState.lastSyncAt || syncState.lastContinuitySyncAt
                    ? `Last synced ${new Date(syncState.lastSyncAt || syncState.lastContinuitySyncAt).toISOString().slice(11, 16)} UTC.`
                    : 'Auto-sync enabled; awaiting first sync.';

    const memStatus = !memStats
      ? HEALTH_STATES.UNKNOWN
      : memStats.error
        ? HEALTH_STATES.UNAVAILABLE
        : memStats.count >= Math.floor((memStats.cap || 80) * 0.85)
          ? HEALTH_STATES.DEGRADED
          : HEALTH_STATES.HEALTHY;

    const micStatus = micPerm === 'granted'
      ? HEALTH_STATES.HEALTHY
      : (micPerm === 'prompt' || micPerm === 'denied')
        ? HEALTH_STATES.PERMISSION_REQUIRED
        : HEALTH_STATES.UNKNOWN;

    const googleStatus = !syncState
      ? HEALTH_STATES.UNKNOWN
      : syncState.googleConnected
        ? HEALTH_STATES.HEALTHY
        : HEALTH_STATES.NOT_CONFIGURED;

    const pwaStatus = !online
      ? HEALTH_STATES.UNAVAILABLE
      : swActive === true
        ? HEALTH_STATES.HEALTHY
        : swActive === false
          ? HEALTH_STATES.DEGRADED
          : HEALTH_STATES.UNKNOWN;

    return [
      row('backend', 'FRIDAY Backend', backendStatus, isWorkerMode ? 'worker:/api/friday/status' : '/api/friday/status', backendDetail),
      row('chat_api', 'Chat & Streaming', chatStatus, workerOverride ? 'worker' : '/api/friday/stream',
        isWorkerMode
          ? (serverStatus?.streamingReady ? 'Cloudflare Worker SSE streaming & HTTP chat ready.' : 'Using custom Worker endpoint (HTTP chat ready; WS unavailable).')
          : (serverStatus?.streamingReady ? 'Streaming endpoint ready.' : backendDetail)),
      row('live_voice', 'Live Voice (WS)', liveVoiceStatus, '/ws/friday-live',
        liveWsState === 'open'
          ? 'WebSocket call currently active.'
          : (metrics.wsAttempts >= 2 && (metrics.wsFallbackRate || 0) >= 0.35
            ? `High HTTP fallback rate (${Math.round((metrics.wsFallbackRate || 0) * 100)}% of ${metrics.wsAttempts} attempts).`
            : (isWorkerMode ? 'Not used in Cloudflare Worker free mode (uses browser/turn voice).' : 'Ready when backend and auth are active.'))),
      row('tts', 'Speech Output (TTS)', ttsStatus, 'tts', ttsDetail),
      row('auth', 'Firebase Sign-In', authStatus, 'firebase-auth',
        syncState?.signedIn ? 'Signed-in session active (account-isolated).' : 'Sign in required to unlock FRIDAY and sync.'),
      row('sync', 'Cloud Sync', syncStatus, 'firestore', syncDetail),
      row('memory', '5-Layer Memory', memStatus, 'local-memory',
        memStats ? `${memStats.count}/${memStats.cap || 80} facts stored (${memStats.lessonsCount || 0} lessons separate).` : 'Memory store not checked.'),
      row('microphone', 'Microphone Access', micStatus, 'navigator.permissions',
        micPerm === 'granted' ? 'Permission granted.' : micPerm === 'denied' ? 'Blocked by browser settings.' : micPerm === 'prompt' ? 'Browser will ask when calling.' : 'Permission query unsupported in this browser.'),
      row('google_tools', 'Google Calendar & Drive', googleStatus, 'oauth',
        syncState?.googleConnected ? 'Session token active.' : 'Not connected in this session.'),
      row('connectors', 'Custom Connectors', connectorsCount > 0 ? (metrics.connectorFailures > 0 ? HEALTH_STATES.DEGRADED : HEALTH_STATES.HEALTHY) : HEALTH_STATES.NOT_CONFIGURED, 'connectors',
        connectorsCount > 0 ? `${connectorsCount} enabled (${metrics.connectorFailures} recent failure(s)).` : 'No custom workflow connectors enabled.'),
      row('network_pwa', 'Network & Offline Shell', pwaStatus, 'service-worker',
        !online ? 'Offline — local planner & cached shell active.' : swActive === true ? 'Online with active service worker cache.' : 'Online; service worker status unverified.'),
    ];
  }

  function investigateIssues(metrics, capabilities, memoryStats = null, syncState = null) {
    const m = metrics || computeMetrics([]);
    const caps = Array.isArray(capabilities) ? capabilities : [];
    const capById = Object.fromEntries(caps.map(c => [c.id, c]));
    const findings = [];

    // 1. Live voice WebSocket reliability
    if (m.wsAttempts >= 2 && (m.wsFallbackRate || 0) >= 0.30) {
      findings.push({
        id: 'rec_ws_reliability',
        category: 'voice',
        title: 'Live voice WebSocket reliability',
        symptom: `${m.wsFallbacks} of ${m.wsAttempts} live voice connection attempts fell back to HTTP or failed (${Math.round((m.wsFallbackRate || 0) * 100)}%).`,
        evidence: { metric: 'wsFallbackRate', value: m.wsFallbackRate, sampleSize: m.wsAttempts, windowDays: m.windowDays },
        possibleCauses: [
          'Transient network drops during call setup',
          'Proxy origin mismatch or expired Firebase ID token on WS upgrade',
          'Backend cold start or WebSocket upgrade timeout (9s)',
        ],
        rootCauseHypothesis: 'Insufficient observable detail to isolate single cause; check close codes and origin/auth rejection ratio first.',
        confidence: m.wsAttempts >= 6 ? 'high' : 'medium',
        proportionateFix: 'Inspect last WS close code, verify ALLOWED_ORIGIN on backend, and add bounded exponential-backoff reconnect with turn recovery.',
        verificationMethod: 'Measure wsFallbackRate across the next 5+ live call attempts after remediation.',
        expectedOutcome: 'Reduce wsFallbackRate below 15%.',
        baseline: { metric: 'wsFallbackRate', value: m.wsFallbackRate, sampleSize: m.wsAttempts },
        severity: 'P1',
        dependencies: ['server.js (/ws/friday-live)', 'friday-client.js (startLiveVoiceCall)'],
        risks: 'Reconnecting blindly could replay buffered audio or duplicate turns.',
        requiresApproval: true,
      });
    }

    // 2. Repeated or recent API errors (surface even a single recent failure instead of hiding it)
    if (m.repeatedErrors && m.repeatedErrors.length > 0) {
      const top = m.repeatedErrors[0];
      const latestMatch = (m.recentErrors || []).find(e => (e.errorCode || `http_${e.status}`) === top.code) || m.recentErrors?.[0];
      findings.push({
        id: `rec_api_err_${top.code}`,
        category: 'reliability',
        title: `Repeated API failure (${top.code})`,
        symptom: `Observed ${top.count} API error(s) with code "${top.code}" in the last ${m.windowDays} days${latestMatch ? ` (latest: HTTP ${latestMatch.status || 0} on ${latestMatch.route}${latestMatch.reason ? `, reason: ${latestMatch.reason}` : ''})` : ''}.`,
        evidence: { metric: 'apiErrorCount', code: top.code, value: top.count, sampleSize: m.apiErrorCount, latestStatus: latestMatch?.status || 0, latestRoute: latestMatch?.route || '', reason: latestMatch?.reason || '', windowDays: m.windowDays },
        possibleCauses: top.code === 'invalid_auth' || top.code === 'expired_token'
          ? ['Origin allowlist mismatch behind proxy or Worker', 'Expired Firebase ID token or wrong account session']
          : top.code === 'rate_limit'
            ? ['Free-tier quota burst reached', 'Primary model cooling down']
            : ['Backend/Worker timeout, missing deployment, or upstream provider error'],
        rootCauseHypothesis: top.code === 'invalid_auth'
          ? 'Likely origin or authorization rejection on the backend — verify HTTP 403 reason before changing client code.'
          : `Recurring "${top.code}" on ${latestMatch?.route || '/api/friday'} — inspect route response status and Worker/upstream logs.`,
        confidence: top.count >= 4 ? 'high' : 'medium',
        proportionateFix: top.code === 'invalid_auth'
          ? 'Verify backend ALLOWED_ORIGIN and refresh Google sign-in session.'
          : top.code === 'rate_limit'
            ? 'Avoid automated retries/background quota calls and wait for the hourly/minute window to reset.'
            : 'Check backend route status, timeout budget, and upstream Gemini key configuration.',
        verificationMethod: `Confirm zero recurring "${top.code}" errors across the next 10 API turns.`,
        expectedOutcome: `Reduce "${top.code}" occurrences to 0–1 per ${m.windowDays} days.`,
        baseline: { metric: `error:${top.code}`, value: top.count, sampleSize: m.apiErrorCount },
        severity: top.count >= 4 ? 'P1' : 'P2',
        dependencies: ['worker/index.js', 'server.js', 'friday-client.js'],
        risks: 'Suppressing errors without fixing cause can hide real auth/quota failures.',
        requiresApproval: true,
      });
    } else if (m.apiErrorCount === 1 && Array.isArray(m.recentErrors) && m.recentErrors.length > 0) {
      const latest = m.recentErrors[0];
      const errCode = latest.errorCode || `http_${latest.status || 0}`;
      findings.push({
        id: `rec_api_err_recent_${errCode}`,
        category: 'reliability',
        title: `Recent API error (${errCode})`,
        symptom: `Observed 1 recent API failure on ${latest.route} (HTTP ${latest.status || 0}, code "${errCode}"${latest.reason ? `, reason: ${latest.reason}` : ''}).`,
        evidence: { metric: 'apiErrorCount', code: errCode, value: 1, latestStatus: latest.status || 0, latestRoute: latest.route, reason: latest.reason || '', windowDays: m.windowDays },
        possibleCauses: errCode === 'invalid_auth' || errCode === 'expired_token'
          ? ['Origin allowlist mismatch or stale Firebase token']
          : errCode === 'rate_limit'
            ? ['Free-tier quota burst or rate limit reached']
            : ['Request timeout, network interruption, or upstream provider hiccup'],
        rootCauseHypothesis: `Single recorded "${errCode}" event — insufficient sample size to confirm whether it is a systemic bug or one-off blip.`,
        confidence: latest.reason ? 'medium' : 'low',
        proportionateFix: errCode === 'invalid_auth'
          ? 'Verify ALLOWED_ORIGIN / auth token before retrying.'
          : 'Monitor the next few requests and inspect failing route HTTP status if it recurs.',
        verificationMethod: `Run 3–5 normal turns without another "${errCode}" error.`,
        expectedOutcome: 'No repeat of this error.',
        baseline: { metric: `error:${errCode}`, value: 1, sampleSize: 1 },
        severity: 'P2',
        dependencies: ['worker/index.js', 'friday-client.js'],
        risks: 'One-off transient errors should not trigger unnecessary config changes.',
        requiresApproval: true,
      });
    }

    // 2b. Unreachable or unconfigured backend
    if (capById.backend && [HEALTH_STATES.UNAVAILABLE, HEALTH_STATES.NOT_CONFIGURED].includes(capById.backend.status)) {
      findings.push({
        id: 'rec_backend_unreachable',
        category: 'reliability',
        title: `Backend ${capById.backend.status === HEALTH_STATES.NOT_CONFIGURED ? 'not configured' : 'unreachable'}`,
        symptom: capById.backend.detail || `FRIDAY backend check returned ${capById.backend.status}.`,
        evidence: { metric: 'backendStatus', value: capById.backend.status, detail: capById.backend.detail || '' },
        possibleCauses: capById.backend.status === HEALTH_STATES.NOT_CONFIGURED
          ? ['diary75-api-origin meta tag or localStorage endpoint not pointing to HTTPS Worker']
          : ['Browser offline', 'Worker endpoint missing GET /api/friday/status or unreachable'],
        rootCauseHypothesis: capById.backend.status === HEALTH_STATES.NOT_CONFIGURED
          ? 'Confirmed missing API origin configuration on static host.'
          : 'Health probe failed to reach /api/friday/status cleanly.',
        confidence: 'high',
        proportionateFix: 'Confirm diary75-api-origin URL and verify Worker responds HTTP 200 on GET /api/friday/status.',
        verificationMethod: 'Run "Run a self-diagnostic" and confirm FRIDAY Backend reads HEALTHY.',
        expectedOutcome: 'FRIDAY Backend changes to HEALTHY.',
        baseline: { metric: 'backendStatus', value: capById.backend.status },
        severity: 'P1',
        dependencies: ['worker/index.js', 'friday-client.js'],
        risks: 'Local deterministic fallback stays available while backend is unreachable.',
        requiresApproval: true,
      });
    }

    // 3. TTS fallback degradation
    if (m.ttsFallbackCount >= 3 || (capById.tts?.status === HEALTH_STATES.DEGRADED && !/Gemini Studio TTS active/i.test(capById.tts.detail || ''))) {
      findings.push({
        id: 'rec_tts_fallback',
        category: 'voice',
        title: 'Frequent TTS voice fallback',
        symptom: `Voice output fell back ${m.ttsFallbackCount} time(s) over ${m.windowDays} days.`,
        evidence: { metric: 'ttsFallbackCount', value: m.ttsFallbackCount, sampleSize: m.ttsFallbackCount, windowDays: m.windowDays },
        possibleCauses: ['Provider rate-limit cooldown', 'Temporary voice synthesis timeout', 'Network timeout on /api/friday/speak'],
        rootCauseHypothesis: 'Hypothesis: primary TTS provider hit temporary rate-limit or network fallback.',
        confidence: m.ttsFallbackCount >= 5 ? 'medium' : 'low',
        proportionateFix: 'Wait for temporary voice quota cooldown or keep browser speech fallback enabled.',
        verificationMethod: 'Track ttsFallbackCount across the next 10 spoken replies.',
        expectedOutcome: 'Zero unexpected TTS fallbacks per 10 replies.',
        baseline: { metric: 'ttsFallbackCount', value: m.ttsFallbackCount, sampleSize: m.ttsFallbackCount },
        severity: 'P2',
        dependencies: ['worker/index.js (/api/friday/speak)', 'server.js (/api/friday/speak-stream)'],
        risks: 'Switching providers changes vocal cadence slightly.',
        requiresApproval: true,
      });
    }

    // 4. Memory capacity approaching limit
    if (memoryStats && Number(memoryStats.count) >= Math.floor(Number(memoryStats.cap || 80) * 0.85)) {
      const cap = Number(memoryStats.cap || 80);
      findings.push({
        id: 'rec_memory_capacity',
        category: 'memory',
        title: 'Long-term memory nearing cap',
        symptom: `${memoryStats.count} of ${cap} memory slots are currently in use.`,
        evidence: { metric: 'memoryUsageRatio', value: Math.round((memoryStats.count / cap) * 100) / 100, sampleSize: memoryStats.count, cap },
        possibleCauses: ['Accumulated temporary WORKING or older EPISODIC digests', 'Duplicate paraphrases surviving dedupe'],
        rootCauseHypothesis: 'Normal growth against MAX_MEMORIES=80; overflow facts automatically move to the searchable cold archive.',
        confidence: 'high',
        proportionateFix: 'Review and prune stale WORKING items anytime; older facts remain searchable in the cold archive.',
        verificationMethod: 'Verify memory usage stays healthy while keeping PERSONAL/explicit facts pinned in active recall.',
        expectedOutcome: 'Active memory stays lean while older facts remain retrievable from cold archive.',
        baseline: { metric: 'memoryUsageCount', value: memoryStats.count, cap },
        severity: 'P2',
        dependencies: ['friday-memory.js'],
        risks: 'Over-pruning could remove useful older context.',
        requiresApproval: true,
      });
    }

    // 5. High proposal undo rate
    if (m.proposalApproved >= 4 && (m.undoRate || 0) >= 0.25) {
      const topCol = Object.entries(m.undoByCollection || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || 'mixed';
      findings.push({
        id: 'rec_proposal_precision',
        category: 'ux',
        title: 'Elevated planner action undo rate',
        symptom: `${m.proposalUndone} of ${m.proposalApproved} approved actions were undone (${Math.round((m.undoRate || 0) * 100)}%).`,
        evidence: { metric: 'undoRate', value: m.undoRate, sampleSize: m.proposalApproved, topCollection: topCol, windowDays: m.windowDays },
        possibleCauses: ['Ambiguous relative dates', 'Over-eager auto-proposals in multi-step requests'],
        rootCauseHypothesis: `Hypothesis: proposals touching "${topCol}" may need clearer confirmation wording.`,
        confidence: m.proposalApproved >= 8 ? 'medium' : 'low',
        proportionateFix: `Ask one brief clarifying question before proposing changes on "${topCol}" when date/target is ambiguous.`,
        verificationMethod: 'Track undoRate over the next 8 approved actions.',
        expectedOutcome: 'Reduce undoRate below 10%.',
        baseline: { metric: 'undoRate', value: m.undoRate, sampleSize: m.proposalApproved },
        severity: 'P2',
        dependencies: ['friday-actions.js', 'friday-client.js'],
        risks: 'Asking extra clarifying questions adds one turn on ambiguous requests.',
        requiresApproval: true,
      });
    }

    // 6. Sync issues / extras fallback
    if (syncState?.extrasFallbackUsed || m.extrasFallbackHits >= 1 || m.syncFailures >= 2) {
      findings.push({
        id: 'rec_sync_health',
        category: 'sync',
        title: 'Firestore sync fallback or failures observed',
        symptom: m.syncFailures >= 2
          ? `${m.syncFailures} sync failures recorded in ${m.windowDays} days.`
          : 'Sync is writing extras/state via the resources/diary75_extras_state fallback document.',
        evidence: { metric: 'syncFailures', value: m.syncFailures, extrasFallbackHits: m.extrasFallbackHits, windowDays: m.windowDays },
        possibleCauses: ['Deployed firestore.rules missing extras/state rule', 'Temporary offline or token expiry during sync'],
        rootCauseHypothesis: syncState?.extrasFallbackUsed
          ? 'Confirmed fallback path active for extras/state (firestore.rules unchanged by design).'
          : 'Intermittent sync errors; inspect lastSyncError before altering rules.',
        confidence: syncState?.extrasFallbackUsed ? 'high' : 'medium',
        proportionateFix: 'Review Firestore rules deployment separately (with explicit approval) or check network/auth status.',
        verificationMethod: 'Confirm extrasFallbackUsed is false and syncFailures equals 0 across 5 sync cycles.',
        expectedOutcome: 'Direct extras/state sync with 0 failures.',
        baseline: { metric: 'syncFailures', value: m.syncFailures, extrasFallbackUsed: Boolean(syncState?.extrasFallbackUsed) },
        severity: 'P3',
        dependencies: ['firebase-client.js', 'firestore.rules (approval required)'],
        risks: 'Never alter firestore.rules without explicit review and backup.',
        requiresApproval: true,
      });
    }

    // 7. Microphone permission blocked/denied
    if (
      capById.microphone?.status === HEALTH_STATES.PERMISSION_REQUIRED &&
      !/will ask when calling/i.test(capById.microphone.detail || '')
    ) {
      findings.push({
        id: 'rec_mic_permission',
        category: 'voice',
        title: 'Microphone permission not granted',
        symptom: capById.microphone.detail || 'Browser has not granted microphone access.',
        evidence: { metric: 'micPermission', value: capById.microphone.status, sampleSize: 1 },
        possibleCauses: ['Permission denied or not yet prompted', 'Embedded preview iframe blocking mic access'],
        rootCauseHypothesis: 'Browser permission state directly prevents mic capture.',
        confidence: 'high',
        proportionateFix: 'Allow microphone access in browser site settings or open DIARY75 in a standalone Chrome/Edge window.',
        verificationMethod: 'Re-run self-diagnostic and confirm Microphone Access reads HEALTHY.',
        expectedOutcome: 'Microphone Access status changes to HEALTHY.',
        baseline: { metric: 'micPermission', value: capById.microphone.status },
        severity: 'P3',
        dependencies: ['Browser site permissions'],
        risks: 'None (standard user-granted permission).',
        requiresApproval: true,
      });
    }

    const order = { P1: 1, P2: 2, P3: 3 };
    return findings.sort((a, b) => (order[a.severity] || 9) - (order[b.severity] || 9));
  }

  function mergeRecommendations(investigations, existingBacklog, now = Date.now()) {
    const cur = Array.isArray(existingBacklog) ? existingBacklog.map(x => ({ ...x })) : [];
    const byId = new Map(cur.map(x => [x.id, x]));

    for (const inv of (Array.isArray(investigations) ? investigations : [])) {
      const existing = byId.get(inv.id);
      if (existing) {
        // Respect rejected/completed items unless issue worsened substantially? Keep user decision sticky.
        if (existing.status === 'rejected' || existing.status === 'completed') {
          existing.lastSeenAt = now;
          continue;
        }
        existing.symptom = inv.symptom;
        existing.evidence = inv.evidence;
        existing.confidence = inv.confidence;
        existing.lastSeenAt = now;
      } else {
        const item = {
          ...inv,
          status: 'open',
          actualOutcome: null,
          verifiedAt: null,
          firstSeenAt: now,
          lastSeenAt: now,
          decidedAt: null,
        };
        cur.push(item);
        byId.set(item.id, item);
      }
    }

    const order = { P1: 1, P2: 2, P3: 3 };
    cur.sort((a, b) => (order[a.severity] || 9) - (order[b.severity] || 9) || (b.lastSeenAt || 0) - (a.lastSeenAt || 0));
    return cur.slice(0, MAX_BACKLOG_ITEMS);
  }

  function setRecommendationStatus(backlog, id, newStatus, now = Date.now(), actualOutcome = null) {
    const allowed = new Set(['open', 'approved', 'rejected', 'completed']);
    if (!allowed.has(newStatus)) return Array.isArray(backlog) ? backlog : [];
    return (Array.isArray(backlog) ? backlog : []).map(item => {
      if (!item || item.id !== id) return item;
      return {
        ...item,
        status: newStatus,
        decidedAt: now,
        ...(actualOutcome ? { actualOutcome: sanitizeTelemetryDetail(actualOutcome, 180) } : {}),
      };
    });
  }

  // Strictly refuses to mark an improvement verified/completed without real measurable evidence
  function verifyImprovement(item, currentMetrics, extraEvidence = {}, now = Date.now()) {
    if (!item || !item.baseline) {
      return { verified: false, reason: 'No baseline measurement recorded for this improvement.' };
    }
    const m = currentMetrics || {};
    const metric = item.baseline.metric;
    const baseVal = Number(item.baseline.value);

    if (metric === 'wsFallbackRate') {
      if (Number(m.wsAttempts || 0) < 3) {
        return { verified: false, reason: `Need at least 3 post-change voice attempts to verify (have ${m.wsAttempts || 0}).` };
      }
      const curVal = Number(m.wsFallbackRate || 0);
      const improved = curVal < baseVal;
      return {
        verified: improved,
        actualOutcome: `wsFallbackRate moved from ${Math.round(baseVal * 100)}% to ${Math.round(curVal * 100)}% (${m.wsAttempts} attempts).`,
        reason: improved ? 'Measurable reduction observed.' : 'Fallback rate has not improved yet.',
        verifiedAt: improved ? now : null,
      };
    }

    if (metric === 'ttsFallbackCount') {
      const curVal = Number(m.ttsFallbackCount || 0);
      const improved = curVal < baseVal;
      return {
        verified: improved,
        actualOutcome: `ttsFallbackCount moved from ${baseVal} to ${curVal} in ${m.windowDays || 7}d window.`,
        reason: improved ? 'Fewer TTS fallbacks recorded.' : 'No reduction in TTS fallbacks yet.',
        verifiedAt: improved ? now : null,
      };
    }

    if (metric === 'undoRate') {
      if (Number(m.proposalApproved || 0) < 4) {
        return { verified: false, reason: `Need at least 4 approved proposals to verify (have ${m.proposalApproved || 0}).` };
      }
      const curVal = Number(m.undoRate || 0);
      const improved = curVal < baseVal;
      return {
        verified: improved,
        actualOutcome: `undoRate moved from ${Math.round(baseVal * 100)}% to ${Math.round(curVal * 100)}%.`,
        reason: improved ? 'Lower undo rate verified.' : 'Undo rate has not improved yet.',
        verifiedAt: improved ? now : null,
      };
    }

    if (metric === 'memoryUsageCount') {
      const curCount = Number(extraEvidence.memoryCount);
      if (!Number.isFinite(curCount)) {
        return { verified: false, reason: 'Current memory count is required to verify.' };
      }
      const improved = curCount < baseVal;
      return {
        verified: improved,
        actualOutcome: `Memory count moved from ${baseVal} to ${curCount}.`,
        reason: improved ? 'Memory headroom improved.' : 'Memory count has not decreased.',
        verifiedAt: improved ? now : null,
      };
    }

    if (metric === 'micPermission') {
      const curPerm = String(extraEvidence.micPermission || '').toLowerCase();
      const improved = curPerm === 'granted';
      return {
        verified: improved,
        actualOutcome: `Microphone permission is now "${curPerm || 'unknown'}".`,
        reason: improved ? 'Microphone access granted.' : 'Microphone permission is still not granted.',
        verifiedAt: improved ? now : null,
      };
    }

    if (typeof metric === 'string' && metric.startsWith('error:')) {
      const errCode = metric.slice(6);
      const found = (m.repeatedErrors || []).find(e => e.code === errCode);
      const curCount = found ? found.count : 0;
      const improved = curCount < baseVal;
      return {
        verified: improved,
        actualOutcome: `"${errCode}" count moved from ${baseVal} to ${curCount}.`,
        reason: improved ? 'Error frequency decreased.' : `Error "${errCode}" has not decreased yet.`,
        verifiedAt: improved ? now : null,
      };
    }

    if (metric === 'syncFailures') {
      const curVal = Number(m.syncFailures || 0);
      const fallbackNow = Boolean(extraEvidence.extrasFallbackUsed);
      const improved = curVal < baseVal || (Boolean(item.baseline.extrasFallbackUsed) && !fallbackNow);
      return {
        verified: improved,
        actualOutcome: `syncFailures: ${baseVal} → ${curVal}; extrasFallbackUsed: ${fallbackNow}.`,
        reason: improved ? 'Sync stability improved.' : 'No measurable sync improvement recorded yet.',
        verifiedAt: improved ? now : null,
      };
    }

    return { verified: false, reason: 'No automated verifier defined for this baseline metric.' };
  }

  function recordHistoryEntry(historyList, entry, now = Date.now()) {
    if (!entry || typeof entry !== 'object' || !entry.title) {
      return Array.isArray(historyList) ? historyList : [];
    }
    const clean = {
      id: sanitizeTelemetryDetail(entry.id || `hist_${now.toString(36)}`, 48),
      category: sanitizeTelemetryDetail(entry.category || 'decision', 24),
      title: sanitizeTelemetryDetail(entry.title, 100),
      summary: sanitizeTelemetryDetail(entry.summary || '', 200),
      status: sanitizeTelemetryDetail(entry.status || 'logged', 24),
      outcome: sanitizeTelemetryDetail(entry.outcome || '', 180),
      ts: Number.isFinite(Number(entry.ts)) ? Number(entry.ts) : now,
    };
    const prev = Array.isArray(historyList) ? historyList : [];
    return [clean, ...prev.filter(x => x && x.id !== clean.id)].slice(0, MAX_HISTORY_ENTRIES);
  }

  function addLesson(lessons, text, category = 'workflow', now = Date.now()) {
    const clean = sanitizeTelemetryDetail(text, 200);
    if (!clean) return Array.isArray(lessons) ? lessons : [];
    const key = clean.toLowerCase();
    const cur = Array.isArray(lessons) ? lessons : [];
    const filtered = cur.filter(x => x && String(x.text || '').toLowerCase() !== key);
    return [
      { id: `lsn_${now.toString(36)}_${Math.random().toString(36).slice(2, 5)}`, text: clean, category: sanitizeTelemetryDetail(category, 24), createdAt: now },
      ...filtered,
    ].slice(0, MAX_LESSONS);
  }

  function removeLesson(lessons, id) {
    return (Array.isArray(lessons) ? lessons : []).filter(x => x && x.id !== id);
  }

  function buildSelfModel(input = {}) {
    const now = Number(input.now) || Date.now();
    const metrics = input.metrics || computeMetrics(input.telemetryEvents || [], 7, now);
    const capabilities = evaluateCapabilities({ ...input, metrics, now });
    const unavailable = capabilities.filter(c => c.status === HEALTH_STATES.UNAVAILABLE || c.status === HEALTH_STATES.NOT_CONFIGURED || c.status === HEALTH_STATES.PERMISSION_REQUIRED);
    const degraded = capabilities.filter(c => c.status === HEALTH_STATES.DEGRADED);
    const userHistory = Array.isArray(input.userHistory) ? input.userHistory : [];
    const backlog = Array.isArray(input.backlog) ? input.backlog : [];

    return {
      schemaVersion: SELF_MODEL_SCHEMA_VERSION,
      // Persistent identity & development history (distinct from volatile operational state)
      identity: {
        ...IDENTITY_PROFILE,
        toneMode: String(input.toneMode || 'balanced'),
        activeApiOriginMode: input.workerOverride ? 'custom-worker' : (input.apiOrigin ? 'external-https' : 'same-origin'),
      },
      developmentHistory: [
        ...DEVELOPMENT_HISTORY,
        ...userHistory.slice(0, 20),
      ],
      // Volatile operational state (never persisted inside user memories)
      operationalState: {
        evaluatedAt: now,
        capabilities,
        unavailableCount: unavailable.length,
        degradedCount: degraded.length,
        activeProcesses: {
          liveWsState: String(input.liveWsState || 'idle'),
          streamInFlight: Boolean(input.streamInFlight),
          ttsPlaying: Boolean(input.ttsPlaying),
          syncInProgress: Boolean(input.syncInProgress),
          focusTimerActive: Boolean(input.focusTimerActive),
          workoutTimerActive: Boolean(input.workoutTimerActive),
        },
        limitations: [...KNOWN_PLATFORM_LIMITATIONS],
        recentErrors: metrics.recentErrors || [],
        metrics,
        objectives: [
          ...(Array.isArray(input.activeGoals) ? input.activeGoals.slice(0, 3).map(g => ({ kind: 'user_goal', title: sanitizeTelemetryDetail(g, 80) })) : []),
          ...backlog.filter(b => b.status === 'approved').slice(0, 3).map(b => ({ kind: 'approved_upgrade', title: b.title })),
        ],
      },
    };
  }

  function isBenignStandbyCapability(cap) {
    if (!cap) return false;
    if (cap.id === 'microphone' && cap.status === HEALTH_STATES.PERMISSION_REQUIRED && /will ask when calling/i.test(cap.detail || '')) {
      return true;
    }
    if (cap.status !== HEALTH_STATES.NOT_CONFIGURED) return false;
    return (
      cap.id === 'google_tools' ||
      cap.id === 'connectors' ||
      (cap.id === 'live_voice' && /Worker free mode/i.test(cap.detail || ''))
    );
  }

  function summarizeSelfModelForPrompt(model) {
    if (!model || typeof model !== 'object') return '';
    const op = model.operationalState || {};
    const caps = Array.isArray(op.capabilities) ? op.capabilities : [];
    const m = op.metrics || {};
    const issues = caps
      .filter(c => c.status !== HEALTH_STATES.HEALTHY && !isBenignStandbyCapability(c))
      .map(c => `${c.label}:${c.status}`)
      .slice(0, 4);
    const active = Object.entries(op.activeProcesses || {})
      .filter(([, v]) => v === true || (typeof v === 'string' && v !== 'idle'))
      .map(([k, v]) => `${k}=${v}`);
    const errCount = Number(m.apiErrorCount || 0);
    const latest = Array.isArray(op.recentErrors) && op.recentErrors[0]
      ? `(${op.recentErrors[0].errorCode || 'err'}/${op.recentErrors[0].status || 0}@${op.recentErrors[0].route || '?'})`
      : '';
    const extraFlags = [
      errCount ? `err=${errCount}${latest}` : 'err=0',
      m.syncFailures ? `syncFail=${m.syncFailures}` : '',
      m.apiFallbackCount ? `streamFb=${m.apiFallbackCount}` : '',
      m.ttsFallbackCount ? `ttsFb=${m.ttsFallbackCount}` : '',
    ].filter(Boolean).join(',');
    return sanitizeTelemetryDetail(
      `Self-model (monitoring, not consciousness) — FRIDAY(${model.identity?.toneMode || 'balanced'},${model.identity?.activeApiOriginMode || 'same-origin'}) | ` +
      `Non-healthy:[${issues.length ? issues.join(';') : 'none'}] | ` +
      `Metrics:${extraFlags},events=${Number(m.totalEvents || 0)} | ` +
      `Active:${active.length ? active.join(',') : 'idle'}. Optional unconfigured add-ons are normal; never invent telemetry or complain about keys unprompted.`,
      520
    );
  }

  function matchDiagnosticCommand(rawText, history = []) {
    const rawClean = String(rawText || '').trim();
    if (!rawClean) return null;
    const t = rawClean.toLowerCase().replace(/[?!.]+$/g, '').trim();
    const stripped = (t ? t.replace(/^(?:hey\s+)?friday[,:\s]+/i, '') : '').trim();
    const isPunctuationOnly = /^[\s?!.,;]+$/.test(rawClean);

    if (/^(?:run (?:a )?self[- ]?diagnostic|self[- ]?diagnostic|diagnostic check|run diagnostics|diagnose yourself|check your systems|check yourself)$/i.test(stripped)) return 'self_diagnostic';

    const isSelfRepairDirect = /^(?:(?:can you|could you|please\s+)?(?:fix|heal|repair|sort out|auto[- ]?fix|patch)\s+(?:yourself|friday|the app|the planner|her voice|your voice|the voice|voice|audio|things|everything|it|errors?|glitches?|hiccups?)|fix friday|repair friday|heal friday|self[- ]?repair|auto[- ]?fix(?: yourself)?|run self[- ]?repair|run auto[- ]?fix|fix your voice|fix her voice|fix voice timeouts?|reset voice cooldowns?|fix it yourself)(?:\s+(?:idk|now|please|plz|tbh|asap|already|already\s+please))?$/i.test(stripped);
    if (isSelfRepairDirect) return 'self_repair';

    if (!/\b(quiz|exam|assignment|task|event|deadline|goal|workout|habit|journal|essay|python|java|sql|syllabus|timetable|alarm|prayer|my script|my code)\b/i.test(stripped)) {
      if (/\b(?:fix|repair|heal|sort out|patch)\s+(?:yourself|friday|your voice|her voice|voice timeouts?|the voice|audio|the app|errors?|glitches?|hiccups?)\b/i.test(stripped) && stripped.length <= 120) {
        return 'self_repair';
      }
      if (/\b(?:your|her|the)\s+voice\s+(?:keeps?\s+)?(?:timing out|failing|cut(?:ting)? off|stuck|resting|silent)\b/i.test(stripped) && stripped.length <= 120) {
        return 'self_repair';
      }
      if (/^(?:fix|repair|heal)\s+(?:her|you|it)(?:\s+(?:idk|now|please|plz|tbh))?$/i.test(stripped)) {
        return 'self_repair';
      }
    }
    if (/^(?:how are your systems|system status|systems status|which (?:of your )?systems are (?:currently )?unavailable|what(?:'s| is) (?:currently )?(?:unconnected|not connected|disconnected)|health check|status check|are you connected|is the backend working)$/i.test(stripped)) return 'system_status';
    if (/^(?:what needs fixing|identify (?:your )?issues|what(?:'s| is) broken|recent errors|what went wrong|what happened|why did (?:that|you|it) fail|check why (?:it|you) failed|what do (?:you|u) think i need to fix)$/i.test(stripped)) return 'what_needs_fixing';
    if (/^(?:what should we upgrade|what would make you more capable|upgrade suggestions|improvement recommendations)$/i.test(stripped)) return 'what_to_upgrade';
    if (/^(?:review your recent performance|performance review|how have you been performing|how have you been working|check your errors)$/i.test(stripped)) return 'performance_review';
    if (/^(?:what have you learned|show (?:your )?lessons|lessons learned)$/i.test(stripped)) return 'what_learned';
    if (/^(?:identify your limitations|what are your limitations|your limitations)$/i.test(stripped)) return 'limitations';
    if (/^(?:prepare an improvement plan|improvement plan|show (?:your )?backlog)$/i.test(stripped)) return 'improvement_plan';
    if (/^(?:what can you do now that you couldn'?t do before|development history|your upgrade history|changelog)$/i.test(stripped)) return 'development_history';
    if (/^(?:who are you|what is your identity)$/i.test(stripped)) return 'identity';
    if (/^(?:what are you currently working on|active processes)$/i.test(stripped)) return 'active_processes';

    // Natural conversational complaints / requests to diagnose reliability issues
    if (!/\b(quiz|exam|assignment|task|event|deadline|goal|workout|habit|journal|essay|code|python|java|sql|syllabus|timetable|alarm|prayer)\b/i.test(stripped)) {
      if (/\b(?:keep|kept|always|constantly)\s+(?:making errors|having hiccups|glitching|failing|breaking|crashing|stalling|dropping)\b/i.test(stripped)) {
        return 'what_needs_fixing';
      }
      if (/\bwhy\s+(?:do|are)\s+(?:you|u)\s+(?:keep\s+)?(?:making errors|having hiccups|glitching|failing|breaking|broken|unreliable)\b/i.test(stripped)) {
        return 'what_needs_fixing';
      }
      if (/\bwhat\s+(?:do\s+(?:you|u)\s+think\s+)?(?:i|we)\s+need\s+to\s+fix\b/i.test(stripped) && (stripped.length <= 72 || /\b(error|hiccup|glitch|bug|issue|app|friday|system|rely|reliable|broken)\b/i.test(stripped))) {
        return 'what_needs_fixing';
      }
      if (/\b(?:making errors|having hiccups|errors or hiccups|having glitches)\b/i.test(stripped) && stripped.length <= 140) {
        return 'what_needs_fixing';
      }
    }

    // Contextual short follow-ups ("?", "plz do", "so?", "why?", "status?") right after a reliability complaint, error bubble, defeatist lecture, or unexecuted promise
    const isShortFollowUp = isPunctuationOnly || /^(?:plz\s+do|please\s+do|do\s+it|go\s+ahead|yes\s+please|ok(?:ay)?\s+do\s+it|so|well|and|why|status|update|results|check\s+now|anything\s+else|what\s+did\s+you\s+find|did\s+you\s+check)$/i.test(stripped);
    if (isShortFollowUp && Array.isArray(history) && history.length) {
      const recent = history.slice(-6).map(x => String(x?.text || '')).join('\n');
      if (/(?:fix yourself|fix friday|Short answer\? No|root access|admin rights|self-repair|voice fallback|studio voice resting|timing out)/i.test(recent)) {
        return 'self_repair';
      }
      if (/(\[(?:Connection issue|Web search error)|making errors|having hiccups|glitch|what.*need to fix|get this sorted|look into our recent|let me investigate|self-diagnostic|Investigated Issues)/i.test(recent)) {
        return 'what_needs_fixing';
      }
    }
    return null;
  }

  function formatDiagnosticReply(intent, model, investigations = [], backlog = [], lessons = [], recentHistory = []) {
    const op = model?.operationalState || {};
    const caps = Array.isArray(op.capabilities) ? op.capabilities : [];
    const m = op.metrics || computeMetrics([]);
    const openBacklog = (Array.isArray(backlog) ? backlog : []).filter(b => b.status === 'open' || b.status === 'approved');
    const unavailable = caps.filter(c => c.status !== HEALTH_STATES.HEALTHY);
    const recentErrors = Array.isArray(m.recentErrors) ? m.recentErrors : [];
    const historyErrors = (Array.isArray(recentHistory) ? recentHistory : [])
      .filter(h => h && typeof h.text === 'string' && /^\[(?:Connection issue|Web search error)\b/i.test(h.text.trim()))
      .slice(-4)
      .map(h => sanitizeTelemetryDetail(h.text, 140));
    const unprobedCaps = caps.filter(c => c.status === HEALTH_STATES.UNKNOWN);
    const evidenceGaps = [];
    if (m.totalEvents === 0 && !recentErrors.length && !historyErrors.length) {
      evidenceGaps.push('0 telemetry events logged in the current 7-day browser buffer (earlier failures before this update or inside Cloudflare/browser DevTools are not captured locally)');
    }
    if (unprobedCaps.length) {
      evidenceGaps.push(`Unprobed checks: ${unprobedCaps.map(c => c.label).join(', ')}`);
    }
    evidenceGaps.push('Server/Cloudflare Worker console logs and browser DevTools exceptions are outside client JS visibility unless explicitly shared.');

    const statusLine = (c) => `- **${c.label}**: \`${c.status}\` — ${c.detail}`;

    switch (intent) {
      case 'identity':
        return [
          `I'm **${IDENTITY_PROFILE.name}** — ${IDENTITY_PROFILE.role} (persona v${IDENTITY_PROFILE.personaVersion}, tone: \`${model?.identity?.toneMode || 'balanced'}\`, voice: \`${IDENTITY_PROFILE.voiceName}\`).`,
          '',
          `_${IDENTITY_PROFILE.scientificNote}_`,
          '',
          `Boundary: ${IDENTITY_PROFILE.autonomyBoundary}`,
        ].join('\n');

      case 'active_processes': {
        const proc = op.activeProcesses || {};
        const active = Object.entries(proc).filter(([, v]) => v === true || (typeof v === 'string' && v !== 'idle'));
        const objs = op.objectives || [];
        return [
          '**Active operational processes:**',
          active.length ? active.map(([k, v]) => `- ${k}: \`${v}\``).join('\n') : '- No active background call, stream, or timer running right now.',
          '',
          '**Current objectives:**',
          objs.length ? objs.map(o => `- (${o.kind === 'approved_upgrade' ? 'approved upgrade' : 'goal'}) ${o.title}`).join('\n') : '- No active goals or approved upgrades tracked yet.',
        ].join('\n');
      }

      case 'system_status':
      case 'self_diagnostic': {
        const lines = [
          `**Self-Diagnostic Report** _(${new Date(op.evaluatedAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, real local probes only)_`,
          '',
          ...caps.map(statusLine),
          '',
        ];
        if (recentErrors.length) {
          lines.push(`**Recent API Errors (${recentErrors.length} recorded in 7d):**`);
          for (const e of recentErrors.slice(0, 4)) {
            lines.push(`- \`${e.errorCode}\` (HTTP ${e.status || 0}) on \`${e.route}\`${e.reason ? ` — ${e.reason}` : ''}`);
          }
          lines.push('');
        }
        if (investigations.length) {
          lines.push(`Spotted **${investigations.length}** evidence-backed issue(s) (see *"what needs fixing?"* for root-cause breakdown).`);
        } else if (m.totalEvents === 0) {
          lines.push('No threshold breaches observed **because 0 runtime events are logged yet** — probe results above reflect current state only, not past unlogged errors.');
        } else {
          lines.push(`Observed **${m.totalEvents}** local telemetry event(s) with 0 active threshold breaches.`);
        }
        lines.push('', `**Evidence gaps:** ${evidenceGaps.join(' | ')}`, '', `_Note: ${IDENTITY_PROFILE.scientificNote}_`);
        return lines.join('\n');
      }

      case 'what_needs_fixing': {
        const isOptionalUnconfigured = (c) =>
          c.status === HEALTH_STATES.NOT_CONFIGURED &&
          (c.id === 'google_tools' || c.id === 'connectors' || (c.id === 'live_voice' && /Worker free mode/i.test(c.detail || '')));
        const activeIssues = unavailable.filter(c => c.status !== HEALTH_STATES.UNKNOWN && !isOptionalUnconfigured(c));
        const hasProblems = investigations.length > 0 || activeIssues.length > 0 || recentErrors.length > 0 || historyErrors.length > 0 || m.syncFailures > 0 || m.apiFallbackCount > 0;
        const whatHappened = !hasProblems
          ? 'No active failures or degraded runtime checks appeared in this turn’s local probes.'
          : [
              ...(recentErrors.length ? [`Recorded **${m.apiErrorCount}** API error(s) over 7d (latest: \`${recentErrors[0].errorCode}\` HTTP ${recentErrors[0].status || 0} on \`${recentErrors[0].route}\`).`] : []),
              ...(historyErrors.length ? [`Visible error notice(s) in this chat thread: ${historyErrors.join(' ; ')}.`] : []),
              ...(m.apiFallbackCount > 0 ? [`Stream-to-HTTP fallback triggered **${m.apiFallbackCount}** time(s).`] : []),
              ...(m.syncFailures > 0 ? [`Cloud sync failed **${m.syncFailures}** time(s).`] : []),
              ...(activeIssues.length ? [`Non-healthy subsystem check(s): ${activeIssues.map(c => `${c.label} (\`${c.status}\`)`).join(', ')}.`] : []),
            ].join(' ');

        const evidenceLines = [];
        for (const c of activeIssues.slice(0, 5)) evidenceLines.push(`- Check \`${c.label}\` = \`${c.status}\` (${c.detail})`);
        for (const e of recentErrors.slice(0, 4)) evidenceLines.push(`- Telemetry \`api_error\`: \`${e.errorCode}\`, HTTP ${e.status || 0}, route \`${e.route}\`${e.reason ? `, reason \`${e.reason}\`` : ''}`);
        for (const he of historyErrors) evidenceLines.push(`- Chat history error log: \`${he}\``);
        if (m.wsAttempts > 0) evidenceLines.push(`- Live WS fallback rate: ${Math.round((m.wsFallbackRate || 0) * 100)}% (${m.wsFallbacks}/${m.wsAttempts} attempts)`);
        if (m.ttsFallbackCount > 0) evidenceLines.push(`- TTS fallback count: ${m.ttsFallbackCount}`);
        if (!evidenceLines.length) {
          evidenceLines.push(`- Live probes ran at ${new Date(op.evaluatedAt || Date.now()).toISOString().slice(11, 19)} UTC; telemetry buffer currently holds ${m.totalEvents} event(s).`);
        }
        evidenceLines.push(`- Evidence gaps: ${evidenceGaps.join(' | ')}`);

        const causeLines = investigations.length
          ? investigations.slice(0, 4).map(i => `- **${i.title}** _(confidence: ${i.confidence})_: ${i.rootCauseHypothesis}`)
          : !hasProblems
            ? ['- **Insufficient evidence of root cause** _(confidence: low)_: no error codes or degraded checks are present in local telemetry right now. Reproduce the failing action or paste the exact error code / Worker status so I can isolate it.']
            : activeIssues.slice(0, 3).map(c => `- **${c.label}** _(confidence: medium)_: ${c.detail}`);

        const fixLines = investigations.length
          ? investigations.slice(0, 4).map(i => `- **[${i.severity}]** ${i.proportionateFix} _(Verify: ${i.verificationMethod})_`)
          : activeIssues.length
            ? activeIssues.slice(0, 4).map(c => `- Address **${c.label}** (\`${c.status}\`): ${c.detail}`)
            : ['- Trigger the failing flow once so real sanitized error codes/statuses record in local telemetry, or inspect Cloudflare Worker logs if failures occurred upstream before reaching the client.'];

        return [
          '### 1. What happened',
          whatHappened,
          '',
          '### 2. Evidence confirming it',
          ...evidenceLines,
          '',
          '### 3. Likely cause & confidence',
          ...causeLines,
          '',
          '### 4. What needs fixing',
          ...fixLines,
          '',
          '### 5. What FRIDAY can do automatically',
          '- Executed live client & backend `/api/friday/status` probes in this turn, classified health across all 11 subsystems, recorded sanitized error codes/statuses, and logged this diagnostic run locally.',
          '',
          '### 6. What requires human approval',
          '- Editing app source code, updating Cloudflare Worker secrets/deployments (`ALLOWED_ORIGIN`, `GEMINI_API_KEY`), modifying `firestore.rules`, or granting browser microphone permissions.',
          '',
          `_Note: ${IDENTITY_PROFILE.scientificNote}_`,
        ].join('\n');
      }

      case 'what_to_upgrade':
      case 'improvement_plan': {
        const list = openBacklog.length ? openBacklog : investigations;
        if (!list.length) {
          return 'No open evidence-backed upgrade items are queued yet (0 threshold breaches in the current telemetry buffer).';
        }
        return [
          '**Evidence-Backed Improvement Plan** _(all changes require your explicit approval)_',
          '',
          ...list.slice(0, 6).map(item =>
            `- **[${item.severity || item.priority || 'P2'}] ${item.title}** _(${item.status || 'open'}, confidence: ${item.confidence || 'medium'})_\n  - Evidence: ${item.symptom}\n  - Expected outcome: ${item.expectedOutcome}\n  - Verification: ${item.verificationMethod}`
          ),
        ].join('\n');
      }

      case 'performance_review':
        return [
          `**7-Day Observable Performance Summary** _(${m.totalEvents} recorded events)_`,
          `- API errors: **${m.apiErrorCount}**${recentErrors[0] ? ` (latest: \`${recentErrors[0].errorCode}\` HTTP ${recentErrors[0].status || 0} on \`${recentErrors[0].route}\`)` : ''} | Stream→HTTP fallbacks: **${m.apiFallbackCount}**${m.avgLatencyMs ? ` | Avg latency: **${m.avgLatencyMs}ms**` : ''}`,
          `- Live WS attempts: **${m.wsAttempts}**${m.wsFallbackRate !== null ? ` (fallback rate: **${Math.round(m.wsFallbackRate * 100)}%**)` : ''}`,
          `- TTS fallbacks: **${m.ttsFallbackCount}**`,
          `- Cloud sync: **${m.syncAttempts}** run(s), **${m.syncFailures}** failure(s)${m.extrasFallbackHits ? `, extras fallback used **${m.extrasFallbackHits}x**` : ''}`,
          `- Planner proposals: **${m.proposalApproved}** approved, **${m.proposalDismissed}** dismissed, **${m.proposalUndone}** undone${m.proposalAcceptRate !== null ? ` (accept: **${Math.round(m.proposalAcceptRate * 100)}%**)` : ''}`,
          `- Memory conflicts resolved: **${m.memoryConflicts}** | User corrections logged: **${m.correctionCount}**`,
          `- Visibility limits: ${evidenceGaps.join(' | ')}`,
        ].join('\n');

      case 'what_learned': {
        const list = Array.isArray(lessons) ? lessons : [];
        if (!list.length) {
          return 'No explicit interaction lessons recorded yet. When you correct my style or workflow, I store it separately from your personal bio memory.';
        }
        return [
          '**Recorded Interaction Lessons** _(separate from personal bio memory)_',
          ...list.slice(0, 12).map(l => `- [${l.category}] ${l.text}`),
        ].join('\n');
      }

      case 'limitations':
        return [
          '**Known Limitations (verified):**',
          ...KNOWN_PLATFORM_LIMITATIONS.map(l => `- ${l}`),
          '',
          ...(unavailable.length
            ? ['**Currently non-healthy checks:**', ...unavailable.map(statusLine)]
            : ['All currently probed runtime checks report `HEALTHY`.']),
        ].join('\n');

      case 'development_history': {
        const hist = Array.isArray(model?.developmentHistory) ? model.developmentHistory : DEVELOPMENT_HISTORY;
        return [
          '**Persistent Development History (upgrades & resolved issues):**',
          ...hist.slice(0, 10).map(h => `- **${h.title}** _(${h.category}, ${h.status})_ — ${h.outcome || h.summary}`),
        ].join('\n');
      }

      case 'self_repair':
        return formatSelfRepairReply({
          repaired: ['Refreshed subsystem checks and verified local diagnostic readiness.'],
          pendingHuman: activeIssuesOrNotice(unavailable),
        }, model);

      default:
        return formatDiagnosticReply('self_diagnostic', model, investigations, backlog, lessons, recentHistory);
    }
  }

  function activeIssuesOrNotice(unavailable = []) {
    return (Array.isArray(unavailable) ? unavailable : [])
      .filter(c => c && !isBenignStandbyCapability(c) && c.status !== HEALTH_STATES.HEALTHY && c.status !== HEALTH_STATES.UNKNOWN)
      .map(c => `${c.label}: ${c.status} (${c.detail})`);
  }

  function formatSelfRepairReply(repairReport = {}, model = null) {
    const actions = Array.isArray(repairReport.repaired) ? repairReport.repaired : [];
    const verified = Array.isArray(repairReport.verified) ? repairReport.verified : [];
    const pendingHuman = Array.isArray(repairReport.pendingHuman) ? repairReport.pendingHuman : [];
    const caps = Array.isArray(model?.operationalState?.capabilities) ? model.operationalState.capabilities : [];
    const remainingIssues = pendingHuman.length ? pendingHuman : activeIssuesOrNotice(caps);

    const lines = [
      '**Self-Repair Run Completed (verified actions only)**',
      '',
      '### Actions executed & verified',
      ...(actions.length ? actions.map(a => `- ${a}`) : ['- No stalled local or server subsystems needed recovery.']),
      ...(verified.length ? ['', '### Backlog items auto-verified', ...verified.map(v => `- ${v}`)] : []),
      '',
      '### Remaining items requiring your approval or browser access',
      ...(remainingIssues.length
        ? remainingIssues.map(item => `- ${item}`)
        : ['- All active runtime subsystems report healthy. For repo code changes, open **System & Growth -> Upgrades** to **Draft** a patch and stage it on an isolated `friday/repair_*` GitHub branch (main stays locked until you merge).']),
    ];
    return lines.join('\n');
  }

  const api = Object.freeze({
    SELF_MODEL_SCHEMA_VERSION,
    MAX_TELEMETRY_EVENTS,
    MAX_BACKLOG_ITEMS,
    MAX_LESSONS,
    HEALTH_STATES,
    IDENTITY_PROFILE,
    DEVELOPMENT_HISTORY,
    KNOWN_PLATFORM_LIMITATIONS,
    sanitizeTelemetryDetail,
    sanitizeTelemetryEvent,
    appendTelemetryEvent,
    computeMetrics,
    evaluateCapabilities,
    investigateIssues,
    mergeRecommendations,
    setRecommendationStatus,
    verifyImprovement,
    recordHistoryEntry,
    addLesson,
    removeLesson,
    buildSelfModel,
    summarizeSelfModelForPrompt,
    matchDiagnosticCommand,
    formatDiagnosticReply,
    formatSelfRepairReply,
  });

  root.DIARY75FridaySelfModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
