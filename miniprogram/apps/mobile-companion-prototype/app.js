import {
  pixelAccentSVG,
  pixelEchoEmblem,
  pixelPttCapsule,
  pixelDotMotif,
  wechatCapsuleHTML,
  uiIcon,
} from "./pixel-kit.js?v=19";
import {
  DEFAULT_SYSTEM_PROMPT,
  NEW_CHANNEL_TEMPLATES,
  INITIAL_DEVICES,
  BLE_DISCOVERABLE,
  MOCK_WIFI_LIST,
  SPEAKER_PRESETS,
  LLM_MODELS,
  LOG_CHANNEL_TABS,
  INITIAL_LOG_SESSIONS,
} from "./mock-data.js?v=15";

const RADIO_ART_SRC = "./assets/walkie-talkie-pixel.png?v=21";
const MAX_CHANNELS = 3;
const MAX_LOG_RECORDS = 50;

/* ==========================================================================
   Application State (2 Tabs: "devices" & "logs")
   ========================================================================== */

const state = {
  activeTab: "devices", // "devices" | "logs"
  devices: structuredClone(INITIAL_DEVICES),
  activeDeviceId: INITIAL_DEVICES[0].id,
  sessions: structuredClone(INITIAL_LOG_SESSIONS),
  fullBleed: false,

  // Top-left Device Dropdown Menu
  deviceMenuOpen: false,

  // Selected Channel for editing inside 「频道」
  editingChannelId: INITIAL_DEVICES[0].config.channels[0].id,

  // Config sync and device connection
  dirtyCount: 0,
  syncingConfig: false,
  connectingDevice: false,

  // Logs (channel tabs, text-only Q&A, pull-based, latest 50 cap)
  logChannelFilter: "all",
  logQuery: "",
  pullingLogs: false,

  // Modal ("ble" | "log-detail")
  modal: null,
  detailSessionId: null,

  // BLE Provisioning Wizard
  ble: {
    step: 1,
    scanning: false,
    foundCount: 0,
    selectedBleName: null,
    handshakeStage: 0,
    selectedSsid: MOCK_WIFI_LIST[0].ssid,
    customSsid: "",
    wifiPassword: "",
    showPass: false,
    provProgress: 0,
    provDone: false,
  },
};

let bleTimers = [];

function clearBleTimers() {
  bleTimers.forEach((t) => clearTimeout(t));
  bleTimers = [];
}

function activeDevice() {
  return state.devices.find((d) => d.id === state.activeDeviceId) || state.devices[0];
}

let reconnectTimer;
function reconnectSelected() {
  clearTimeout(reconnectTimer);
  const dev = activeDevice();
  state.connectingDevice = !dev.online;
  renderAll();
  if (dev.online) return;
  reconnectTimer = setTimeout(() => {
    dev.online = true;
    state.connectingDevice = false;
    renderAll();
    showToast(`已连接 ${dev.bleName}，数据已读取`);
  }, 1200);
}

function editingChannel(dev = activeDevice()) {
  const list = dev.config.channels;
  return list.find((c) => c.id === state.editingChannelId) || list[0];
}

