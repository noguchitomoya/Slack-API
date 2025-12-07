"use strict";
const DEFAULT_TEMPLATE = `お疲れ様です。

本日は1on1の時間を設けさせていただきます。
よろしくお願いいたします。`;
let loggedIn = false;
let employees = [];
let titleValue = "";
let templateValue = DEFAULT_TEMPLATE;
let sendResults = [];
let previewVisible = false;
let history = [];
let scheduledBroadcasts = [];
let errorMessage = "";
let scheduledDateTime = "";
let justScheduledId = null;
let highlightedRowId = null;
const app = document.getElementById("app");
async function checkSession() {
    const res = await fetch("/api/session", { credentials: "include" });
    const data = await res.json();
    loggedIn = data.loggedIn;
    if (loggedIn) {
        await loadEmployees();
        await loadHistory();
        await loadScheduled();
        render();
    }
    else {
        renderLogin();
    }
}
function renderLogin() {
    if (!app)
        return;
    app.innerHTML = `
    <div class="login-card">
      <h2>Slack 一斉送信ツール</h2>
      <div class="login-desc">パスワードを入力してログインしてください</div>
      <input type="password" id="passwordInput" placeholder="パスワード" />
      <button id="loginBtn">ログイン</button>
      <div class="error" id="loginError"></div>
    </div>
  `;
    const handleLogin = async () => {
        const passwordInput = document.getElementById("passwordInput");
        const password = passwordInput?.value;
        const errDiv = document.getElementById("loginError");
        const loginBtn = document.getElementById("loginBtn");
        if (errDiv)
            errDiv.textContent = "";
        if (!password) {
            if (errDiv)
                errDiv.textContent = "パスワードを入力してください";
            return;
        }
        // ログインボタンを無効化
        if (loginBtn) {
            loginBtn.disabled = true;
            loginBtn.textContent = "ログイン中...";
        }
        try {
            const res = await fetch("/api/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "include",
                body: JSON.stringify({ password }),
            });
            const data = await res.json();
            if (res.ok) {
                // ログイン成功
                loggedIn = true;
                try {
                    await loadEmployees();
                    await loadHistory();
                    await loadScheduled();
                    // パスワード入力欄をクリア
                    if (passwordInput)
                        passwordInput.value = "";
                    // メイン画面を表示
                    render();
                }
                catch (loadErr) {
                    console.error("Failed to load data:", loadErr);
                    if (errDiv)
                        errDiv.textContent = "データの読み込みに失敗しました。ページをリロードしてください。";
                    if (loginBtn) {
                        loginBtn.disabled = false;
                        loginBtn.textContent = "ログイン";
                    }
                    loggedIn = false;
                }
            }
            else {
                if (errDiv)
                    errDiv.textContent = data.error || "ログインに失敗しました";
                if (loginBtn) {
                    loginBtn.disabled = false;
                    loginBtn.textContent = "ログイン";
                }
            }
        }
        catch (err) {
            console.error("Login error:", err);
            if (errDiv)
                errDiv.textContent = "ログインに失敗しました。サーバーに接続できません。";
            if (loginBtn) {
                loginBtn.disabled = false;
                loginBtn.textContent = "ログイン";
            }
        }
    };
    document.getElementById("loginBtn")?.addEventListener("click", handleLogin);
    document.getElementById("passwordInput")?.addEventListener("keypress", (e) => {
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
        personalMessage: "",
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
    if (!app)
        return;
    const header = `
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; padding-bottom: 16px; border-bottom: 1px solid #e5e7eb;">
      <h1 style="margin: 0; font-size: 24px; font-weight: 700; color: #1d1d1f;">Slack 一斉送信ツール</h1>
      <button id="logoutBtn" class="btn-secondary" style="height: 36px; padding: 0 16px; font-size: 13px;">ログアウト</button>
    </div>
  `;
    const employeeRows = employees
        .map((e, idx) => `
      <tr>
        <td><input type="checkbox" data-check="${idx}" ${e.checked ? "checked" : ""}></td>
        <td>${e.employeeName}</td>
        <td>${e.companyName}</td>
        <td>${e.channelDisplayName || ""}</td>
        <td><textarea data-msg="${idx}" rows="2">${escapeHtml(e.personalMessage)}</textarea></td>
      </tr>
    `)
        .join("");
    const previewBlock = previewVisible
        ? `<div class="card">
        <h3>プレビュー</h3>
        ${employees
            .filter((e) => e.checked)
            .map((e) => `
              <div class="preview-item">
                <div class="preview-item-title">▼ ${e.employeeName} さんへの送信内容プレビュー</div>
                <div style="font-size: 12px; color: #6B7280; margin-bottom: 8px;">※個別メッセージは共通テンプレートの末尾に追加されます</div>
                <pre>${escapeHtml(`<@${e.slackUserId}>\n\n${composeFinalBody(templateValue, e.personalMessage)}`)}</pre>
              </div>
            `)
            .join("") || "<div class='muted'>チェックされた社員がいません</div>"}
      </div>`
        : "";
    const resultsTable = sendResults.length === 0
        ? ""
        : `<div class="card">
          <h3>今回の送信結果</h3>
          <table class="results-table">
            <thead><tr><th>氏名</th><th>チャンネル</th><th>結果</th><th>エラー</th></tr></thead>
            <tbody>
              ${sendResults
            .map((r) => `
                <tr>
                  <td>${r.employeeName}</td>
                  <td style="font-size: 12px; color: #6e6e73;">${r.slackChannelId}</td>
                  <td><span style="color: ${r.success ? "#0a0" : "#d73527"}; font-weight: 600;">${r.success ? "送信済み" : "失敗"}</span></td>
                  <td style="color: #d73527; font-size: 13px;">${r.errorMessage || ""}</td>
                </tr>`)
            .join("")}
            </tbody>
          </table>
        </div>`;
    const historyBlock = renderUnifiedHistory();
    app.innerHTML = `
    ${header}
    <div class="card">
      <h2>一斉送信設定</h2>
      <div class="card-desc">送信タイトルと共通メッセージテンプレートを設定してください</div>

      <div class="step-guide">
        <div class="step-guide-title">操作手順</div>
        <div class="step-list">
          <div class="step-item">
            <span class="step-number">1</span>
            <span>タイトルとテンプレートを入力</span>
          </div>
          <div class="step-item">
            <span class="step-number">2</span>
            <span>送信対象社員を選択</span>
          </div>
          <div class="step-item">
            <span class="step-number">3</span>
            <span>予約日時を設定（任意）</span>
          </div>
          <div class="step-item">
            <span class="step-number">4</span>
            <span>送信ボタンを押す</span>
          </div>
        </div>
      </div>

      <div class="section">
        <label>一斉送信タイトル</label>
        <input id="titleInput" type="text" value="${escapeHtml(titleValue)}" placeholder="例）2025年2月 月次1on1アナウンス" />
        <div class="error" id="titleError"></div>
      </div>
      <div class="section">
        <label>メッセージテンプレート（編集可・全員共通）</label>
        <textarea id="templateInput" rows="5">${escapeHtml(templateValue)}</textarea>
      </div>

      <div class="schedule-section">
        <div class="schedule-section-title">予約送信（任意）</div>
        <div class="schedule-section-desc">日時を指定すると、その時刻に自動で送信されます。指定しない場合は即座に送信されます。</div>
        <label>予約送信日時</label>
        <input id="scheduledDateTimeInput" type="datetime-local" value="${scheduledDateTime}" />
        <div class="muted" style="margin-top: 6px; font-size: 12px;">🕒 未来の日時を指定してください</div>
        ${scheduledDateTime ? `<div class="warning-message">※日付を選択しただけでは予約は確定しません。『予約送信』ボタンを押すことで予約が完了します。</div>` : ""}
      </div>

      <div class="button-group" style="margin-top: 24px;">
        <button id="checkAllBtn" class="btn-secondary">全員にチェック</button>
        <button id="uncheckAllBtn" class="btn-secondary">全員のチェックを外す</button>
      </div>
    </div>

    <div class="card">
      <h3>社員一覧</h3>
      <div class="card-desc">送信対象を選択し、必要に応じて個別メッセージを入力してください。個別メッセージは共通テンプレートの末尾に追加されます。</div>
      <table>
        <thead>
          <tr>
            <th>送信対象</th>
            <th>氏名</th>
            <th>会社名</th>
            <th>チャンネル名</th>
            <th>個別メッセージ<span style="font-size: 11px; font-weight: 400; color: #6B7280; margin-left: 4px;">（末尾に追加）</span></th>
          </tr>
        </thead>
        <tbody>
          ${employeeRows}
        </tbody>
      </table>

      <div class="send-method-section">
        <div class="send-method-title">送信方法</div>
        ${scheduledDateTime ? `<div class="warning-message" style="margin-bottom: 12px;">日時が指定されているため、予約送信として登録されます。</div>` : ""}
        <div class="button-group" style="margin-top: 12px;">
          <button id="previewBtn" class="btn-secondary">プレビュー</button>
          <button id="sendBtn" class="${scheduledDateTime ? "btn-schedule" : "btn-primary"}">${scheduledDateTime ? "予約送信" : "一括送信"}</button>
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
        }, 3000);
    }
    if (highlightedRowId) {
        setTimeout(() => {
            highlightedRowId = null;
        }, 2000);
    }
    // 予約送信を履歴形式に変換
    const scheduledHistory = (scheduledBroadcasts || []).map((s) => ({
        id: s.id,
        type: "scheduled",
        title: s.title,
        date: s.scheduledAt,
        createdAt: s.createdAt,
        messages: s.messages,
        templateBody: s.templateBody,
        isFuture: new Date(s.scheduledAt) > new Date(),
    }));
    // 通常送信を履歴形式に変換
    const normalHistory = (history || []).map((h, idx) => ({
        id: h.id,
        type: "normal",
        title: h.title,
        date: h.createdAt,
        createdAt: h.createdAt,
        messages: h.messages,
        templateBody: h.templateBody,
        historyIndex: idx,
    }));
    // 統合して日時でソート（新しい順）
    const unifiedHistory = [...scheduledHistory, ...normalHistory].sort((a, b) => {
        const dateA = new Date(a.date).getTime();
        const dateB = new Date(b.date).getTime();
        return dateB - dateA; // 降順（新しい順）
    });
    if (unifiedHistory.length === 0) {
        return `<div class="card scheduled-card">
      <h3>送信履歴・予約一覧</h3>
      <div class="card-desc">送信履歴と予約送信の一覧です</div>
      <div class="muted">履歴・予約はありません</div>
    </div>`;
    }
    const futureCount = scheduledHistory.filter((s) => s.isFuture).length;
    return `
    <div class="card scheduled-card ${highlightClass}">
      <h3>送信履歴・予約一覧<span style="font-size: 14px; font-weight: 400; color: #6e6e73; margin-left: 8px;">予約${futureCount}件</span></h3>
      <div class="card-desc">送信履歴と予約送信の一覧です。未来の予約のみ編集・削除が可能です。行をクリックすると詳細が表示されます</div>
      <table>
        <thead><tr><th>送信日時</th><th>タイトル</th><th>種類</th><th>件数</th><th>状態</th><th>操作</th></tr></thead>
        <tbody>
          ${unifiedHistory
        .map((item) => {
        const rowHighlightClass = highlightedRowId === item.id ? "row-highlight" : "";
        const isScheduled = item.type === "scheduled";
        const isFuture = isScheduled && item.isFuture;
        let statusBadge = "";
        let statusIcon = "";
        if (isScheduled) {
            if (isFuture) {
                statusBadge = '<span class="status-badge status-scheduled">予約済み</span>';
                statusIcon = '<span class="status-icon">🕒</span>';
            }
            else {
                statusBadge = '<span class="status-badge status-sent">送信済み</span>';
                statusIcon = '<span class="status-icon">✔</span>';
            }
        }
        else {
            statusBadge = '<span class="status-badge status-sent">送信済み</span>';
            statusIcon = '<span class="status-icon">✔</span>';
        }
        const typeTag = isScheduled
            ? '<span class="status-badge" style="background-color: #e8f0fe; color: #1a73e8;">予約送信</span>'
            : '<span class="status-badge" style="background-color: #f1f3f4; color: #5f6368;">通常送信</span>';
        // 送信日時の表示を強調（予約送信の場合は特に強調）
        const dateDisplay = isScheduled && isFuture
            ? `<div class="scheduled-datetime"><span class="datetime-icon">🕒</span><span class="datetime-text">${formatDate(item.date)}</span></div>`
            : `<div class="normal-datetime">${formatDate(item.date)}</div>`;
        return `
                <tr class="${rowHighlightClass} ${isScheduled ? '' : 'history-row'}"
                    data-type="${item.type}"
                    ${isScheduled ? `data-schedule-id="${item.id}"` : `data-history="${item.historyIndex}"`}>
                  <td>${dateDisplay}</td>
                  <td>${escapeHtml(item.title)}</td>
                  <td>${typeTag}</td>
                  <td>${item.messages?.length || 0}件</td>
                  <td>
                    ${statusBadge}
                    ${statusIcon}
                  </td>
                  <td>
                    <div class="action-buttons">
                      ${isScheduled && isFuture ? `
                        <button class="btn-edit" data-edit-schedule="${item.id}">
                          <span class="btn-icon">✏️</span>
                          <span>編集</span>
                        </button>
                        <button class="btn-delete" data-delete-schedule="${item.id}">
                          <span class="btn-icon">🗑️</span>
                          <span>メッセージ削除</span>
                        </button>
                      ` : `
                        <button class="btn-delete" data-delete-history="${isScheduled ? item.id : item.id}" data-history-type="${item.type}">
                          <span class="btn-icon">🗑️</span>
                          <span>メッセージ削除</span>
                        </button>
                      `}
                    </div>
                  </td>
                </tr>
              `;
    })
        .join("")}
        </tbody>
      </table>
    </div>
    <div class="modal-overlay" id="historyModal">
      <div class="modal-content">
        <div class="modal-header">
          <h3>送信履歴の詳細</h3>
          <button class="modal-close" id="modalClose">&times;</button>
        </div>
        <div class="modal-body" id="modalBody"></div>
      </div>
    </div>
    <div class="modal-overlay" id="scheduleEditModal">
      <div class="modal-content">
        <div class="modal-header">
          <h3>予約送信の編集</h3>
          <button class="modal-close" id="scheduleModalClose">&times;</button>
        </div>
        <div class="modal-body" id="scheduleModalBody"></div>
      </div>
    </div>
  `;
}
async function handleLogout() {
    if (!confirm("ログアウトしますか？")) {
        return;
    }
    try {
        const res = await fetch("/api/logout", {
            method: "POST",
            credentials: "include",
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
        }
        else {
            alert("ログアウトに失敗しました");
        }
    }
    catch (err) {
        console.error("Logout error:", err);
        alert("ログアウトに失敗しました");
    }
}
function bindMainEvents() {
    document.getElementById("logoutBtn")?.addEventListener("click", handleLogout);
    document.getElementById("titleInput").addEventListener("input", (e) => {
        titleValue = e.target.value;
    });
    document.getElementById("templateInput").addEventListener("input", (e) => {
        templateValue = e.target.value;
    });
    document.getElementById("scheduledDateTimeInput")?.addEventListener("input", (e) => {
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
            // 状態を更新
            employees[idx].personalMessage = value;
            if (value.trim().length > 0) {
                employees[idx].checked = true;
                const checkbox = document.querySelector(`input[data-check="${idx}"]`);
                if (checkbox) {
                    checkbox.checked = true;
                }
            }
            // カーソル位置を保持（render()を呼ばない）
            setTimeout(() => {
                const currentTextarea = document.querySelector(`textarea[data-msg="${idx}"]`);
                if (currentTextarea && currentTextarea === textarea) {
                    currentTextarea.setSelectionRange(cursorPosition, cursorPosition);
                }
            }, 0);
        });
    });
    document.getElementById("checkAllBtn")?.addEventListener("click", () => {
        employees = employees.map((e) => ({ ...e, checked: true }));
        render();
    });
    document.getElementById("uncheckAllBtn")?.addEventListener("click", () => {
        employees = employees.map((e) => ({ ...e, checked: false, personalMessage: "" }));
        render();
    });
    document.getElementById("previewBtn")?.addEventListener("click", () => {
        previewVisible = true;
        render();
    });
    document.getElementById("sendBtn")?.addEventListener("click", async () => {
        if (scheduledDateTime) {
            await handleSchedule();
        }
        else {
            await handleSend();
        }
    });
    // 予約送信の編集・削除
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
            if (confirm("この予約送信を削除しますか？")) {
                await deleteSchedule(id);
            }
        });
    });
    document.querySelectorAll("[data-delete-history]").forEach((btn) => {
        btn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const id = Number(btn.getAttribute("data-delete-history"));
            const type = btn.getAttribute("data-history-type");
            if (confirm("この送信履歴を削除しますか？")) {
                if (type === "scheduled") {
                    await deleteSchedule(id);
                }
                else {
                    await deleteHistory(id);
                }
            }
        });
    });
    document.getElementById("scheduleModalClose")?.addEventListener("click", () => {
        const modal = document.getElementById("scheduleEditModal");
        if (modal) {
            modal.classList.remove("active");
        }
    });
    document.getElementById("scheduleEditModal")?.addEventListener("click", (e) => {
        if (e.target && e.target.id === "scheduleEditModal") {
            const modal = document.getElementById("scheduleEditModal");
            if (modal) {
                modal.classList.remove("active");
            }
        }
    });
    document.querySelectorAll(".history-row, tr[data-type]").forEach((row) => {
        row.addEventListener("click", (e) => {
            // 操作ボタンのクリックは無視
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
            }
            else if (type === "scheduled") {
                const id = Number(row.getAttribute("data-schedule-id"));
                const scheduled = scheduledBroadcasts.find((s) => s.id === id);
                if (scheduled) {
                    const modal = document.getElementById("historyModal");
                    const modalBody = document.getElementById("modalBody");
                    if (modal && modalBody) {
                        // 予約送信用の詳細表示（createdAtの代わりにscheduledAtを使用）
                        const detail = renderHistoryDetail({
                            ...scheduled,
                            type: "scheduled",
                            createdAt: scheduled.scheduledAt,
                        });
                        modalBody.innerHTML = `<div class="history-detail">${detail}</div>`;
                        modal.classList.add("active");
                    }
                }
            }
        });
    });
    document.getElementById("modalClose")?.addEventListener("click", () => {
        const modal = document.getElementById("historyModal");
        if (modal) {
            modal.classList.remove("active");
        }
    });
    document.getElementById("historyModal")?.addEventListener("click", (e) => {
        if (e.target && e.target.id === "historyModal") {
            const modal = document.getElementById("historyModal");
            if (modal) {
                modal.classList.remove("active");
            }
        }
    });
}
function renderHistoryDetail(h) {
    const body = escapeHtml(h.templateBody || "");
    const isScheduled = h.type === "scheduled";
    const scheduledAt = h.scheduledAt ? new Date(h.scheduledAt) : null;
    const isFuture = scheduledAt && scheduledAt > new Date();
    const rows = h.messages
        ?.map((m) => {
        let statusText = "";
        let statusColor = "";
        if (isScheduled) {
            // 予約送信の場合
            if (isFuture) {
                statusText = "予約済み";
                statusColor = "#1a73e8";
            }
            else {
                // 送信済みの場合
                // slackMessageTsがあれば確実に送信済み
                // slackMessageTsがなくてもslackScheduledMessageIdがあれば、予約は作成されているので送信済みとみなす
                if (m.slackMessageTs || m.slackScheduledMessageId) {
                    statusText = "送信済み";
                    statusColor = "#0a0";
                }
                else {
                    // どちらもない場合は予約作成に失敗した可能性
                    statusText = "未送信";
                    statusColor = "#d73527";
                }
            }
        }
        else {
            // 通常送信の場合
            statusText = m.success ? "送信済み" : "失敗";
            statusColor = m.success ? "#0a0" : "#d73527";
        }
        return `
        <tr>
          <td>${escapeHtml(m.employeeName)}</td>
          <td>${escapeHtml(m.companyName)}</td>
          <td style="font-size: 12px; color: #6e6e73;">${escapeHtml(m.slackChannelId)}</td>
          <td><span style="color: ${statusColor}; font-weight: 600;">${statusText}</span></td>
          <td><pre>${escapeHtml(`<@${m.slackUserId}>\n\n${m.finalMessageBody}`)}</pre></td>
        </tr>
      `;
    })
        .join("") || "";
    const dateLabel = isScheduled ? "予約日時" : "送信日時";
    const dateValue = isScheduled && scheduledAt ? formatDate(h.scheduledAt) : formatDate(h.createdAt);
    return `
    <strong>タイトル</strong>
    <div>${escapeHtml(h.title)}</div>
    <strong>${dateLabel}</strong>
    <div>${dateValue}</div>
    <strong>共通テンプレート</strong>
    <pre>${body}</pre>
    <strong>社員ごとの送信内容</strong>
    <table style="margin-top: 12px;">
      <thead><tr><th>氏名</th><th>会社名</th><th>チャンネル</th><th>結果</th><th>実際に送った本文</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}
function escapeHtml(str) {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
function composeFinalBody(templateBody, personalMessage) {
    const pm = personalMessage?.trim();
    return pm && pm.length > 0 ? `${templateBody}\n\n${pm}` : templateBody;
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
    }, 3000);
}
async function handleSend() {
    const titleError = document.getElementById("titleError");
    const sendError = document.getElementById("sendError");
    if (titleError)
        titleError.textContent = "";
    if (sendError)
        sendError.textContent = "";
    if (!titleValue.trim()) {
        if (titleError)
            titleError.textContent = "タイトルは必須です";
        return;
    }
    const selected = employees.filter((e) => e.checked);
    if (selected.length === 0) {
        if (sendError)
            sendError.textContent = "送信対象を1件以上選択してください";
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
                personalMessage: e.personalMessage,
            })),
        }),
    });
    if (!res.ok) {
        const data = await res.json();
        if (sendError)
            sendError.textContent = data.error || "送信に失敗しました";
        return;
    }
    const data = await res.json();
    sendResults = data.results || [];
    // タイトルと個別メッセージをクリア
    titleValue = "";
    employees = employees.map((e) => ({
        ...e,
        checked: false,
        personalMessage: "",
    }));
    await loadHistory();
    await loadScheduled();
    render();
}
async function handleSchedule() {
    const titleError = document.getElementById("titleError");
    const sendError = document.getElementById("sendError");
    if (titleError)
        titleError.textContent = "";
    if (sendError)
        sendError.textContent = "";
    if (!titleValue.trim()) {
        if (titleError)
            titleError.textContent = "タイトルは必須です";
        return;
    }
    if (!scheduledDateTime) {
        if (sendError)
            sendError.textContent = "予約送信日時を指定してください";
        return;
    }
    const selected = employees.filter((e) => e.checked);
    if (selected.length === 0) {
        if (sendError)
            sendError.textContent = "送信対象を1件以上選択してください";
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
                personalMessage: e.personalMessage,
            })),
            scheduledAt: scheduledDateTime,
        }),
    });
    if (!res.ok) {
        const data = await res.json();
        if (sendError)
            sendError.textContent = data.error || "予約送信に失敗しました";
        return;
    }
    const data = await res.json();
    // タイトルと個別メッセージをクリア
    titleValue = "";
    scheduledDateTime = "";
    employees = employees.map((e) => ({
        ...e,
        checked: false,
        personalMessage: "",
    }));
    justScheduledId = data.scheduled?.id || null;
    highlightedRowId = data.scheduled?.id || null;
    await loadScheduled();
    render();
    showToast("予約送信が完了しました");
}
async function openScheduleEditModal(id) {
    const scheduled = scheduledBroadcasts.find((s) => s.id === id);
    if (!scheduled)
        return;
    const editTitle = scheduled.title;
    const editTemplate = scheduled.templateBody;
    const editScheduled = new Date(scheduled.scheduledAt).toISOString().slice(0, 16);
    // 社員の状態を復元
    const editEmployees = employees.map((e) => {
        const msg = scheduled.messages?.find((m) => m.employeeId === e.employeeId);
        return {
            ...e,
            checked: !!msg,
            personalMessage: msg ? (msg.finalMessageBody?.replace(scheduled.templateBody, "").trim() || "") : "",
        };
    });
    const modalBody = document.getElementById("scheduleModalBody");
    if (modalBody) {
        const employeeRows = editEmployees
            .map((e, idx) => `
        <tr>
          <td><input type="checkbox" data-edit-check="${idx}" ${e.checked ? "checked" : ""}></td>
          <td>${e.employeeName}</td>
          <td>${e.companyName}</td>
          <td>${e.channelDisplayName || ""}</td>
          <td><textarea data-edit-msg="${idx}" rows="2">${escapeHtml(e.personalMessage)}</textarea></td>
        </tr>
      `)
            .join("");
        modalBody.innerHTML = `
      <div class="section">
        <label>一斉送信タイトル</label>
        <input id="editTitleInput" type="text" value="${escapeHtml(editTitle)}" />
        <div class="error" id="editTitleError"></div>
      </div>
      <div class="section">
        <label>メッセージテンプレート（編集可・全員共通）</label>
        <textarea id="editTemplateInput" rows="5">${escapeHtml(editTemplate)}</textarea>
      </div>
      <div class="section">
        <label>予約送信日時</label>
        <input id="editScheduledDateTimeInput" type="datetime-local" value="${editScheduled}" />
        <div class="error" id="editScheduledError"></div>
      </div>
      <div class="section">
        <label>社員一覧</label>
        <table style="margin-top: 12px;">
          <thead>
            <tr>
              <th>送信対象</th>
              <th>氏名</th>
              <th>会社名</th>
              <th>チャンネル名</th>
              <th>個別メッセージ</th>
            </tr>
          </thead>
          <tbody>
            ${employeeRows}
          </tbody>
        </table>
      </div>
      <div class="button-group" style="margin-top: 24px;">
        <button id="updateScheduleBtn" class="btn-primary">更新</button>
      </div>
      <div class="error" id="updateScheduleError"></div>
    `;
        let editTitleValue = editTitle;
        let editTemplateValue = editTemplate;
        let editScheduledValue = editScheduled;
        const editEmployeesState = [...editEmployees];
        // イベントリスナーを設定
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
        document.getElementById("updateScheduleBtn")?.addEventListener("click", async () => {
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
    if (titleError)
        titleError.textContent = "";
    if (scheduledError)
        scheduledError.textContent = "";
    if (updateError)
        updateError.textContent = "";
    if (!editTitle?.trim()) {
        if (titleError)
            titleError.textContent = "タイトルは必須です";
        return;
    }
    if (!editScheduled) {
        if (scheduledError)
            scheduledError.textContent = "予約送信日時を指定してください";
        return;
    }
    const selected = editEmployeesState.filter((e) => e.checked);
    if (selected.length === 0) {
        if (updateError)
            updateError.textContent = "送信対象を1件以上選択してください";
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
                personalMessage: e.personalMessage,
            })),
            scheduledAt: editScheduled,
        }),
    });
    if (!res.ok) {
        const data = await res.json();
        if (updateError)
            updateError.textContent = data.error || "更新に失敗しました";
        return;
    }
    await loadScheduled();
    const modal = document.getElementById("scheduleEditModal");
    if (modal) {
        modal.classList.remove("active");
    }
    justScheduledId = id;
    render();
    showToast("予約送信を更新しました");
}
async function deleteSchedule(id) {
    const res = await fetch(`/api/schedule/${id}`, {
        method: "DELETE",
        credentials: "include",
    });
    if (!res.ok) {
        const data = await res.json();
        alert(data.error || "削除に失敗しました");
        return;
    }
    const data = await res.json();
    await loadScheduled();
    await loadHistory();
    render();
    if (data.warnings && data.warnings.length > 0) {
        // 警告がある場合は警告を表示
        const warningMsg = data.warnings.join("\n");
        alert(`削除は完了しましたが、一部のSlackメッセージの削除に失敗しました:\n\n${warningMsg}`);
    }
    else {
        showToast("削除しました");
    }
}
async function deleteHistory(id) {
    const res = await fetch(`/api/history/${id}`, {
        method: "DELETE",
        credentials: "include",
    });
    if (!res.ok) {
        const data = await res.json();
        alert(data.error || "削除に失敗しました");
        return;
    }
    await loadHistory();
    await loadScheduled();
    render();
    showToast("削除しました");
}
function render() {
    if (loggedIn) {
        renderMain();
    }
    else {
        renderLogin();
    }
}
checkSession();
