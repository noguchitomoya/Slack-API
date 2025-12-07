"use strict";
(() => {
  // src/client/main.ts
  var DEFAULT_TEMPLATE = `\u304A\u75B2\u308C\u69D8\u3067\u3059\u3002

\u672C\u65E5\u306F1on1\u306E\u6642\u9593\u3092\u8A2D\u3051\u3055\u305B\u3066\u3044\u305F\u3060\u304D\u307E\u3059\u3002
\u3088\u308D\u3057\u304F\u304A\u9858\u3044\u3044\u305F\u3057\u307E\u3059\u3002`;
  var loggedIn = false;
  var employees = [];
  var titleValue = "";
  var templateValue = DEFAULT_TEMPLATE;
  var sendResults = [];
  var previewVisible = false;
  var history = [];
  var scheduledBroadcasts = [];
  var scheduledDateTime = "";
  var justScheduledId = null;
  var highlightedRowId = null;
  var app = document.getElementById("app");
  async function checkSession() {
    const res = await fetch("/api/session", { credentials: "include" });
    const data = await res.json();
    loggedIn = data.loggedIn;
    if (loggedIn) {
      await loadEmployees();
      await loadHistory();
      await loadScheduled();
      render();
    } else {
      renderLogin();
    }
  }
  function renderLogin() {
    var _a, _b;
    if (!app) return;
    app.innerHTML = `
    <div class="login-card">
      <h2>Slack \u4E00\u6589\u9001\u4FE1\u30C4\u30FC\u30EB</h2>
      <div class="login-desc">\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u529B\u3057\u3066\u30ED\u30B0\u30A4\u30F3\u3057\u3066\u304F\u3060\u3055\u3044</div>
      <input type="password" id="passwordInput" placeholder="\u30D1\u30B9\u30EF\u30FC\u30C9" />
      <button id="loginBtn">\u30ED\u30B0\u30A4\u30F3</button>
      <div class="error" id="loginError"></div>
    </div>
  `;
    const handleLogin = async () => {
      const passwordInput = document.getElementById("passwordInput");
      const password = passwordInput == null ? void 0 : passwordInput.value;
      const errDiv = document.getElementById("loginError");
      const loginBtn = document.getElementById("loginBtn");
      if (errDiv) errDiv.textContent = "";
      if (!password) {
        if (errDiv) errDiv.textContent = "\u30D1\u30B9\u30EF\u30FC\u30C9\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044";
        return;
      }
      if (loginBtn) {
        loginBtn.disabled = true;
        loginBtn.textContent = "\u30ED\u30B0\u30A4\u30F3\u4E2D...";
      }
      try {
        const res = await fetch("/api/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (res.ok) {
          loggedIn = true;
          try {
            await loadEmployees();
            await loadHistory();
            await loadScheduled();
            if (passwordInput) passwordInput.value = "";
            render();
          } catch (loadErr) {
            console.error("Failed to load data:", loadErr);
            if (errDiv) errDiv.textContent = "\u30C7\u30FC\u30BF\u306E\u8AAD\u307F\u8FBC\u307F\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002\u30DA\u30FC\u30B8\u3092\u30EA\u30ED\u30FC\u30C9\u3057\u3066\u304F\u3060\u3055\u3044\u3002";
            if (loginBtn) {
              loginBtn.disabled = false;
              loginBtn.textContent = "\u30ED\u30B0\u30A4\u30F3";
            }
            loggedIn = false;
          }
        } else {
          if (errDiv) errDiv.textContent = data.error || "\u30ED\u30B0\u30A4\u30F3\u306B\u5931\u6557\u3057\u307E\u3057\u305F";
          if (loginBtn) {
            loginBtn.disabled = false;
            loginBtn.textContent = "\u30ED\u30B0\u30A4\u30F3";
          }
        }
      } catch (err) {
        console.error("Login error:", err);
        if (errDiv) errDiv.textContent = "\u30ED\u30B0\u30A4\u30F3\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002\u30B5\u30FC\u30D0\u30FC\u306B\u63A5\u7D9A\u3067\u304D\u307E\u305B\u3093\u3002";
        if (loginBtn) {
          loginBtn.disabled = false;
          loginBtn.textContent = "\u30ED\u30B0\u30A4\u30F3";
        }
      }
    };
    (_a = document.getElementById("loginBtn")) == null ? void 0 : _a.addEventListener("click", handleLogin);
    (_b = document.getElementById("passwordInput")) == null ? void 0 : _b.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        handleLogin();
      }
    });
  }
  async function loadEmployees() {
    const res = await fetch("/api/employees", { credentials: "include" });
    const data = await res.json();
    employees = (data.employees || []).map((e) => ({
      ...e,
      checked: false,
      personalMessage: ""
    }));
  }
  async function loadHistory() {
    const res = await fetch("/api/history", { credentials: "include" });
    const data = await res.json();
    history = data.broadcasts || [];
  }
  async function loadScheduled() {
    const res = await fetch("/api/schedule", { credentials: "include" });
    const data = await res.json();
    scheduledBroadcasts = data.scheduled || [];
  }
  function renderMain() {
    if (!app) return;
    const header = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; padding-bottom: 16px; border-bottom: 1px solid #e5e7eb;">
      <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #1d1d1f;">Slack \u4E00\u6589\u9001\u4FE1\u30C4\u30FC\u30EB</h1>
      <button id="logoutBtn" class="btn-secondary" style="height: 36px; padding: 0 16px; font-size: 13px;">\u30ED\u30B0\u30A2\u30A6\u30C8</button>
    </div>
  `;
    const employeeRows = employees.map(
      (e, idx) => `
      <tr>
        <td><input type="checkbox" data-check="${idx}" ${e.checked ? "checked" : ""}></td>
        <td>${e.employeeName}</td>
        <td>${e.companyName}</td>
        <td>${e.channelDisplayName || ""}</td>
        <td><textarea data-msg="${idx}" rows="2">${escapeHtml(e.personalMessage)}</textarea></td>
      </tr>
    `
    ).join("");
    const previewBlock = previewVisible ? `<div class="card">
        <h3>\u30D7\u30EC\u30D3\u30E5\u30FC</h3>
        ${employees.filter((e) => e.checked).map(
      (e) => `
              <div class="preview-item">
                <div class="preview-item-title">\u25BC ${e.employeeName} \u3055\u3093\u3078\u306E\u9001\u4FE1\u5185\u5BB9\u30D7\u30EC\u30D3\u30E5\u30FC</div>
                <div style="font-size: 12px; color: #6B7280; margin-bottom: 8px;">\u203B\u500B\u5225\u30E1\u30C3\u30BB\u30FC\u30B8\u306F\u5171\u901A\u30C6\u30F3\u30D7\u30EC\u30FC\u30C8\u306E\u672B\u5C3E\u306B\u8FFD\u52A0\u3055\u308C\u307E\u3059</div>
                <pre>${escapeHtml(
        `<@${e.slackUserId}>

${composeFinalBody(templateValue, e.personalMessage)}`
      )}</pre>
              </div>
            `
    ).join("") || "<div class='muted'>\u30C1\u30A7\u30C3\u30AF\u3055\u308C\u305F\u793E\u54E1\u304C\u3044\u307E\u305B\u3093</div>"}
      </div>` : "";
    const resultsTable = sendResults.length === 0 ? "" : `<div class="card">
          <h3>\u4ECA\u56DE\u306E\u9001\u4FE1\u7D50\u679C</h3>
          <table class="results-table">
            <thead><tr><th>\u6C0F\u540D</th><th>\u30C1\u30E3\u30F3\u30CD\u30EB</th><th>\u7D50\u679C</th><th>\u30A8\u30E9\u30FC</th></tr></thead>
            <tbody>
              ${sendResults.map(
      (r) => `
                <tr>
                  <td>${r.employeeName}</td>
                  <td style="font-size: 12px; color: #6e6e73;">${r.slackChannelId}</td>
                  <td><span style="color: ${r.success ? "#0a0" : "#d73527"}; font-weight: 600;">${r.success ? "\u9001\u4FE1\u6E08\u307F" : "\u5931\u6557"}</span></td>
                  <td style="color: #d73527; font-size: 13px;">${r.errorMessage || ""}</td>
                </tr>`
    ).join("")}
            </tbody>
          </table>
        </div>`;
    const historyBlock = renderUnifiedHistory();
    app.innerHTML = `
    ${header}
    <div class="card">
      <h2>\u4E00\u6589\u9001\u4FE1\u8A2D\u5B9A</h2>
      <div class="card-desc">\u9001\u4FE1\u30BF\u30A4\u30C8\u30EB\u3068\u5171\u901A\u30E1\u30C3\u30BB\u30FC\u30B8\u30C6\u30F3\u30D7\u30EC\u30FC\u30C8\u3092\u8A2D\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044</div>

      <div class="step-guide">
        <div class="step-guide-title">\u64CD\u4F5C\u624B\u9806</div>
        <div class="step-list">
          <div class="step-item">
            <span class="step-number">1</span>
            <span>\u30BF\u30A4\u30C8\u30EB\u3068\u30C6\u30F3\u30D7\u30EC\u30FC\u30C8\u3092\u5165\u529B</span>
          </div>
          <div class="step-item">
            <span class="step-number">2</span>
            <span>\u9001\u4FE1\u5BFE\u8C61\u793E\u54E1\u3092\u9078\u629E</span>
          </div>
          <div class="step-item">
            <span class="step-number">3</span>
            <span>\u4E88\u7D04\u65E5\u6642\u3092\u8A2D\u5B9A\uFF08\u4EFB\u610F\uFF09</span>
          </div>
          <div class="step-item">
            <span class="step-number">4</span>
            <span>\u9001\u4FE1\u30DC\u30BF\u30F3\u3092\u62BC\u3059</span>
          </div>
        </div>
      </div>

      <div class="section">
        <label>\u4E00\u6589\u9001\u4FE1\u30BF\u30A4\u30C8\u30EB</label>
        <input id="titleInput" type="text" value="${escapeHtml(titleValue)}" placeholder="\u4F8B\uFF092025\u5E742\u6708 \u6708\u6B211on1\u30A2\u30CA\u30A6\u30F3\u30B9" />
        <div class="error" id="titleError"></div>
      </div>
      <div class="section">
        <label>\u30E1\u30C3\u30BB\u30FC\u30B8\u30C6\u30F3\u30D7\u30EC\u30FC\u30C8\uFF08\u7DE8\u96C6\u53EF\u30FB\u5168\u54E1\u5171\u901A\uFF09</label>
        <textarea id="templateInput" rows="5">${escapeHtml(templateValue)}</textarea>
      </div>

      <div class="schedule-section">
        <div class="schedule-section-title">\u4E88\u7D04\u9001\u4FE1\uFF08\u4EFB\u610F\uFF09</div>
        <div class="schedule-section-desc">\u65E5\u6642\u3092\u6307\u5B9A\u3059\u308B\u3068\u3001\u305D\u306E\u6642\u523B\u306B\u81EA\u52D5\u3067\u9001\u4FE1\u3055\u308C\u307E\u3059\u3002\u6307\u5B9A\u3057\u306A\u3044\u5834\u5408\u306F\u5373\u5EA7\u306B\u9001\u4FE1\u3055\u308C\u307E\u3059\u3002</div>
        <label>\u4E88\u7D04\u9001\u4FE1\u65E5\u6642</label>
        <input id="scheduledDateTimeInput" type="datetime-local" value="${scheduledDateTime}" />
        <div class="muted" style="margin-top: 6px; font-size: 12px;">\u{1F552} \u672A\u6765\u306E\u65E5\u6642\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044</div>
        ${scheduledDateTime ? `<div class="warning-message">\u203B\u65E5\u4ED8\u3092\u9078\u629E\u3057\u305F\u3060\u3051\u3067\u306F\u4E88\u7D04\u306F\u78BA\u5B9A\u3057\u307E\u305B\u3093\u3002\u300E\u4E88\u7D04\u9001\u4FE1\u300F\u30DC\u30BF\u30F3\u3092\u62BC\u3059\u3053\u3068\u3067\u4E88\u7D04\u304C\u5B8C\u4E86\u3057\u307E\u3059\u3002</div>` : ""}
      </div>

      <div class="button-group" style="margin-top: 24px;">
        <button id="checkAllBtn" class="btn-secondary">\u5168\u54E1\u306B\u30C1\u30A7\u30C3\u30AF</button>
        <button id="uncheckAllBtn" class="btn-secondary">\u5168\u54E1\u306E\u30C1\u30A7\u30C3\u30AF\u3092\u5916\u3059</button>
      </div>
    </div>

    <div class="card">
      <h3>\u793E\u54E1\u4E00\u89A7</h3>
      <div class="card-desc">\u9001\u4FE1\u5BFE\u8C61\u3092\u9078\u629E\u3057\u3001\u5FC5\u8981\u306B\u5FDC\u3058\u3066\u500B\u5225\u30E1\u30C3\u30BB\u30FC\u30B8\u3092\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002\u500B\u5225\u30E1\u30C3\u30BB\u30FC\u30B8\u306F\u5171\u901A\u30C6\u30F3\u30D7\u30EC\u30FC\u30C8\u306E\u672B\u5C3E\u306B\u8FFD\u52A0\u3055\u308C\u307E\u3059\u3002</div>
      <table>
        <thead>
          <tr>
            <th>\u9001\u4FE1\u5BFE\u8C61</th>
            <th>\u6C0F\u540D</th>
            <th>\u4F1A\u793E\u540D</th>
            <th>\u30C1\u30E3\u30F3\u30CD\u30EB\u540D</th>
            <th>\u500B\u5225\u30E1\u30C3\u30BB\u30FC\u30B8<span style="font-size: 11px; font-weight: 400; color: #6B7280; margin-left: 4px;">\uFF08\u672B\u5C3E\u306B\u8FFD\u52A0\uFF09</span></th>
          </tr>
        </thead>
        <tbody>
          ${employeeRows}
        </tbody>
      </table>

      <div class="send-method-section">
        <div class="send-method-title">\u9001\u4FE1\u65B9\u6CD5</div>
        ${scheduledDateTime ? `<div class="warning-message" style="margin-bottom: 12px;">\u65E5\u6642\u304C\u6307\u5B9A\u3055\u308C\u3066\u3044\u308B\u305F\u3081\u3001\u4E88\u7D04\u9001\u4FE1\u3068\u3057\u3066\u767B\u9332\u3055\u308C\u307E\u3059\u3002</div>` : ""}
        <div class="button-group" style="margin-top: 12px;">
          <button id="previewBtn" class="btn-secondary">\u30D7\u30EC\u30D3\u30E5\u30FC</button>
          <button id="sendBtn" class="${scheduledDateTime ? "btn-schedule" : "btn-primary"}">${scheduledDateTime ? "\u4E88\u7D04\u9001\u4FE1" : "\u4E00\u62EC\u9001\u4FE1"}</button>
        </div>
      </div>
      <div class="error" id="sendError"></div>
    </div>

    ${previewBlock}
    ${resultsTable}
    ${historyBlock}
  `;
    bindMainEvents();
  }
  function renderUnifiedHistory() {
    const highlightClass = justScheduledId ? "highlight" : "";
    if (justScheduledId) {
      setTimeout(() => {
        justScheduledId = null;
        render();
      }, 3e3);
    }
    if (highlightedRowId) {
      setTimeout(() => {
        highlightedRowId = null;
      }, 2e3);
    }
    const scheduledHistory = (scheduledBroadcasts || []).map((s) => ({
      id: s.id,
      type: "scheduled",
      title: s.title,
      date: s.scheduledAt,
      createdAt: s.createdAt,
      messages: s.messages,
      templateBody: s.templateBody,
      isFuture: new Date(s.scheduledAt) > /* @__PURE__ */ new Date()
    }));
    const normalHistory = (history || []).map((h, idx) => ({
      id: h.id,
      type: "normal",
      title: h.title,
      date: h.createdAt,
      createdAt: h.createdAt,
      messages: h.messages,
      templateBody: h.templateBody,
      historyIndex: idx
    }));
    const unifiedHistory = [...scheduledHistory, ...normalHistory].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return dateB - dateA;
    });
    if (unifiedHistory.length === 0) {
      return `<div class="card scheduled-card">
      <h3>\u9001\u4FE1\u5C65\u6B74\u30FB\u4E88\u7D04\u4E00\u89A7</h3>
      <div class="card-desc">\u9001\u4FE1\u5C65\u6B74\u3068\u4E88\u7D04\u9001\u4FE1\u306E\u4E00\u89A7\u3067\u3059</div>
      <div class="muted">\u5C65\u6B74\u30FB\u4E88\u7D04\u306F\u3042\u308A\u307E\u305B\u3093</div>
    </div>`;
    }
    const futureCount = scheduledHistory.filter((s) => s.isFuture).length;
    return `
    <div class="card scheduled-card ${highlightClass}">
      <h3>\u9001\u4FE1\u5C65\u6B74\u30FB\u4E88\u7D04\u4E00\u89A7<span style="font-size: 14px; font-weight: 400; color: #6e6e73; margin-left: 8px;">\u4E88\u7D04${futureCount}\u4EF6</span></h3>
      <div class="card-desc">\u9001\u4FE1\u5C65\u6B74\u3068\u4E88\u7D04\u9001\u4FE1\u306E\u4E00\u89A7\u3067\u3059\u3002\u672A\u6765\u306E\u4E88\u7D04\u306E\u307F\u7DE8\u96C6\u30FB\u524A\u9664\u304C\u53EF\u80FD\u3067\u3059\u3002\u884C\u3092\u30AF\u30EA\u30C3\u30AF\u3059\u308B\u3068\u8A73\u7D30\u304C\u8868\u793A\u3055\u308C\u307E\u3059</div>
      <table>
        <thead><tr><th>\u9001\u4FE1\u65E5\u6642</th><th>\u30BF\u30A4\u30C8\u30EB</th><th>\u7A2E\u985E</th><th>\u4EF6\u6570</th><th>\u72B6\u614B</th><th>\u64CD\u4F5C</th></tr></thead>
        <tbody>
          ${unifiedHistory.map(
      (item) => {
        var _a;
        const rowHighlightClass = highlightedRowId === item.id ? "row-highlight" : "";
        const isScheduled = item.type === "scheduled";
        const isFuture = isScheduled && item.isFuture;
        let statusBadge = "";
        let statusIcon = "";
        if (isScheduled) {
          if (isFuture) {
            statusBadge = '<span class="status-badge status-scheduled">\u4E88\u7D04\u6E08\u307F</span>';
            statusIcon = '<span class="status-icon">\u{1F552}</span>';
          } else {
            statusBadge = '<span class="status-badge status-sent">\u9001\u4FE1\u6E08\u307F</span>';
            statusIcon = '<span class="status-icon">\u2714</span>';
          }
        } else {
          statusBadge = '<span class="status-badge status-sent">\u9001\u4FE1\u6E08\u307F</span>';
          statusIcon = '<span class="status-icon">\u2714</span>';
        }
        const typeTag = isScheduled ? '<span class="status-badge" style="background-color: #e8f0fe; color: #1a73e8;">\u4E88\u7D04\u9001\u4FE1</span>' : '<span class="status-badge" style="background-color: #f1f3f4; color: #5f6368;">\u901A\u5E38\u9001\u4FE1</span>';
        const dateDisplay = isScheduled && isFuture ? `<div class="scheduled-datetime"><span class="datetime-icon">\u{1F552}</span><span class="datetime-text">${formatDate(item.date)}</span></div>` : `<div class="normal-datetime">${formatDate(item.date)}</div>`;
        return `
                <tr class="${rowHighlightClass} ${isScheduled ? "" : "history-row"}"
                    data-type="${item.type}"
                    ${isScheduled ? `data-schedule-id="${item.id}"` : `data-history="${item.historyIndex}"`}>
                  <td>${dateDisplay}</td>
                  <td>${escapeHtml(item.title)}</td>
                  <td>${typeTag}</td>
                  <td>${((_a = item.messages) == null ? void 0 : _a.length) || 0}\u4EF6</td>
                  <td>
                    ${statusBadge}
                    ${statusIcon}
                  </td>
                  <td>
                    <div class="action-buttons">
                      ${isScheduled && isFuture ? `
                        <button class="btn-edit" data-edit-schedule="${item.id}">
                          <span class="btn-icon">\u270F\uFE0F</span>
                          <span>\u7DE8\u96C6</span>
                        </button>
                        <button class="btn-delete" data-delete-schedule="${item.id}">
                          <span class="btn-icon">\u{1F5D1}\uFE0F</span>
                          <span>\u30E1\u30C3\u30BB\u30FC\u30B8\u524A\u9664</span>
                        </button>
                      ` : `
                        <button class="btn-delete" data-delete-history="${isScheduled ? item.id : item.id}" data-history-type="${item.type}">
                          <span class="btn-icon">\u{1F5D1}\uFE0F</span>
                          <span>\u30E1\u30C3\u30BB\u30FC\u30B8\u524A\u9664</span>
                        </button>
                      `}
                    </div>
                  </td>
                </tr>
              `;
      }
    ).join("")}
        </tbody>
      </table>
    </div>
    <div class="modal-overlay" id="historyModal">
      <div class="modal-content">
        <div class="modal-header">
          <h3>\u9001\u4FE1\u5C65\u6B74\u306E\u8A73\u7D30</h3>
          <button class="modal-close" id="modalClose">&times;</button>
        </div>
        <div class="modal-body" id="modalBody"></div>
      </div>
    </div>
    <div class="modal-overlay" id="scheduleEditModal">
      <div class="modal-content">
        <div class="modal-header">
          <h3>\u4E88\u7D04\u9001\u4FE1\u306E\u7DE8\u96C6</h3>
          <button class="modal-close" id="scheduleModalClose">&times;</button>
        </div>
        <div class="modal-body" id="scheduleModalBody"></div>
      </div>
    </div>
  `;
  }
  async function handleLogout() {
    if (!confirm("\u30ED\u30B0\u30A2\u30A6\u30C8\u3057\u307E\u3059\u304B\uFF1F")) {
      return;
    }
    try {
      const res = await fetch("/api/logout", {
        method: "POST",
        credentials: "include"
      });
      if (res.ok) {
        loggedIn = false;
        employees = [];
        history = [];
        scheduledBroadcasts = [];
        titleValue = "";
        templateValue = DEFAULT_TEMPLATE;
        sendResults = [];
        previewVisible = false;
        scheduledDateTime = "";
        render();
      } else {
        alert("\u30ED\u30B0\u30A2\u30A6\u30C8\u306B\u5931\u6557\u3057\u307E\u3057\u305F");
      }
    } catch (err) {
      console.error("Logout error:", err);
      alert("\u30ED\u30B0\u30A2\u30A6\u30C8\u306B\u5931\u6557\u3057\u307E\u3057\u305F");
    }
  }
  function bindMainEvents() {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
    (_a = document.getElementById("logoutBtn")) == null ? void 0 : _a.addEventListener("click", handleLogout);
    document.getElementById("titleInput").addEventListener("input", (e) => {
      titleValue = e.target.value;
    });
    document.getElementById("templateInput").addEventListener("input", (e) => {
      templateValue = e.target.value;
    });
    (_b = document.getElementById("scheduledDateTimeInput")) == null ? void 0 : _b.addEventListener("input", (e) => {
      scheduledDateTime = e.target.value;
      render();
    });
    document.querySelectorAll("input[data-check]").forEach((el) => {
      el.addEventListener("change", (e) => {
        const idx = Number(e.target.getAttribute("data-check"));
        const checked = e.target.checked;
        employees[idx].checked = checked;
        if (!checked) {
          employees[idx].personalMessage = "";
          const textarea = document.querySelector(`textarea[data-msg="${idx}"]`);
          if (textarea) {
            textarea.value = "";
          }
        }
      });
    });
    document.querySelectorAll("textarea[data-msg]").forEach((el) => {
      el.addEventListener("input", (e) => {
        const textarea = e.target;
        const idx = Number(textarea.getAttribute("data-msg"));
        const value = textarea.value;
        const cursorPosition = textarea.selectionStart;
        employees[idx].personalMessage = value;
        if (value.trim().length > 0) {
          employees[idx].checked = true;
          const checkbox = document.querySelector(`input[data-check="${idx}"]`);
          if (checkbox) {
            checkbox.checked = true;
          }
        }
        setTimeout(() => {
          const currentTextarea = document.querySelector(`textarea[data-msg="${idx}"]`);
          if (currentTextarea && currentTextarea === textarea) {
            currentTextarea.setSelectionRange(cursorPosition, cursorPosition);
          }
        }, 0);
      });
    });
    (_c = document.getElementById("checkAllBtn")) == null ? void 0 : _c.addEventListener("click", () => {
      employees = employees.map((e) => ({ ...e, checked: true }));
      render();
    });
    (_d = document.getElementById("uncheckAllBtn")) == null ? void 0 : _d.addEventListener("click", () => {
      employees = employees.map((e) => ({ ...e, checked: false, personalMessage: "" }));
      render();
    });
    (_e = document.getElementById("previewBtn")) == null ? void 0 : _e.addEventListener("click", () => {
      previewVisible = true;
      render();
    });
    (_f = document.getElementById("sendBtn")) == null ? void 0 : _f.addEventListener("click", async () => {
      if (scheduledDateTime) {
        await handleSchedule();
      } else {
        await handleSend();
      }
    });
    document.querySelectorAll("[data-edit-schedule]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = Number(btn.getAttribute("data-edit-schedule"));
        await openScheduleEditModal(id);
      });
    });
    document.querySelectorAll("[data-delete-schedule]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = Number(btn.getAttribute("data-delete-schedule"));
        if (confirm("\u3053\u306E\u4E88\u7D04\u9001\u4FE1\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F")) {
          await deleteSchedule(id);
        }
      });
    });
    document.querySelectorAll("[data-delete-history]").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const id = Number(btn.getAttribute("data-delete-history"));
        const type = btn.getAttribute("data-history-type");
        if (confirm("\u3053\u306E\u9001\u4FE1\u5C65\u6B74\u3092\u524A\u9664\u3057\u307E\u3059\u304B\uFF1F")) {
          if (type === "scheduled") {
            await deleteSchedule(id);
          } else {
            await deleteHistory(id);
          }
        }
      });
    });
    (_g = document.getElementById("scheduleModalClose")) == null ? void 0 : _g.addEventListener("click", () => {
      const modal = document.getElementById("scheduleEditModal");
      if (modal) {
        modal.classList.remove("active");
      }
    });
    (_h = document.getElementById("scheduleEditModal")) == null ? void 0 : _h.addEventListener("click", (e) => {
      if (e.target && e.target.id === "scheduleEditModal") {
        const modal = document.getElementById("scheduleEditModal");
        if (modal) {
          modal.classList.remove("active");
        }
      }
    });
    document.querySelectorAll(".history-row, tr[data-type]").forEach((row) => {
      row.addEventListener("click", (e) => {
        if (e.target.tagName === "BUTTON") {
          return;
        }
        const type = row.getAttribute("data-type");
        if (type === "normal") {
          const idx = Number(row.getAttribute("data-history"));
          const historyItem = history[idx];
          if (historyItem) {
            const modal = document.getElementById("historyModal");
            const modalBody = document.getElementById("modalBody");
            if (modal && modalBody) {
              modalBody.innerHTML = `<div class="history-detail">${renderHistoryDetail({ ...historyItem, type: "normal" })}</div>`;
              modal.classList.add("active");
            }
          }
        } else if (type === "scheduled") {
          const id = Number(row.getAttribute("data-schedule-id"));
          const scheduled = scheduledBroadcasts.find((s) => s.id === id);
          if (scheduled) {
            const modal = document.getElementById("historyModal");
            const modalBody = document.getElementById("modalBody");
            if (modal && modalBody) {
              const detail = renderHistoryDetail({
                ...scheduled,
                type: "scheduled",
                createdAt: scheduled.scheduledAt
              });
              modalBody.innerHTML = `<div class="history-detail">${detail}</div>`;
              modal.classList.add("active");
            }
          }
        }
      });
    });
    (_i = document.getElementById("modalClose")) == null ? void 0 : _i.addEventListener("click", () => {
      const modal = document.getElementById("historyModal");
      if (modal) {
        modal.classList.remove("active");
      }
    });
    (_j = document.getElementById("historyModal")) == null ? void 0 : _j.addEventListener("click", (e) => {
      if (e.target && e.target.id === "historyModal") {
        const modal = document.getElementById("historyModal");
        if (modal) {
          modal.classList.remove("active");
        }
      }
    });
  }
  function renderHistoryDetail(h) {
    var _a;
    const body = escapeHtml(h.templateBody || "");
    const isScheduled = h.type === "scheduled";
    const scheduledAt = h.scheduledAt ? new Date(h.scheduledAt) : null;
    const isFuture = scheduledAt && scheduledAt > /* @__PURE__ */ new Date();
    const rows = ((_a = h.messages) == null ? void 0 : _a.map(
      (m) => {
        let statusText = "";
        let statusColor = "";
        if (isScheduled) {
          if (isFuture) {
            statusText = "\u4E88\u7D04\u6E08\u307F";
            statusColor = "#1a73e8";
          } else {
            if (m.slackMessageTs || m.slackScheduledMessageId) {
              statusText = "\u9001\u4FE1\u6E08\u307F";
              statusColor = "#0a0";
            } else {
              statusText = "\u672A\u9001\u4FE1";
              statusColor = "#d73527";
            }
          }
        } else {
          statusText = m.success ? "\u9001\u4FE1\u6E08\u307F" : "\u5931\u6557";
          statusColor = m.success ? "#0a0" : "#d73527";
        }
        return `
        <tr>
          <td>${escapeHtml(m.employeeName)}</td>
          <td>${escapeHtml(m.companyName)}</td>
          <td style="font-size: 12px; color: #6e6e73;">${escapeHtml(m.slackChannelId)}</td>
          <td><span style="color: ${statusColor}; font-weight: 600;">${statusText}</span></td>
          <td><pre>${escapeHtml(`<@${m.slackUserId}>

${m.finalMessageBody}`)}</pre></td>
        </tr>
      `;
      }
    ).join("")) || "";
    const dateLabel = isScheduled ? "\u4E88\u7D04\u65E5\u6642" : "\u9001\u4FE1\u65E5\u6642";
    const dateValue = isScheduled && scheduledAt ? formatDate(h.scheduledAt) : formatDate(h.createdAt);
    return `
    <strong>\u30BF\u30A4\u30C8\u30EB</strong>
    <div>${escapeHtml(h.title)}</div>
    <strong>${dateLabel}</strong>
    <div>${dateValue}</div>
    <strong>\u5171\u901A\u30C6\u30F3\u30D7\u30EC\u30FC\u30C8</strong>
    <pre>${body}</pre>
    <strong>\u793E\u54E1\u3054\u3068\u306E\u9001\u4FE1\u5185\u5BB9</strong>
    <table style="margin-top: 12px;">
      <thead><tr><th>\u6C0F\u540D</th><th>\u4F1A\u793E\u540D</th><th>\u30C1\u30E3\u30F3\u30CD\u30EB</th><th>\u7D50\u679C</th><th>\u5B9F\u969B\u306B\u9001\u3063\u305F\u672C\u6587</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
  }
  function escapeHtml(str) {
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function composeFinalBody(templateBody, personalMessage) {
    const pm = personalMessage == null ? void 0 : personalMessage.trim();
    return pm && pm.length > 0 ? `${templateBody}

${pm}` : templateBody;
  }
  function formatDate(dateStr) {
    const d = new Date(dateStr);
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  function pad2(n) {
    return n.toString().padStart(2, "0");
  }
  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3e3);
  }
  async function handleSend() {
    const titleError = document.getElementById("titleError");
    const sendError = document.getElementById("sendError");
    if (titleError) titleError.textContent = "";
    if (sendError) sendError.textContent = "";
    if (!titleValue.trim()) {
      if (titleError) titleError.textContent = "\u30BF\u30A4\u30C8\u30EB\u306F\u5FC5\u9808\u3067\u3059";
      return;
    }
    const selected = employees.filter((e) => e.checked);
    if (selected.length === 0) {
      if (sendError) sendError.textContent = "\u9001\u4FE1\u5BFE\u8C61\u30921\u4EF6\u4EE5\u4E0A\u9078\u629E\u3057\u3066\u304F\u3060\u3055\u3044";
      return;
    }
    const res = await fetch("/api/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        title: titleValue,
        templateBody: templateValue,
        targets: selected.map((e) => ({
          employeeId: e.employeeId,
          personalMessage: e.personalMessage
        }))
      })
    });
    if (!res.ok) {
      const data2 = await res.json();
      if (sendError) sendError.textContent = data2.error || "\u9001\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F";
      return;
    }
    const data = await res.json();
    sendResults = data.results || [];
    titleValue = "";
    employees = employees.map((e) => ({
      ...e,
      checked: false,
      personalMessage: ""
    }));
    await loadHistory();
    await loadScheduled();
    render();
  }
  async function handleSchedule() {
    var _a, _b;
    const titleError = document.getElementById("titleError");
    const sendError = document.getElementById("sendError");
    if (titleError) titleError.textContent = "";
    if (sendError) sendError.textContent = "";
    if (!titleValue.trim()) {
      if (titleError) titleError.textContent = "\u30BF\u30A4\u30C8\u30EB\u306F\u5FC5\u9808\u3067\u3059";
      return;
    }
    if (!scheduledDateTime) {
      if (sendError) sendError.textContent = "\u4E88\u7D04\u9001\u4FE1\u65E5\u6642\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044";
      return;
    }
    const selected = employees.filter((e) => e.checked);
    if (selected.length === 0) {
      if (sendError) sendError.textContent = "\u9001\u4FE1\u5BFE\u8C61\u30921\u4EF6\u4EE5\u4E0A\u9078\u629E\u3057\u3066\u304F\u3060\u3055\u3044";
      return;
    }
    const res = await fetch("/api/schedule", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        title: titleValue,
        templateBody: templateValue,
        targets: selected.map((e) => ({
          employeeId: e.employeeId,
          personalMessage: e.personalMessage
        })),
        scheduledAt: scheduledDateTime
      })
    });
    if (!res.ok) {
      const data2 = await res.json();
      if (sendError) sendError.textContent = data2.error || "\u4E88\u7D04\u9001\u4FE1\u306B\u5931\u6557\u3057\u307E\u3057\u305F";
      return;
    }
    const data = await res.json();
    titleValue = "";
    scheduledDateTime = "";
    employees = employees.map((e) => ({
      ...e,
      checked: false,
      personalMessage: ""
    }));
    justScheduledId = ((_a = data.scheduled) == null ? void 0 : _a.id) || null;
    highlightedRowId = ((_b = data.scheduled) == null ? void 0 : _b.id) || null;
    await loadScheduled();
    render();
    showToast("\u4E88\u7D04\u9001\u4FE1\u304C\u5B8C\u4E86\u3057\u307E\u3057\u305F");
  }
  async function openScheduleEditModal(id) {
    var _a;
    const scheduled = scheduledBroadcasts.find((s) => s.id === id);
    if (!scheduled) return;
    const editTitle = scheduled.title;
    const editTemplate = scheduled.templateBody;
    const editScheduled = new Date(scheduled.scheduledAt).toISOString().slice(0, 16);
    const editEmployees = employees.map((e) => {
      var _a2, _b;
      const msg = (_a2 = scheduled.messages) == null ? void 0 : _a2.find((m) => m.employeeId === e.employeeId);
      return {
        ...e,
        checked: !!msg,
        personalMessage: msg ? ((_b = msg.finalMessageBody) == null ? void 0 : _b.replace(scheduled.templateBody, "").trim()) || "" : ""
      };
    });
    const modalBody = document.getElementById("scheduleModalBody");
    if (modalBody) {
      const employeeRows = editEmployees.map(
        (e, idx) => `
        <tr>
          <td><input type="checkbox" data-edit-check="${idx}" ${e.checked ? "checked" : ""}></td>
          <td>${e.employeeName}</td>
          <td>${e.companyName}</td>
          <td>${e.channelDisplayName || ""}</td>
          <td><textarea data-edit-msg="${idx}" rows="2">${escapeHtml(e.personalMessage)}</textarea></td>
        </tr>
      `
      ).join("");
      modalBody.innerHTML = `
      <div class="section">
        <label>\u4E00\u6589\u9001\u4FE1\u30BF\u30A4\u30C8\u30EB</label>
        <input id="editTitleInput" type="text" value="${escapeHtml(editTitle)}" />
        <div class="error" id="editTitleError"></div>
      </div>
      <div class="section">
        <label>\u30E1\u30C3\u30BB\u30FC\u30B8\u30C6\u30F3\u30D7\u30EC\u30FC\u30C8\uFF08\u7DE8\u96C6\u53EF\u30FB\u5168\u54E1\u5171\u901A\uFF09</label>
        <textarea id="editTemplateInput" rows="5">${escapeHtml(editTemplate)}</textarea>
      </div>
      <div class="section">
        <label>\u4E88\u7D04\u9001\u4FE1\u65E5\u6642</label>
        <input id="editScheduledDateTimeInput" type="datetime-local" value="${editScheduled}" />
        <div class="error" id="editScheduledError"></div>
      </div>
      <div class="section">
        <label>\u793E\u54E1\u4E00\u89A7</label>
        <table style="margin-top: 12px;">
          <thead>
            <tr>
              <th>\u9001\u4FE1\u5BFE\u8C61</th>
              <th>\u6C0F\u540D</th>
              <th>\u4F1A\u793E\u540D</th>
              <th>\u30C1\u30E3\u30F3\u30CD\u30EB\u540D</th>
              <th>\u500B\u5225\u30E1\u30C3\u30BB\u30FC\u30B8</th>
            </tr>
          </thead>
          <tbody>
            ${employeeRows}
          </tbody>
        </table>
      </div>
      <div class="button-group" style="margin-top: 24px;">
        <button id="updateScheduleBtn" class="btn-primary">\u66F4\u65B0</button>
      </div>
      <div class="error" id="updateScheduleError"></div>
    `;
      let editTitleValue = editTitle;
      let editTemplateValue = editTemplate;
      let editScheduledValue = editScheduled;
      const editEmployeesState = [...editEmployees];
      document.getElementById("editTitleInput").addEventListener("input", (e) => {
        editTitleValue = e.target.value;
      });
      document.getElementById("editTemplateInput").addEventListener("input", (e) => {
        editTemplateValue = e.target.value;
      });
      document.getElementById("editScheduledDateTimeInput").addEventListener("input", (e) => {
        editScheduledValue = e.target.value;
      });
      document.querySelectorAll("#scheduleModalBody input[data-edit-check]").forEach((el) => {
        el.addEventListener("change", (e) => {
          const idx = Number(e.target.getAttribute("data-edit-check"));
          const checked = e.target.checked;
          editEmployeesState[idx].checked = checked;
          if (!checked) {
            editEmployeesState[idx].personalMessage = "";
            document.querySelector(`textarea[data-edit-msg="${idx}"]`).value = "";
          }
        });
      });
      document.querySelectorAll("#scheduleModalBody textarea[data-edit-msg]").forEach((el) => {
        el.addEventListener("input", (e) => {
          const idx = Number(e.target.getAttribute("data-edit-msg"));
          const value = e.target.value;
          editEmployeesState[idx].personalMessage = value;
          if (value.trim().length > 0) {
            editEmployeesState[idx].checked = true;
            document.querySelector(`input[data-edit-check="${idx}"]`).checked = true;
          }
        });
      });
      (_a = document.getElementById("updateScheduleBtn")) == null ? void 0 : _a.addEventListener("click", async () => {
        await updateSchedule(id, editTitleValue, editTemplateValue, editScheduledValue, editEmployeesState);
      });
    }
    const modal = document.getElementById("scheduleEditModal");
    if (modal) {
      modal.classList.add("active");
    }
  }
  async function updateSchedule(id, editTitle, editTemplate, editScheduled, editEmployeesState) {
    const titleError = document.getElementById("editTitleError");
    const scheduledError = document.getElementById("editScheduledError");
    const updateError = document.getElementById("updateScheduleError");
    if (titleError) titleError.textContent = "";
    if (scheduledError) scheduledError.textContent = "";
    if (updateError) updateError.textContent = "";
    if (!(editTitle == null ? void 0 : editTitle.trim())) {
      if (titleError) titleError.textContent = "\u30BF\u30A4\u30C8\u30EB\u306F\u5FC5\u9808\u3067\u3059";
      return;
    }
    if (!editScheduled) {
      if (scheduledError) scheduledError.textContent = "\u4E88\u7D04\u9001\u4FE1\u65E5\u6642\u3092\u6307\u5B9A\u3057\u3066\u304F\u3060\u3055\u3044";
      return;
    }
    const selected = editEmployeesState.filter((e) => e.checked);
    if (selected.length === 0) {
      if (updateError) updateError.textContent = "\u9001\u4FE1\u5BFE\u8C61\u30921\u4EF6\u4EE5\u4E0A\u9078\u629E\u3057\u3066\u304F\u3060\u3055\u3044";
      return;
    }
    const res = await fetch(`/api/schedule/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        title: editTitle,
        templateBody: editTemplate,
        targets: selected.map((e) => ({
          employeeId: e.employeeId,
          personalMessage: e.personalMessage
        })),
        scheduledAt: editScheduled
      })
    });
    if (!res.ok) {
      const data = await res.json();
      if (updateError) updateError.textContent = data.error || "\u66F4\u65B0\u306B\u5931\u6557\u3057\u307E\u3057\u305F";
      return;
    }
    await loadScheduled();
    const modal = document.getElementById("scheduleEditModal");
    if (modal) {
      modal.classList.remove("active");
    }
    justScheduledId = id;
    render();
    showToast("\u4E88\u7D04\u9001\u4FE1\u3092\u66F4\u65B0\u3057\u307E\u3057\u305F");
  }
  async function deleteSchedule(id) {
    const res = await fetch(`/api/schedule/${id}`, {
      method: "DELETE",
      credentials: "include"
    });
    if (!res.ok) {
      const data2 = await res.json();
      alert(data2.error || "\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F");
      return;
    }
    const data = await res.json();
    await loadScheduled();
    await loadHistory();
    render();
    if (data.warnings && data.warnings.length > 0) {
      const warningMsg = data.warnings.join("\n");
      alert(`\u524A\u9664\u306F\u5B8C\u4E86\u3057\u307E\u3057\u305F\u304C\u3001\u4E00\u90E8\u306ESlack\u30E1\u30C3\u30BB\u30FC\u30B8\u306E\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F:

${warningMsg}`);
    } else {
      showToast("\u524A\u9664\u3057\u307E\u3057\u305F");
    }
  }
  async function deleteHistory(id) {
    const res = await fetch(`/api/history/${id}`, {
      method: "DELETE",
      credentials: "include"
    });
    if (!res.ok) {
      const data = await res.json();
      alert(data.error || "\u524A\u9664\u306B\u5931\u6557\u3057\u307E\u3057\u305F");
      return;
    }
    await loadHistory();
    await loadScheduled();
    render();
    showToast("\u524A\u9664\u3057\u307E\u3057\u305F");
  }
  function render() {
    if (loggedIn) {
      renderMain();
    } else {
      renderLogin();
    }
  }
  checkSession();
})();