function isModelConfigured(dev) {
  return Boolean(dev.config.llmModel && dev.config.apiKeyMasked && dev.config.apiKeyMasked.trim().length > 0);
}

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function nowDateTime() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd} ${nowHHMM()}`;
}

function deviceShortCode(dev) {
  const parts = String(dev.bleName || "").split("-");
  return parts[parts.length - 1] || "A4F2";
}

function nowHHMMSS() {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

function showToast(msg) {
  const host = document.getElementById("toast-host");
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `${uiIcon("check", { size: 15, color: "var(--accent)" })}<span>${msg}</span>`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

/* ==========================================================================
   Frameless WeChat Mini-Program Top Bar
   Left: Device Switcher Dropdown | Right: WeChat System Capsule
   (No status bar, no app name shown)
   ========================================================================== */

function renderHeader() {
  const dev = activeDevice();
  const el = document.getElementById("app-header");
  const shortCode = deviceShortCode(dev);

  el.innerHTML = `
    <div class="wx-nav-left">
      <button type="button" class="top-device-trigger ${state.deviceMenuOpen ? "open" : ""}" data-action="toggle-device-menu" aria-expanded="${state.deviceMenuOpen}" title="切换或添加设备">
        ${pixelEchoEmblem("var(--accent)", "var(--ptt)")}
        ${pixelAccentSVG(shortCode, { scale: 2.5, color: "var(--accent)" })}
        <span class="top-device-sep" aria-hidden="true"></span>
        <span class="top-device-name">${dev.bleName}</span>
        <span class="top-device-chevron">
          ${uiIcon(state.deviceMenuOpen ? "chevronUp" : "chevronDown", { size: 13, color: "var(--ink-secondary)" })}
        </span>
      </button>

      ${
        state.deviceMenuOpen
          ? `
        <div class="device-dropdown-menu" role="menu">
          ${state.devices
            .map((d) => {
              const isSel = d.id === dev.id;
              return `
                <button type="button" class="dropdown-item ${isSel ? "selected" : ""}" data-select-device="${d.id}" role="menuitem">
                  <div class="dropdown-item-main">
                    <span class="status-dot ${d.online ? "" : "offline"}"></span>
                    <div>
                      <div class="dropdown-item-title">${d.bleName}</div>
                      <div class="dropdown-item-sub">${d.online ? `电量 ${d.battery}%` : "未连接"}</div>
                    </div>
                  </div>
                  ${isSel ? uiIcon("check", { size: 15, color: "var(--accent)" }) : ""}
                </button>
              `;
            })
            .join("")}
          <div class="dropdown-divider"></div>
          <button type="button" class="dropdown-add-btn" data-action="open-ble">
            ${uiIcon("plus", { size: 14, color: "var(--accent)" })}
            <span>添加新手台 (BLE 配网)</span>
          </button>
        </div>
      `
          : ""
      }
    </div>

    ${wechatCapsuleHTML()}
  `;
}

function renderDock() {
  const el = document.getElementById("app-dock");
  const tabs = [
    { id: "devices", label: "我的设备", icon: "radio", badge: false },
    { id: "logs", label: "对讲记录", icon: "logs", badge: false },
  ];

  el.innerHTML = tabs
    .map(
      (t) => `
      <button type="button" class="dock-tab ${state.activeTab === t.id ? "active" : ""}" data-tab="${t.id}">
        ${t.badge ? `<span class="dock-dot"></span>` : ""}
        ${uiIcon(t.icon, {
          size: 20,
          color: state.activeTab === t.id ? "var(--accent)" : "var(--ink-secondary)",
        })}
        <span class="dock-label">${t.label}</span>
      </button>
    `
    )
    .join("");
}

/* ==========================================================================
   Tab 1: Hero Device Card + 语音配置 + 频道 (1..3)
   ========================================================================== */

function renderDevicesTab() {
  const dev = activeDevice();
  const online = dev.online;
  const cfg = dev.config;
  const channels = cfg.channels;
  const curCh = editingChannel(dev);
  const battBars = online ? Math.max(1, Math.min(5, Math.round(dev.battery / 20))) : 0;

  return `
    <!-- Hero Device Card -->
    <div class="card hero-card ${online ? "" : "is-offline"}">
      <div class="hero-top">
        <span class="hero-device-id">
          ${pixelPttCapsule(online ? "var(--ptt)" : "var(--ink-muted)")}
          <span>${dev.bleName}</span>
        </span>
        <span class="pill-badge ${online ? "" : state.connectingDevice ? "accent" : "offline"}">
          <span class="status-dot ${online ? "" : state.connectingDevice ? "accent" : "offline"}" style="width:6px;height:6px;"></span>
          <span>${online ? "已连接" : state.connectingDevice ? "连接中…" : "未连接"}</span>
        </span>
      </div>

      <div class="hero-body">
        <div class="radio-art-stage">
          <img class="radio-art-img ${online ? "" : "offline"}" src="${RADIO_ART_SRC}" alt="手绘像素风对讲机样式图" />
        </div>

        <div class="hero-metrics">
          <div class="metric-box">
            <div class="metric-top-row">
              <span class="metric-label">剩余电量</span>
            </div>
            <div class="metric-value">
              ${
                online
                  ? pixelAccentSVG(`${dev.battery}%`, { scale: 3, color: "var(--accent)" })
                  : pixelAccentSVG("--", { scale: 3, color: "var(--ink-muted)" })
              }
            </div>
            <div class="batt-blocks" aria-hidden="true">
              ${[1, 2, 3, 4, 5]
                .map((n) => `<span class="batt-seg ${n <= battBars ? "on" : ""}"></span>`)
                .join("")}
            </div>
          </div>

          <div class="metric-box">
            <div class="metric-top-row">
              <span class="metric-label">配置文件</span>
            </div>
            <div class="metric-value">
              ${
                online
                  ? pixelAccentSVG(`v${dev.configVersion}`, { scale: 3, color: "var(--ptt-ink)" })
                  : pixelAccentSVG("--", { scale: 3, color: "var(--ink-muted)" })
              }
            </div>
            <div class="metric-updated">${online ? dev.configUpdatedAt : "--"}</div>
          </div>
        </div>
      </div>

      ${
        online
          ? `<!-- Compact System Info Strip: Firmware + Serial Number (+ quiet Re-provision link when connected) -->
      <div class="sys-info-strip">
        <div class="sys-info-meta">
          <div class="sys-info-item">
            <span class="sys-info-k">固件</span>
            <span class="sys-info-v">${dev.firmware}</span>
          </div>
          <span class="sys-info-sep" aria-hidden="true"></span>
          <div class="sys-info-item">
            <span class="sys-info-k">序列号</span>
            <span class="sys-info-v">${dev.serialNumber}</span>
          </div>
        </div>
        <button type="button" class="reprovision-link" data-action="open-ble">
          <span>重新配网</span>
          ${uiIcon("chevronRight", { size: 12 })}
        </button>
      </div>`
          : `
      <div class="connect-panel">
        <div class="connect-status ${state.connectingDevice ? "is-busy" : ""}">
          <span class="connect-dot ${state.connectingDevice ? "is-busy" : ""}"></span>
          <span class="connect-status-text">${state.connectingDevice ? "正在查找 " + dev.bleName + "，请点亮手台。" : "请点亮手台，并确认手机与手台在同一 Wi-Fi"}</span>
        </div>
        <button type="button" class="btn ${state.connectingDevice ? "secondary" : "primary"} full" data-action="connect-device" ${state.connectingDevice ? "disabled" : ""}>
          <span>${state.connectingDevice ? "正在查找并连接…" : "重新连接"}</span>
        </button>
        <div class="connect-alt-row">
          <button type="button" class="btn secondary sm" data-action="connect-device">手动输入 IP</button>
          <button type="button" class="btn secondary sm" data-action="open-ble">蓝牙配网</button>
        </div>
      </div>`
      }
    </div>

    <!-- Section 1: 语音配置 (Always visible; empty & disabled when offline) -->
    <div class="section-header ${online ? "" : "is-disabled"}" id="app-config-section">
      <div class="section-title">
        ${pixelDotMotif(online ? "var(--accent)" : "var(--ink-muted)")}
        <span>语音配置</span>
      </div>
    </div>

    <div class="card ${online ? "" : "is-disabled"}" id="model-config-card">
      <div class="field">
        <div class="field-head">
          <span>语言模型</span>
        </div>
        <select class="select" id="cfg-model-select" ${online ? "" : "disabled"}>
          ${
            online
              ? LLM_MODELS.map(
                  (m) => `<option value="${m.id}" ${cfg.llmModel === m.id ? "selected" : ""}>${m.label}</option>`
                ).join("")
              : `<option value="">--</option>`
          }
        </select>
      </div>

      <div class="field">
        <div class="field-head">
          <span>火山引擎模型密钥</span>
        </div>
        <input type="text" class="input" id="cfg-apikey-input" placeholder="${online ? "输入 API Key" : "--"}" value="${online ? cfg.apiKeyMasked : ""}" ${online ? "" : "disabled"} />
      </div>
    </div>

    <!-- Section 2: 频道 (Always visible; empty & disabled when offline) -->
    <div class="section-header ${online ? "" : "is-disabled"}" id="channel-section">
      <div class="section-title">
        ${pixelDotMotif(online ? "var(--ptt)" : "var(--ink-muted)")}
        <span>频道</span>
        ${
          online
            ? pixelAccentSVG(`${channels.length}/${MAX_CHANNELS}`, { scale: 2, color: "var(--ptt)" })
            : pixelAccentSVG(`-/${MAX_CHANNELS}`, { scale: 2, color: "var(--ink-muted)" })
        }
      </div>
    </div>

    <div class="card ${online ? "" : "is-disabled"}">
      <div class="channel-tabs">
        ${
          online
            ? `
          ${channels
            .map((ch, idx) => {
              const isEd = ch.id === curCh.id;
              return `
                <button type="button" class="channel-tab ${isEd ? "editing" : ""}" data-edit-channel="${ch.id}">
                  <span class="ch-code">CH0${idx + 1}</span>
                  <span>${ch.name || `频道 ${idx + 1}`}</span>
                </button>
              `;
            })
            .join("")}
          ${
            channels.length < MAX_CHANNELS
              ? `<button type="button" class="channel-tab-add" data-action="add-channel">
                  ${uiIcon("plus", { size: 13, color: "var(--accent)" })}
                  <span>新增</span>
                </button>`
              : ""
          }
        `
            : `
          <button type="button" class="channel-tab" disabled>
            <span class="ch-code">CH01</span>
            <span>--</span>
          </button>
          <button type="button" class="channel-tab-add" disabled>
            ${uiIcon("plus", { size: 13, color: "var(--ink-muted)" })}
            <span>新增</span>
          </button>
        `
        }
      </div>

      <div class="field">
        <div class="field-head">
          <span>频道名称</span>
          ${
            online && channels.length > 1
              ? `<button type="button" class="channel-delete-btn" data-action="delete-channel">删除</button>`
              : ""
          }
        </div>
        <input type="text" class="input" id="ch-name-input" placeholder="--" value="${online ? curCh.name : ""}" ${online ? "" : "disabled"} />
      </div>

      <div class="field">
        <div class="field-head">
          <span>播报音色 · 豆包 3.0</span>
        </div>
        <div class="speaker-grid">
          ${SPEAKER_PRESETS.slice(0, 5).map((sp) => {
            const isSel = online && curCh.speakerId === sp.id;
            return `
              <button type="button" class="speaker-tile ${isSel ? "selected" : ""}" data-select-speaker="${sp.id}" ${online ? "" : "disabled"}>
                <div class="speaker-tile-top">
                  <span class="speaker-name">${sp.name}</span>
                </div>
                <span class="speaker-desc">${sp.tag}</span>
              </button>
            `;
          }).join("")}
          <button type="button" class="speaker-tile" data-action="more-voices" ${online ? "" : "disabled"}>
            <span class="speaker-name">更多 ›</span>
            <span class="speaker-desc">${SPEAKER_PRESETS.slice(5).find(sp => sp.id === curCh.speakerId)?.name || "全部 67 种音色"}</span>
          </button>
        </div>
      </div>

      <div class="field">
        <div class="field-head">
          <span>System Prompt</span>
        </div>
        <textarea class="textarea" id="ch-prompt-input" placeholder="--" ${online ? "" : "disabled"}>${online ? curCh.systemPrompt : ""}</textarea>
      </div>

      <div class="list-row" style="padding:12px 0;border-top:1px solid var(--line);">
        <div class="list-title">回答限时</div>
        <div class="segmented">
          ${[30, 60, 120]
            .map(
              (m) =>
                `<button type="button" class="seg-btn ${online && (curCh.replySeconds ?? 30) === m ? "active" : ""}" data-ch-seconds="${m}" ${online ? "" : "disabled"}>${m + "秒"}</button>`
            )
            .join("")}
        </div>
      </div>

      <div class="list-row" style="padding:12px 0;margin-bottom:12px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);">
        <div class="list-title">会话保留</div>
        <div class="segmented">
          ${[[0,"不保留"],[3,"3 分钟"],[5,"5 分钟"]].map(([m,label]) =>
            `<button class="seg-btn ${online && curCh.contextMin === m ? "active" : ""}" data-ch-context="${m}" ${online ? "" : "disabled"}>${label}</button>`).join("")}
        </div>
      </div>


    </div>

    <!-- Bottom Save & Sync Button -->
    <div class="save-footer">
      <button type="button" class="btn primary full" data-action="sync-config" ${!online || state.syncingConfig ? "disabled" : ""}>
        ${state.syncingConfig ? "同步中…" : "保存并同步"}
      </button>
    </div>
  `;
}

/* ==========================================================================
   Tab 2: Talk Logs
   - Top KPI bar (unchanged)
   - Search + Channel Tabs (all / CH01 / CH02 / CH03)
   - Text-only multi-turn Q&A cards (no audio, no star/favorites)
   - Clicking 「耗时明细」 opens full-screen detail view (latency + tokens)
   - Capped to latest 50 records
   ========================================================================== */

function turnTotalMs(t) {
  return (t.latency.asr || 0) + (t.latency.search || 0) + (t.latency.llm || 0) + (t.latency.tts || 0);
}

function getChannelFilterTabs() {
  const dev = activeDevice();
  const seen = new Map();
  // Seed from configured device channels first
  dev.config.channels.forEach((ch, idx) => {
    seen.set(ch.id, { id: ch.id, label: `CH0${idx + 1} ${ch.name || "频道"}` });
  });
  // Include channels present in logs / default catalog
  LOG_CHANNEL_TABS.forEach((tab) => {
    if (tab.id === "all") return;
    if (!seen.has(tab.id)) {
      seen.set(tab.id, { id: tab.id, label: `${tab.code} ${tab.label}` });
    }
  });
  return [{ id: "all", label: "全部" }, ...seen.values()];
}

function renderLogsTab() {
  const q = state.logQuery.trim().toLowerCase();
  const recentSessions = state.sessions.slice(0, MAX_LOG_RECORDS);
  const allTurns = recentSessions.flatMap((s) => s.turns);
  const okTurns = allTurns.filter((t) => t.status === "ok");
  const avgSec = okTurns.length
    ? (okTurns.reduce((acc, t) => acc + turnTotalMs(t), 0) / okTurns.length / 1000).toFixed(1)
    : "0.0";
  const webCount = allTurns.filter((t) => t.webSearch).length;

  const channelTabs = getChannelFilterTabs();

  const filteredSessions = recentSessions
    .filter((sess) => {
      if (state.logChannelFilter !== "all" && sess.channelId !== state.logChannelFilter) {
        return false;
      }
      if (!q) return true;
      return sess.turns.some(
        (t) => (t.topic || "").includes(q) || t.txText.toLowerCase().includes(q) || t.rxText.toLowerCase().includes(q)
      );
    })
    .slice(0, MAX_LOG_RECORDS);

  return `
    <!-- Top KPI Bar -->
    <div class="kpi-row">
      <div class="kpi-card">
        <div class="kpi-label">对话轮次</div>
        <div class="kpi-val">
          ${pixelAccentSVG(`${allTurns.length}`, { scale: 3, color: "var(--accent)" })}
          <span class="metric-unit">轮</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">平均响应</div>
        <div class="kpi-val">
          ${pixelAccentSVG(`${avgSec}`, { scale: 3, color: "var(--title)" })}
          <span class="metric-unit">秒</span>
        </div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">联网查询</div>
        <div class="kpi-val">
          ${pixelAccentSVG(`${webCount}`, { scale: 3, color: "var(--info)" })}
          <span class="metric-unit">次</span>
        </div>
      </div>
    </div>

    <!-- Search + Pull Records -->
    <div class="search-row">
      <div class="search-input-wrap">
        ${uiIcon("search", { size: 16, color: "var(--ink-muted)" })}
        <input type="text" id="log-search-input" placeholder="搜索对讲内容…" value="${state.logQuery}" />
      </div>
      <button type="button" class="pull-btn" data-action="pull-logs" ${state.pullingLogs ? "disabled" : ""}>
        ${uiIcon("refresh", { size: 14, color: "var(--ptt-ink)" })}
        <span>${state.pullingLogs ? "拉取中…" : "拉取"}</span>
      </button>
    </div>

    <!-- Channel Switch Tabs -->
    <div class="chip-scroll">
      ${channelTabs
        .map(
          (f) =>
            `<button type="button" class="filter-pill ${state.logChannelFilter === f.id ? "active" : ""}" data-log-channel="${f.id}">${f.label}</button>`
        )
        .join("")}
    </div>

    <!-- Text-only Multi-turn Q&A Session Cards -->
    ${
      filteredSessions.length === 0
        ? `<div class="empty-state">暂无对讲记录</div>`
        : filteredSessions.map((sess) => renderSessionCard(sess)).join("")
    }

    <div class="limit-footer">最近 ${MAX_LOG_RECORDS} 条</div>
  `;
}

function renderSessionCard(sess) {
  const totalSessionMs = sess.turns.reduce((acc, t) => acc + turnTotalMs(t), 0);
  const totalSessionTokens = sess.turns.reduce((acc, t) => acc + (t.tokens?.total || 0), 0);

  return `
    <article class="session-card">
      <div class="session-card-head">
        <div class="session-card-meta">
          ${pixelAccentSVG(sess.code, { scale: 2, color: "var(--accent)" })}
          <span class="ch-mini-pill">${sess.channelCode} ${sess.channelName}</span>
        </div>
        <span class="session-time">${sess.dateGroup} ${sess.timeRange}</span>
      </div>

      <div class="qa-rounds">
        ${sess.turns
          .map((turn, idx) => {
            const isFollowup = idx > 0;
            return `
              <div class="qa-round">
                ${turn.topic ? `<div class="list-title">${turn.topic}</div>` : ""}
                <div class="qa-inline-meta">
                  <span class="qa-round-label">${isFollowup ? `追加 ${idx}` : "第 1 轮"} · ${turn.time}</span>
                </div>

                <div class="qa-line">
                  <span class="qa-tag q">问</span>
                  <div class="qa-content">
                    <p class="turn-body">${turn.txText}</p>
                  </div>
                </div>

                <div class="qa-line">
                  <span class="qa-tag ${turn.status === "warn" ? "warn" : "a"}">答</span>
                  <div class="qa-content">
                    <p class="turn-body ${turn.status === "warn" ? "muted" : ""}">${turn.rxText}</p>
                  </div>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>

      <div class="session-card-foot">
        <div class="foot-stats">
          <span>${sess.turns.length} 轮</span>
          <span>${(totalSessionMs / 1000).toFixed(2)}s</span>
          ${totalSessionTokens > 0 ? `<span>${totalSessionTokens} tok</span>` : ""}
        </div>
        <button type="button" class="detail-link-btn" data-open-detail="${sess.id}">
          <span>耗时明细</span>
          ${uiIcon("chevronRight", { size: 13 })}
        </button>
      </div>
    </article>
  `;
}

/* ==========================================================================
   Full-Screen Modal: 耗时明细 & Token Usage Detail Page
   ========================================================================== */

function renderLogDetailPage() {
  const sess = state.sessions.find((s) => s.id === state.detailSessionId);
  if (!sess) return "";

  const totalMs = sess.turns.reduce((acc, t) => acc + turnTotalMs(t), 0);
  const totalPrompt = sess.turns.reduce((acc, t) => acc + (t.tokens?.prompt || 0), 0);
  const totalComp = sess.turns.reduce((acc, t) => acc + (t.tokens?.completion || 0), 0);
  const totalCached = sess.turns.reduce((acc, t) => acc + (t.tokens?.cached || 0), 0);
  const totalTokens = sess.turns.reduce((acc, t) => acc + (t.tokens?.total || 0), 0);

  return `
    <div class="sheet">
      <div class="sheet-head">
        <div class="wx-sub-left">
          <button type="button" class="wx-sys-back" data-action="close-modal" aria-label="返回">
            ${uiIcon("chevronLeft", { size: 22, strokeWidth: 2.1 })}
          </button>
          <div class="wx-sub-title">
            <span>耗时明细</span>
            ${pixelAccentSVG(sess.code, { scale: 2.2, color: "var(--accent)" })}
          </div>
        </div>
        ${wechatCapsuleHTML()}
      </div>

      <div class="sheet-body">
        <!-- Session Overview KPIs -->
        <div class="detail-kpi-grid">
          <div class="detail-kpi">
            <div class="detail-kpi-label">累计耗时</div>
            <div class="detail-kpi-val">
              ${pixelAccentSVG(`${(totalMs / 1000).toFixed(2)}`, { scale: 3, color: "var(--accent)" })}
              <span class="metric-unit">s</span>
            </div>
          </div>
          <div class="detail-kpi">
            <div class="detail-kpi-label">Total Tokens</div>
            <div class="detail-kpi-val">
              ${pixelAccentSVG(`${totalTokens}`, { scale: 3, color: "var(--title)" })}
            </div>
          </div>
        </div>

        <!-- Session Metadata + Aggregate Token Summary -->
        <div class="card">
          <div class="session-card-meta" style="margin-bottom:4px;">
            <span class="ch-mini-pill">${sess.channelCode} ${sess.channelName}</span>
            <span class="session-time">${sess.dateGroup} ${sess.timeRange}</span>
          </div>
          <div class="detail-meta-grid">
            <div>
              <div class="detail-kv-k">语言模型</div>
              <div class="detail-kv-v">${sess.model || "doubao-pro-32k"}</div>
            </div>
            <div>
              <div class="detail-kv-k">播报音色</div>
              <div class="detail-kv-v">${sess.speaker || "小禾"}</div>
            </div>
            <div>
              <div class="detail-kv-k">对话轮次</div>
              <div class="detail-kv-v">${sess.turns.length} 轮</div>
            </div>
            <div>
              <div class="detail-kv-k">Prompt / Completion</div>
              <div class="detail-kv-v">${totalPrompt} / ${totalComp} (Cache ${totalCached})</div>
            </div>
          </div>
        </div>

        <!-- Per-Round Breakdown -->
        <div class="section-header">
          <div class="section-title">
            ${pixelDotMotif("var(--accent)")}
            <span>逐轮明细</span>
          </div>
        </div>

        ${sess.turns
          .map((turn, idx) => {
            const ms = turnTotalMs(turn);
            const tok = turn.tokens || { prompt: 0, completion: 0, cached: 0, total: 0 };
            return `
              <div class="detail-round-card">
                <div class="detail-round-head">
                  <div class="detail-round-title">
                    <span class="qa-tag q">${idx === 0 ? "Q1" : `Q${idx + 1}`}</span>
                    <span>${turn.topic || (idx === 0 ? "第 1 轮" : `追加第 ${idx} 轮`)}</span>
                    <span class="session-time">${turn.time}</span>
                  </div>
                  <span style="font-family:var(--font-mono);font-size:12px;font-weight:700;color:var(--accent);">${ms} ms</span>
                </div>

                <div class="detail-snippet">
                  <div><strong>问：</strong>${turn.txText}</div>
                  <div style="margin-top:4px;"><strong>答：</strong>${turn.rxText}</div>
                </div>

                ${
                  ms > 0
                    ? `
                  <div class="detail-bar-row">
                    ${turn.latency.asr > 0 ? `<div style="flex:${turn.latency.asr};background:var(--ok);"></div>` : ""}
                    ${turn.latency.search > 0 ? `<div style="flex:${turn.latency.search};background:var(--info);"></div>` : ""}
                    ${turn.latency.llm > 0 ? `<div style="flex:${turn.latency.llm};background:var(--accent);"></div>` : ""}
                    ${turn.latency.tts > 0 ? `<div style="flex:${turn.latency.tts};background:#18191c;"></div>` : ""}
                  </div>
                `
                    : ""
                }

                <div class="detail-metrics-table">
                  <div class="detail-metric-pill">
                    <span class="k"><span class="swatch-dot" style="background:var(--ok);"></span>语音识别 ASR</span>
                    <span class="v">${turn.latency.asr} ms</span>
                  </div>
                  <div class="detail-metric-pill">
                    <span class="k"><span class="swatch-dot" style="background:var(--info);"></span>联网检索</span>
                    <span class="v">${turn.latency.search > 0 ? `${turn.latency.search} ms` : "-"}</span>
                  </div>
                  <div class="detail-metric-pill">
                    <span class="k"><span class="swatch-dot" style="background:var(--accent);"></span>模型推理 LLM</span>
                    <span class="v">${turn.latency.llm} ms</span>
                  </div>
                  <div class="detail-metric-pill">
                    <span class="k"><span class="swatch-dot" style="background:#18191c;"></span>语音合成 TTS</span>
                    <span class="v">${turn.latency.tts} ms</span>
                  </div>
                  <div class="detail-metric-pill">
                    <span class="k">首字延迟 TTFT</span>
                    <span class="v">${turn.latency.ttft ? `${turn.latency.ttft} ms` : "-"}</span>
                  </div>
                  <div class="detail-metric-pill">
                    <span class="k">状态</span>
                    <span class="v" style="color:${turn.status === "ok" ? "var(--ptt-ink)" : "var(--warn)"};">
                      ${turn.status === "ok" ? "200 OK" : "未触发"}
                    </span>
                  </div>
                </div>

                <div class="token-strip">
                  <div class="token-cell">
                    <div class="tk">Prompt</div>
                    <div class="tv">${tok.prompt}</div>
                  </div>
                  <div class="token-cell">
                    <div class="tk">Output</div>
                    <div class="tv">${tok.completion}</div>
                  </div>
                  <div class="token-cell">
                    <div class="tk">Cached</div>
                    <div class="tv">${tok.cached}</div>
                  </div>
                  <div class="token-cell">
                    <div class="tk">Total</div>
                    <div class="tv" style="color:var(--accent);">${tok.total}</div>
                  </div>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

/* ==========================================================================
   Modal: BLE Provisioning Wizard (WeChat Capsule Aligned)
   ========================================================================== */

function renderModal() {
  const layer = document.getElementById("modal-layer");
  if (!state.modal) {
    layer.hidden = true;
    layer.className = "modal-layer";
    layer.innerHTML = "";
    return;
  }

  layer.hidden = false;
  layer.className = "modal-layer";
  if (state.modal === "ble") {
    layer.innerHTML = renderBleWizard();
  } else if (state.modal === "voices") {
    layer.innerHTML = `<div class="sheet">
      <div class="sheet-head"><div class="wx-sub-left">
        <button class="wx-sys-back" data-action="close-modal">${uiIcon("chevronLeft", {size:22})}</button>
        <div class="wx-sub-title">选择音色</div></div>${wechatCapsuleHTML()}</div>
      <div class="sheet-body"><div class="speaker-grid">${SPEAKER_PRESETS.map(sp =>
        `<button class="speaker-tile ${state.pendingVoice === sp.id ? 'selected' : ''}" data-pending-voice="${sp.id}">
           <span class="speaker-name">${sp.name}</span><span class="speaker-desc">${sp.tag}</span></button>`).join("")}
      </div></div><div class="sheet-foot"><button class="btn primary full" data-action="confirm-voice" ${state.pendingVoice ? "" : "disabled"}>确定选择</button></div></div>`;
  } else if (state.modal === "log-detail") {
    layer.innerHTML = renderLogDetailPage();
  }
}

function renderBleWizard() {
  const b = state.ble;
  const foundDevices = BLE_DISCOVERABLE.slice(0, b.foundCount);
  const target = BLE_DISCOVERABLE.find((d) => d.bleName === b.selectedBleName) || BLE_DISCOVERABLE[0];

  let bodyHtml = "";
  let footHtml = "";

  if (b.step === 1) {
    bodyHtml = `
      <div class="radar-hero">
        <div class="radar-circle ${b.scanning ? "pulse" : ""}"></div>
        <div class="radar-circle delay ${b.scanning ? "pulse" : ""}"></div>
        <div class="radar-icon-badge">
          ${uiIcon("bluetooth", { size: 22, color: "var(--accent)" })}
        </div>
        <div class="radar-text">
          ${b.scanning ? "正在搜索附近的手台…" : `已发现 ${foundDevices.length} 台附近设备`}
        </div>
      </div>

      <div class="card" style="display:flex;gap:12px;align-items:center;">
        <div class="radio-art-mini">
          <img src="${RADIO_ART_SRC}" alt="手台配网示意" />
        </div>
        <div>
          <div class="list-title" style="margin-bottom:4px;">在手台进入「手机配网」</div>
          <div class="list-sub" style="line-height:1.55;">
            手台会开启蓝牙配网广播，选择与手台编号相同的设备即可开始配对。
          </div>
        </div>
      </div>

      <div class="section-header">
        <div class="section-title"><span>附近设备</span></div>
        <button type="button" class="section-action" data-action="ble-rescan">重新扫描</button>
      </div>

      ${
        foundDevices.length === 0
          ? `<div class="empty-state">正在监听蓝牙广播…</div>`
          : foundDevices
              .map((d) => {
                const isSel = b.selectedBleName === d.bleName;
                return `
                  <button type="button" class="pick-row ${isSel ? "selected" : ""}" data-ble-pick="${d.bleName}">
                    <div class="list-left">
                      <div class="list-icon-box ${isSel ? "active" : ""}">
                        ${uiIcon("radio", { size: 17 })}
                      </div>
                      <div>
                        <div class="list-title">
                          ${d.bleName}
                          ${d.recommended ? `<span class="pill-badge accent" style="margin-left:6px;padding:1px 7px;">附近</span>` : ""}
                        </div>
                        <div class="list-sub">${d.status}</div>
                      </div>
                    </div>
                    ${isSel ? uiIcon("check", { size: 17, color: "var(--accent)" }) : uiIcon("chevronRight", { size: 16, color: "var(--ink-muted)" })}
                  </button>
                `;
              })
              .join("")
      }
    `;
    footHtml = `
      <button type="button" class="btn secondary" data-action="close-modal">取消</button>
      <button type="button" class="btn primary" style="flex:1;" data-action="ble-next-handshake" ${
        b.selectedBleName ? "" : "disabled"
      }>
        连接 ${b.selectedBleName || "手台"}
      </button>
    `;
  } else if (b.step === 2) {
    bodyHtml = `
      <div class="card" style="display:flex;gap:12px;align-items:center;">
        <div class="radio-art-mini">
          <img src="${RADIO_ART_SRC}" alt="手台配对示意" />
        </div>
        <div>
          <div class="list-title" style="font-size:16px;margin-bottom:4px;">${target.bleName}</div>
          <div class="list-sub">正在建立本地蓝牙安全通道，请核对确认码</div>
        </div>
      </div>

      ${
        b.handshakeStage >= 3
          ? `
        <div class="pair-code-card">
          <div class="pair-code-label">请核对手台屏幕显示的 6 位确认码</div>
          ${pixelAccentSVG(target.pairCode, { scale: 5, color: "var(--accent)" })}
          <div class="list-sub">确认一致后，下一步为手台配置 Wi-Fi</div>
        </div>
      `
          : ""
      }

      <div class="card">
        <div class="check-list">
          <div class="check-item done">
            <span class="check-bullet">${uiIcon("check", { size: 12 })}</span>
            <span>已连接蓝牙设备 ${target.bleName}</span>
          </div>
          <div class="check-item ${b.handshakeStage >= 1 ? "done" : "active"}">
            <span class="check-bullet">${uiIcon(b.handshakeStage >= 1 ? "check" : "activity", { size: 12 })}</span>
            <span>发现配网服务特征值</span>
          </div>
          <div class="check-item ${b.handshakeStage >= 3 ? "done" : b.handshakeStage >= 2 ? "active" : ""}">
            <span class="check-bullet">${uiIcon(b.handshakeStage >= 3 ? "check" : "lock", { size: 12 })}</span>
            <span>双向收发校验通过，安全通道就绪</span>
          </div>
        </div>
      </div>
    `;
    footHtml = `
      <button type="button" class="btn secondary" data-action="ble-back-scan">上一步</button>
      <button type="button" class="btn primary" style="flex:1;" data-action="ble-confirm-pair" ${
        b.handshakeStage >= 3 ? "" : "disabled"
      }>
        ${b.handshakeStage >= 3 ? "确认码一致 · 下一步" : "正在连接…"}
      </button>
    `;
  } else if (b.step === 3) {
    bodyHtml = `
      <div class="section-header" style="margin-top:0;">
        <div class="section-title">
          ${pixelDotMotif("var(--accent)")}
          <span>选择 2.4GHz Wi-Fi 网络</span>
        </div>
      </div>

      <div style="margin-bottom:14px;">
        ${MOCK_WIFI_LIST.map((w) => {
          const isSel = b.selectedSsid === w.ssid;
          return `
            <button type="button" class="pick-row ${isSel ? "selected" : ""}" data-wifi-pick="${w.ssid}">
              <div class="list-left">
                <div class="list-icon-box ${isSel ? "active" : ""}">
                  ${uiIcon("wifi", { size: 16 })}
                </div>
                <div>
                  <div class="list-title">${w.ssid}</div>
                  <div class="list-sub">${w.band} Wi-Fi</div>
                </div>
              </div>
              <div class="list-right">
                ${w.secured ? uiIcon("lock", { size: 14, color: "var(--ink-secondary)" }) : ""}
                ${isSel ? uiIcon("check", { size: 16, color: "var(--accent)" }) : ""}
              </div>
            </button>
          `;
        }).join("")}
        <button type="button" class="pick-row ${b.selectedSsid === "__custom__" ? "selected" : ""}" data-wifi-pick="__custom__">
          <div class="list-title">手动输入其他网络…</div>
        </button>
      </div>

      <div class="card">
        ${
          b.selectedSsid === "__custom__"
            ? `
          <div class="field">
            <div class="field-head"><span>网络名称 (SSID)</span></div>
            <input type="text" class="input" id="ble-custom-ssid" placeholder="输入 2.4GHz Wi-Fi 名称" value="${b.customSsid}" />
          </div>
        `
            : ""
        }
        <div class="field">
          <div class="field-head">
            <span>Wi-Fi 密码</span>
            <button type="button" style="color:var(--accent);font-size:12px;font-weight:600;" data-action="ble-toggle-pass">${b.showPass ? "隐藏" : "显示"}</button>
          </div>
          <input type="${b.showPass ? "text" : "password"}" class="input" id="ble-wifi-pass" placeholder="仅通过蓝牙直连写入手台" value="${b.wifiPassword}" />
        </div>

      </div>
    `;
    footHtml = `
      <button type="button" class="btn secondary" data-action="ble-back-handshake">上一步</button>
      <button type="button" class="btn primary" style="flex:1;" data-action="ble-start-provision">
        写入 Wi-Fi 并连接
      </button>
    `;
  } else {
    const ssidName = b.selectedSsid === "__custom__" ? b.customSsid || "Custom-2.4G" : b.selectedSsid;
    bodyHtml = `
      <div class="card hero-card">
        <div style="display:flex;gap:12px;align-items:center;">
          <div class="radio-art-mini">
            <img src="${RADIO_ART_SRC}" alt="配网完成示意" />
          </div>
          <div>
            <div class="list-title" style="font-size:17px;color:${b.provDone ? "var(--ok)" : "var(--title)"};margin-bottom:4px;">
              ${b.provDone ? "配网成功" : "正在配网…"}
            </div>
            <div class="list-sub">${target.bleName} → ${ssidName}</div>
          </div>
        </div>

        <div class="progress-track">
          <div class="progress-fill" style="width:${b.provProgress * 10}%;"></div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="list-sub">${b.provDone ? "手台已连网并就绪" : "请保持手机靠近手台"}</span>
          ${pixelAccentSVG(`${b.provProgress * 10}%`, { scale: 2, color: "var(--accent)" })}
        </div>
      </div>

      <div class="card">
        <div class="check-list">
          <div class="check-item done">
            <span class="check-bullet">${uiIcon("check", { size: 12 })}</span>
            <span>加密写入 Wi-Fi 凭据 (${ssidName})</span>
          </div>
          <div class="check-item ${b.provProgress >= 7 ? "done" : "active"}">
            <span class="check-bullet">${uiIcon(b.provProgress >= 7 ? "check" : "wifi", { size: 12 })}</span>
            <span>手台接入无线网络</span>
          </div>
          <div class="check-item ${b.provDone ? "done" : b.provProgress >= 7 ? "active" : ""}">
            <span class="check-bullet">${uiIcon(b.provDone ? "check" : "spark", { size: 12 })}</span>
            <span>设备连接确认完成</span>
          </div>
        </div>
      </div>
    `;
    footHtml = b.provDone
      ? `<button type="button" class="btn primary full" data-action="ble-finish">完成并查看设备</button>`
      : `<button type="button" class="btn secondary full" disabled>正在等待手台联网…</button>`;
  }

  return `
    <div class="sheet">
      <div class="sheet-head">
        <div class="wx-sub-left">
          <button type="button" class="wx-sys-back" data-action="close-modal" aria-label="返回">
            ${uiIcon("chevronLeft", { size: 22, strokeWidth: 2.1 })}
          </button>
          <div class="wx-sub-title">
            <span>BLE 配网</span>
            ${pixelAccentSVG(`${b.step}/4`, { scale: 2.2, color: "var(--accent)" })}
          </div>
        </div>
        ${wechatCapsuleHTML()}
      </div>
      <div class="sheet-body">
        <div class="step-dots">
          ${[1, 2, 3, 4]
            .map((n) => `<span class="step-bar ${n < b.step ? "done" : n === b.step ? "active" : ""}"></span>`)
            .join("")}
        </div>
        ${bodyHtml}
      </div>
      <div class="sheet-foot">${footHtml}</div>
    </div>
  `;
}

/* ==========================================================================
   Render Orchestration
   ========================================================================== */

function renderAll() {
  document.getElementById("phone-stage").classList.toggle("full-bleed", state.fullBleed);
  const connBtn = document.getElementById("btn-toggle-conn");
  if (connBtn) {
    connBtn.textContent = activeDevice().online ? "切换断开态" : "模拟已连接";
  }
  renderHeader();
  renderDock();

  const content = document.querySelector("#app-viewport > .app-scroll-content");
  if (state.activeTab === "devices") {
    content.innerHTML = renderDevicesTab();
  } else {
    content.innerHTML = renderLogsTab();
  }
  content.insertAdjacentHTML("beforeend", `
    <details class="operation-log">
      <summary>操作日志</summary>
      <div>示例 · 仅本次运行 · 最新在上</div>
      <div class="log-error">17:54:02.431 小程序 · 写入失败　Wi-Fi 认证失败</div>
      <div class="log-error">17:54:02.430 #2 ← wifi_status auth_failed 认证被拒</div>
      <div>17:54:01.727 #2 ← push_config ok=true wifiStarted=true</div>
      <div>17:54:01.320 #2 → push_config Wi-Fi加密 3频道</div>
    </details>`);
  if (state.activeTab === "devices") {
    content.insertAdjacentHTML("beforeend", '<div class="mini-program-version">小程序版本 0.3.1</div>');
  }

  renderModal();
}

/* ==========================================================================
   Mock Flows
   ========================================================================== */

function openBleWizard(startAtWifi = false) {
  clearBleTimers();
  state.deviceMenuOpen = false;
  const dev = activeDevice();
  state.modal = "ble";
  if (startAtWifi) {
    state.ble = {
      ...state.ble,
      step: 3,
      scanning: false,
      foundCount: BLE_DISCOVERABLE.length,
      selectedBleName: dev.bleName,
      handshakeStage: 3,
      provProgress: 0,
      provDone: false,
    };
    renderAll();
    return;
  }

  state.ble = {
    step: 1,
    scanning: true,
    foundCount: 0,
    selectedBleName: null,
    handshakeStage: 0,
    selectedSsid: MOCK_WIFI_LIST[0].ssid,
    customSsid: "",
    wifiPassword: "",
    showPass: false,
    provProgress: 0,
    provDone: false,
  };
  renderAll();
  runBleScan();
}

function runBleScan() {
  clearBleTimers();
  state.ble.scanning = true;
  state.ble.foundCount = 0;
  state.ble.selectedBleName = null;
  renderModal();

  bleTimers.push(
    setTimeout(() => {
      state.ble.foundCount = 1;
      state.ble.selectedBleName = BLE_DISCOVERABLE[0].bleName;
      renderModal();
    }, 550),
    setTimeout(() => {
      state.ble.foundCount = 2;
      renderModal();
    }, 1100),
    setTimeout(() => {
      state.ble.foundCount = 3;
      state.ble.scanning = false;
      renderModal();
    }, 1650)
  );
}

function runBleHandshake() {
  clearBleTimers();
  state.ble.step = 2;
  state.ble.handshakeStage = 0;
  renderModal();

  bleTimers.push(
    setTimeout(() => {
      state.ble.handshakeStage = 1;
      renderModal();
    }, 450),
    setTimeout(() => {
      state.ble.handshakeStage = 2;
      renderModal();
    }, 900),
    setTimeout(() => {
      state.ble.handshakeStage = 3;
      renderModal();
    }, 1350)
  );
}

function runBleProvisioning() {
  clearBleTimers();
  state.ble.step = 4;
  state.ble.provProgress = 1;
  state.ble.provDone = false;
  renderModal();

  [2, 4, 6, 8, 10].forEach((val, idx) => {
    bleTimers.push(
      setTimeout(() => {
        state.ble.provProgress = val;
        if (val === 10) state.ble.provDone = true;
        renderModal();
      }, (idx + 1) * 380)
    );
  });
}

function finishBleProvisioning() {
  const b = state.ble;
  const ssid = b.selectedSsid === "__custom__" ? b.customSsid || "Custom-2.4G" : b.selectedSsid;
  const existing = state.devices.find((d) => d.bleName === b.selectedBleName);

  if (existing) {
    existing.online = true;
    existing.wifiSsid = ssid;
    state.activeDeviceId = existing.id;
    state.editingChannelId = existing.config.channels[0].id;
  } else {
    const newId = "ww-" + Date.now().toString(36);
    const cfg = structuredClone(INITIAL_DEVICES[0].config);
    state.devices.unshift({
      id: newId,
      bleName: b.selectedBleName || "NeoTalkie-3E7B",
      online: true,
      battery: 92,
      firmware: "v0.1.2",
      serialNumber: "NT263E7B0204",
      configVersion: 1,
      configUpdatedAt: nowDateTime(),
      config: cfg,
    });
    state.activeDeviceId = newId;
    state.editingChannelId = cfg.channels[0].id;
  }

  state.modal = null;
  state.activeTab = "devices";
  renderAll();
  showToast(`已成功配网并切换至 ${activeDevice().bleName}`);
}

function addChannel() {
  const dev = activeDevice();
  const list = dev.config.channels;
  if (list.length >= MAX_CHANNELS) {
    showToast("最多支持配置 3 个频道");
    return;
  }
  const tpl = NEW_CHANNEL_TEMPLATES[(list.length - 1) % NEW_CHANNEL_TEMPLATES.length];
  const newCh = {
    id: "ch-" + Date.now().toString(36),
    name: tpl.name,
    speakerId: tpl.speakerId,
    contextMin: tpl.contextMin,
    replySeconds: tpl.replySeconds ?? 30,
    systemPrompt: tpl.systemPrompt,
  };
  list.push(newCh);
  state.editingChannelId = newCh.id;
  state.dirtyCount += 1;
  renderAll();
  showToast(`已新增频道：${newCh.name}`);
}

function deleteCurrentChannel() {
  const dev = activeDevice();
  const list = dev.config.channels;
  if (list.length <= 1) return;
  const cur = editingChannel(dev);
  const idx = list.findIndex((c) => c.id === cur.id);
  list.splice(idx, 1);
  state.editingChannelId = list[Math.max(0, idx - 1)].id;
  state.dirtyCount += 1;
  renderAll();
  showToast(`已删除频道：${cur.name}`);
}

function pullLatestLogs() {
  if (state.pullingLogs) return;
  if (!activeDevice().online) {
    showToast("设备未连接，无法拉取记录");
    return;
  }
  state.pullingLogs = true;
  renderAll();
  setTimeout(() => {
    state.pullingLogs = false;
    renderAll();
    showToast("已拉取最新对讲记录");
  }, 650);
}

/* ==========================================================================
   Events
   ========================================================================== */

document.addEventListener("click", (e) => {
  if (state.deviceMenuOpen && !e.target.closest(".wx-nav-left")) {
    state.deviceMenuOpen = false;
    renderAll();
    if (!e.target.closest("button")) return;
  }

  const target = e.target.closest("button");
  if (!target) return;

  if (target.dataset.tab) {
    state.activeTab = target.dataset.tab;
    state.deviceMenuOpen = false;
    renderAll();
    return;
  }

  if (target.dataset.selectDevice) {
    state.activeDeviceId = target.dataset.selectDevice;
    state.deviceMenuOpen = false;
    state.dirtyCount = 0;
    state.editingChannelId = activeDevice().config.channels[0].id;
    reconnectSelected();
    showToast(`已切换至 ${activeDevice().bleName}`);
    return;
  }

  if (target.dataset.editChannel) {
    state.editingChannelId = target.dataset.editChannel;
    renderAll();
    return;
  }

  if (target.dataset.chSeconds !== undefined) {
    editingChannel().replySeconds = Number(target.dataset.chSeconds);
    state.dirtyCount += 1;
    renderAll();
    return;
  }

  if (target.dataset.chContext !== undefined) {
    editingChannel().contextMin = Number(target.dataset.chContext);
    state.dirtyCount += 1;
    renderAll();
    return;
  }

  if (target.dataset.pendingVoice) {
    state.pendingVoice = target.dataset.pendingVoice;
    renderModal();
    return;
  }
  if (target.dataset.selectSpeaker) {
    const spId = target.dataset.selectSpeaker;
    const ch = editingChannel();
    if (ch.speakerId !== spId) {
      ch.speakerId = spId;
      state.dirtyCount += 1;
    }
    renderAll();
    return;
  }

  if (target.dataset.logChannel) {
    state.logChannelFilter = target.dataset.logChannel;
    renderAll();
    return;
  }
  if (target.dataset.openDetail) {
    state.detailSessionId = target.dataset.openDetail;
    state.modal = "log-detail";
    renderModal();
    return;
  }

  if (target.dataset.blePick) {
    state.ble.selectedBleName = target.dataset.blePick;
    renderModal();
    return;
  }
  if (target.dataset.wifiPick) {
    state.ble.selectedSsid = target.dataset.wifiPick;
    renderModal();
    return;
  }

  switch (target.dataset.action) {
    case "toggle-device-menu":
      state.deviceMenuOpen = !state.deviceMenuOpen;
      renderAll();
      break;
    case "focus-model-config": {
      const card = document.getElementById("model-config-card");
      if (card) card.scrollIntoView({ behavior: "smooth", block: "center" });
      const keyInput = document.getElementById("cfg-apikey-input");
      if (keyInput) setTimeout(() => keyInput.focus(), 300);
      break;
    }
    case "add-channel":
      addChannel();
      break;
    case "delete-channel":
      deleteCurrentChannel();
      break;
    case "set-active-channel": {
      const dev = activeDevice();
      const ch = editingChannel(dev);
      dev.config.activeChannelId = ch.id;
      state.dirtyCount += 1;
      renderAll();
      showToast(`已将「${ch.name}」设为手台当前频道`);
      break;
    }
    case "pull-logs":
      pullLatestLogs();
      break;
    case "connect-device":
      reconnectSelected();
      break;
    case "more-voices":
      state.pendingVoice = editingChannel().speakerId;
      state.modal = "voices";
      renderModal();
      break;
    case "confirm-voice":
      if (editingChannel().speakerId !== state.pendingVoice) {
        editingChannel().speakerId = state.pendingVoice;
        state.dirtyCount++;
      }
      state.modal = null;
      renderAll();
      break;
    case "open-ble":
      openBleWizard(false);
      break;
    case "open-ble-wifi":
      openBleWizard(true);
      break;
    case "close-modal":
      clearBleTimers();
      state.modal = null;
      renderModal();
      break;
    case "sync-config":
      state.syncingConfig = true;
      renderAll();
      setTimeout(() => {
        const dev = activeDevice();
        dev.configVersion = (Number(dev.configVersion) || 0) + 1;
        dev.configUpdatedAt = nowDateTime();
        state.syncingConfig = false;
        state.dirtyCount = 0;
        renderAll();
        showToast(`已同步 · 配置文件 v${dev.configVersion}`);
      }, 600);
      break;
    case "reset-prompt":
      editingChannel().systemPrompt = DEFAULT_SYSTEM_PROMPT;
      state.dirtyCount += 1;
      renderAll();
      showToast("已恢复当前频道默认 System Prompt");
      break;
    case "ble-rescan":
      runBleScan();
      break;
    case "ble-next-handshake":
      runBleHandshake();
      break;
    case "ble-back-scan":
      clearBleTimers();
      state.ble.step = 1;
      renderModal();
      break;
    case "ble-confirm-pair":
      state.ble.step = 3;
      renderModal();
      break;
    case "ble-back-handshake":
      state.ble.step = 2;
      renderModal();
      break;
    case "ble-toggle-pass":
      state.ble.showPass = !state.ble.showPass;
      renderModal();
      break;
    case "ble-start-provision":
      runBleProvisioning();
      break;
    case "ble-finish":
      finishBleProvisioning();
      break;
  }
});

document.addEventListener("input", (e) => {
  const id = e.target.id;
  if (id === "log-search-input") {
    state.logQuery = e.target.value;
    renderAll();
    const el = document.getElementById("log-search-input");
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  } else if (id === "ch-name-input") {
    editingChannel().name = e.target.value;
    state.dirtyCount = Math.max(1, state.dirtyCount);
    const activeTabBtn = document.querySelector(`.channel-tab[data-edit-channel="${editingChannel().id}"] span:nth-child(2)`);
    if (activeTabBtn) activeTabBtn.textContent = e.target.value || "未命名频道";
  } else if (id === "ch-prompt-input") {
    editingChannel().systemPrompt = e.target.value;
    state.dirtyCount = Math.max(1, state.dirtyCount);
  } else if (id === "cfg-apikey-input") {
    const prevReady = isModelConfigured(activeDevice());
    activeDevice().config.apiKeyMasked = e.target.value;
    state.dirtyCount = Math.max(1, state.dirtyCount);
    const nowReady = isModelConfigured(activeDevice());
    if (prevReady !== nowReady) {
      renderAll();
      const el = document.getElementById("cfg-apikey-input");
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    }
  } else if (id === "ble-custom-ssid") {
    state.ble.customSsid = e.target.value;
  } else if (id === "ble-wifi-pass") {
    state.ble.wifiPassword = e.target.value;
  }
});

document.addEventListener("change", (e) => {
  if (e.target.id === "cfg-model-select") {
    activeDevice().config.llmModel = e.target.value;
    state.dirtyCount += 1;
    renderAll();
  }
});

document.getElementById("btn-toggle-conn").addEventListener("click", () => {
  const dev = activeDevice();
  dev.online = !dev.online;
  state.activeTab = "devices";
  renderAll();
});
document.getElementById("btn-toggle-frame").addEventListener("click", (e) => {
  state.fullBleed = !state.fullBleed;
  e.currentTarget.textContent = state.fullBleed ? "手机画框" : "铺满视口";
  renderAll();
});

setInterval(() => {
  if (state.activeTab === "devices" && !state.modal && !state.deviceMenuOpen) renderAll();
}, 30000);

renderAll();
