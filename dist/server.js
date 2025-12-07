"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const express_session_1 = __importDefault(require("express-session"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const dotenv_1 = __importDefault(require("dotenv"));
const client_1 = require("@prisma/client");
const undici_1 = require("undici");
dotenv_1.default.config();
const app = (0, express_1.default)();
const prisma = new client_1.PrismaClient();
const PORT = process.env.PORT || 3000;
const HR_APP_PASSWORD = process.env.HR_APP_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET || "change_me";
const SLACK_BOT_TOKEN = process.env.SLACK_BOT_TOKEN;
if (!HR_APP_PASSWORD) {
    console.error("HR_APP_PASSWORD is not set.");
}
if (!SLACK_BOT_TOKEN) {
    console.error("SLACK_BOT_TOKEN is not set.");
}
app.use(express_1.default.json());
app.use((0, express_session_1.default)({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 8 }, // 8 hours
}));
const employees = loadEmployees();
function loadEmployees() {
    const filePath = path_1.default.join(__dirname, "..", "employees.json");
    const raw = fs_1.default.readFileSync(filePath, "utf-8");
    const list = JSON.parse(raw);
    return list.map((e) => ({
        ...e,
        channelDisplayName: e.channelDisplayName || `${e.companyName}_${e.employeeName}`,
    }));
}
function ensureAuth(req, res, next) {
    if (req.session.loggedIn) {
        next();
    }
    else {
        res.status(401).json({ error: "Unauthorized" });
    }
}
app.post("/api/login", (req, res) => {
    const { password } = req.body;
    if (!HR_APP_PASSWORD) {
        return res.status(500).json({ error: "Server not configured" });
    }
    if (password === HR_APP_PASSWORD) {
        req.session.loggedIn = true;
        res.json({ ok: true });
    }
    else {
        res.status(401).json({ error: "パスワードが違います" });
    }
});
app.get("/api/session", (req, res) => {
    res.json({ loggedIn: !!req.session.loggedIn });
});
app.post("/api/logout", (req, res) => {
    req.session?.destroy((err) => {
        if (err) {
            console.error("Session destroy error:", err);
            return res.status(500).json({ error: "ログアウトに失敗しました" });
        }
        res.json({ ok: true });
    });
});
app.get("/api/employees", ensureAuth, (_req, res) => {
    res.json({ employees });
});
app.post("/api/send", ensureAuth, async (req, res) => {
    const { title, templateBody, targets } = req.body;
    if (!title || !title.trim()) {
        return res.status(400).json({ error: "一斉送信タイトルを入力してください" });
    }
    if (!targets || targets.length === 0) {
        return res.status(400).json({ error: "送信対象が選択されていません" });
    }
    if (!SLACK_BOT_TOKEN) {
        return res.status(500).json({ error: "Slack設定が不足しています" });
    }
    const results = [];
    const commonBody = templateBody || "";
    for (const target of targets) {
        const emp = employees.find((e) => e.employeeId === target.employeeId);
        if (!emp) {
            results.push({
                employeeId: target.employeeId,
                employeeName: target.employeeId,
                companyName: "",
                slackChannelId: "",
                slackUserId: "",
                success: false,
                errorMessage: "社員情報が見つかりません",
            });
            continue;
        }
        const finalBody = composeFinalBody(commonBody, target.personalMessage);
        const slackMessage = `<@${emp.slackUserId}>\n\n${finalBody}`;
        try {
            const resp = await (0, undici_1.fetch)("https://slack.com/api/chat.postMessage", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                },
                body: JSON.stringify({
                    channel: emp.slackChannelId,
                    text: slackMessage,
                }),
            });
            const data = (await resp.json());
            if (!data.ok) {
                throw new Error(data.error || "unknown_error");
            }
            results.push({
                employeeId: emp.employeeId,
                employeeName: emp.employeeName,
                companyName: emp.companyName,
                slackChannelId: emp.slackChannelId,
                slackUserId: emp.slackUserId,
                success: true,
                slackMessageTs: data.ts,
            });
        }
        catch (err) {
            results.push({
                employeeId: emp.employeeId,
                employeeName: emp.employeeName,
                companyName: emp.companyName,
                slackChannelId: emp.slackChannelId,
                slackUserId: emp.slackUserId,
                success: false,
                errorMessage: err?.message || "send_failed",
            });
        }
    }
    const broadcast = await prisma.broadcast.create({
        data: {
            title,
            templateBody: commonBody,
            messages: {
                create: results.map((r) => ({
                    employeeId: r.employeeId,
                    employeeName: r.employeeName,
                    companyName: r.companyName,
                    slackChannelId: r.slackChannelId,
                    slackUserId: r.slackUserId,
                    finalMessageBody: composeFinalBody(commonBody, targets.find((t) => t.employeeId === r.employeeId)?.personalMessage),
                    success: r.success,
                    errorMessage: r.errorMessage || null,
                    slackMessageTs: r.slackMessageTs || null,
                })),
            },
        },
    });
    await trimOldBroadcasts();
    res.json({ results, broadcastId: broadcast.id });
});
function composeFinalBody(templateBody, personalMessage) {
    const trimmedPersonal = personalMessage?.trim();
    if (trimmedPersonal) {
        return `${templateBody}\n\n${trimmedPersonal}`;
    }
    return templateBody;
}
async function trimOldBroadcasts() {
    const all = await prisma.broadcast.findMany({
        orderBy: { createdAt: "asc" },
    });
    if (all.length <= 5)
        return;
    const toDelete = all.slice(0, all.length - 5);
    for (const b of toDelete) {
        await prisma.broadcast.delete({ where: { id: b.id } });
    }
}
app.get("/api/history", ensureAuth, async (_req, res) => {
    const broadcasts = await prisma.broadcast.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        include: { messages: true },
    });
    res.json({ broadcasts });
});
// 送信履歴の削除
app.delete("/api/history/:id", ensureAuth, async (req, res) => {
    const id = Number(req.params.id);
    if (isNaN(id)) {
        return res.status(400).json({ error: "無効なIDです" });
    }
    const existing = await prisma.broadcast.findUnique({
        where: { id },
        include: { messages: true },
    });
    if (!existing) {
        return res.status(404).json({ error: "送信履歴が見つかりません" });
    }
    // Slack上のメッセージを削除
    if (SLACK_BOT_TOKEN) {
        for (const msg of existing.messages) {
            if (msg.success && msg.slackMessageTs && msg.slackChannelId) {
                try {
                    const resp = await (0, undici_1.fetch)("https://slack.com/api/chat.delete", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json; charset=utf-8",
                            Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                        },
                        body: JSON.stringify({
                            channel: msg.slackChannelId,
                            ts: msg.slackMessageTs,
                        }),
                    });
                    const data = (await resp.json());
                    if (!data.ok) {
                        console.error(`Failed to delete message ${msg.slackMessageTs}:`, data.error);
                    }
                }
                catch (err) {
                    // Slack削除エラーは無視（DB削除は続行）
                    console.error("Slack message delete failed:", err);
                }
            }
        }
    }
    // 関連するメッセージも削除
    await prisma.broadcastMessage.deleteMany({
        where: { broadcastId: id },
    });
    await prisma.broadcast.delete({
        where: { id },
    });
    res.json({ success: true });
});
// 予約送信の作成
app.post("/api/schedule", ensureAuth, async (req, res) => {
    const { title, templateBody, targets, scheduledAt } = req.body;
    if (!title || !title.trim()) {
        return res.status(400).json({ error: "一斉送信タイトルを入力してください" });
    }
    if (!targets || targets.length === 0) {
        return res.status(400).json({ error: "送信対象が選択されていません" });
    }
    if (!scheduledAt) {
        return res.status(400).json({ error: "送信日時を指定してください" });
    }
    if (!SLACK_BOT_TOKEN) {
        return res.status(500).json({ error: "Slack設定が不足しています" });
    }
    const scheduledDateTime = new Date(scheduledAt);
    const postAt = Math.floor(scheduledDateTime.getTime() / 1000);
    if (postAt <= Math.floor(Date.now() / 1000)) {
        return res.status(400).json({ error: "送信日時は未来の日時を指定してください" });
    }
    const commonBody = templateBody || "";
    const scheduledMessages = [];
    for (const target of targets) {
        const emp = employees.find((e) => e.employeeId === target.employeeId);
        if (!emp)
            continue;
        const finalBody = composeFinalBody(commonBody, target.personalMessage);
        const slackMessage = `<@${emp.slackUserId}>\n\n${finalBody}`;
        try {
            const resp = await (0, undici_1.fetch)("https://slack.com/api/chat.scheduleMessage", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                },
                body: JSON.stringify({
                    channel: emp.slackChannelId,
                    text: slackMessage,
                    post_at: postAt,
                }),
            });
            const data = (await resp.json());
            if (!data.ok) {
                throw new Error(data.error || "unknown_error");
            }
            scheduledMessages.push({
                employeeId: emp.employeeId,
                employeeName: emp.employeeName,
                companyName: emp.companyName,
                slackChannelId: emp.slackChannelId,
                slackUserId: emp.slackUserId,
                finalMessageBody: finalBody,
                slackScheduledMessageId: data.scheduled_message_id || null,
            });
        }
        catch (err) {
            console.error(`Failed to schedule message for ${emp.employeeId}:`, err);
        }
    }
    if (scheduledMessages.length === 0) {
        return res.status(500).json({ error: "予約送信の登録に失敗しました" });
    }
    const scheduled = await prisma.scheduledBroadcast.create({
        data: {
            title,
            templateBody: commonBody,
            scheduledAt: scheduledDateTime,
            messages: {
                create: scheduledMessages,
            },
        },
        include: { messages: true },
    });
    res.json({ scheduled });
});
// 予約送信の一覧取得
app.get("/api/schedule", ensureAuth, async (_req, res) => {
    const scheduled = await prisma.scheduledBroadcast.findMany({
        orderBy: { scheduledAt: "desc" },
        include: { messages: true },
    });
    res.json({ scheduled });
});
// 予約送信の更新
app.put("/api/schedule/:id", ensureAuth, async (req, res) => {
    const id = Number(req.params.id);
    const { title, templateBody, targets, scheduledAt } = req.body;
    const existing = await prisma.scheduledBroadcast.findUnique({
        where: { id },
        include: { messages: true },
    });
    if (!existing) {
        return res.status(404).json({ error: "予約送信が見つかりません" });
    }
    if (!title || !title.trim()) {
        return res.status(400).json({ error: "一斉送信タイトルを入力してください" });
    }
    if (!targets || targets.length === 0) {
        return res.status(400).json({ error: "送信対象が選択されていません" });
    }
    if (!scheduledAt) {
        return res.status(400).json({ error: "送信日時を指定してください" });
    }
    if (!SLACK_BOT_TOKEN) {
        return res.status(500).json({ error: "Slack設定が不足しています" });
    }
    const scheduledDateTime = new Date(scheduledAt);
    const postAt = Math.floor(scheduledDateTime.getTime() / 1000);
    if (postAt <= Math.floor(Date.now() / 1000)) {
        return res.status(400).json({ error: "送信日時は未来の日時を指定してください" });
    }
    // 既存の予約送信を削除
    for (const msg of existing.messages) {
        if (msg.slackScheduledMessageId) {
            try {
                await (0, undici_1.fetch)("https://slack.com/api/chat.deleteScheduledMessage", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json; charset=utf-8",
                        Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                    },
                    body: JSON.stringify({
                        channel: msg.slackChannelId,
                        scheduled_message_id: msg.slackScheduledMessageId,
                    }),
                });
            }
            catch (err) {
                console.error(`Failed to delete scheduled message:`, err);
            }
        }
    }
    // 新しい予約送信を作成
    const commonBody = templateBody || "";
    const scheduledMessages = [];
    for (const target of targets) {
        const emp = employees.find((e) => e.employeeId === target.employeeId);
        if (!emp)
            continue;
        const finalBody = composeFinalBody(commonBody, target.personalMessage);
        const slackMessage = `<@${emp.slackUserId}>\n\n${finalBody}`;
        try {
            const resp = await (0, undici_1.fetch)("https://slack.com/api/chat.scheduleMessage", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                },
                body: JSON.stringify({
                    channel: emp.slackChannelId,
                    text: slackMessage,
                    post_at: postAt,
                }),
            });
            const data = (await resp.json());
            if (!data.ok) {
                throw new Error(data.error || "unknown_error");
            }
            scheduledMessages.push({
                employeeId: emp.employeeId,
                employeeName: emp.employeeName,
                companyName: emp.companyName,
                slackChannelId: emp.slackChannelId,
                slackUserId: emp.slackUserId,
                finalMessageBody: finalBody,
                slackScheduledMessageId: data.scheduled_message_id || null,
            });
        }
        catch (err) {
            console.error(`Failed to schedule message for ${emp.employeeId}:`, err);
        }
    }
    if (scheduledMessages.length === 0) {
        return res.status(500).json({ error: "予約送信の更新に失敗しました" });
    }
    // DBを更新
    await prisma.scheduledBroadcastMessage.deleteMany({
        where: { scheduledBroadcastId: id },
    });
    const updated = await prisma.scheduledBroadcast.update({
        where: { id },
        data: {
            title,
            templateBody: commonBody,
            scheduledAt: scheduledDateTime,
            messages: {
                create: scheduledMessages,
            },
        },
        include: { messages: true },
    });
    res.json({ scheduled: updated });
});
// 予約送信の削除
app.delete("/api/schedule/:id", ensureAuth, async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.scheduledBroadcast.findUnique({
        where: { id },
        include: { messages: true },
    });
    if (!existing) {
        return res.status(404).json({ error: "予約送信が見つかりません" });
    }
    if (!SLACK_BOT_TOKEN) {
        return res.status(500).json({ error: "Slack設定が不足しています" });
    }
    const now = new Date();
    const isFuture = new Date(existing.scheduledAt) > now;
    // Slack上のメッセージを削除
    const deleteErrors = [];
    for (const msg of existing.messages) {
        try {
            if (isFuture && msg.slackScheduledMessageId) {
                // 送信前：予約送信を削除
                const resp = await (0, undici_1.fetch)("https://slack.com/api/chat.deleteScheduledMessage", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json; charset=utf-8",
                        Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                    },
                    body: JSON.stringify({
                        channel: msg.slackChannelId,
                        scheduled_message_id: msg.slackScheduledMessageId,
                    }),
                });
                const data = (await resp.json());
                if (!data.ok) {
                    const errorMsg = `予約メッセージ削除失敗 (${msg.employeeName}): ${data.error || "unknown error"}`;
                    console.error(errorMsg);
                    deleteErrors.push(errorMsg);
                }
            }
            else if (!isFuture) {
                // 送信後：実際のメッセージを削除
                if (msg.slackMessageTs) {
                    // slackMessageTsがある場合は削除を試みる
                    const resp = await (0, undici_1.fetch)("https://slack.com/api/chat.delete", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json; charset=utf-8",
                            Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                        },
                        body: JSON.stringify({
                            channel: msg.slackChannelId,
                            ts: msg.slackMessageTs,
                        }),
                    });
                    const data = (await resp.json());
                    if (!data.ok) {
                        const errorMsg = `メッセージ削除失敗 (${msg.employeeName}): ${data.error || "unknown error"}`;
                        console.error(errorMsg);
                        deleteErrors.push(errorMsg);
                    }
                }
                else {
                    // slackMessageTsがない場合は、Slack APIでメッセージを検索して削除を試みる
                    let messageTs = null;
                    // まず、予約メッセージIDから削除を試みる（既に送信済みでも削除できる場合がある）
                    if (msg.slackScheduledMessageId) {
                        const resp = await (0, undici_1.fetch)("https://slack.com/api/chat.deleteScheduledMessage", {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json; charset=utf-8",
                                Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                            },
                            body: JSON.stringify({
                                channel: msg.slackChannelId,
                                scheduled_message_id: msg.slackScheduledMessageId,
                            }),
                        });
                        const data = (await resp.json());
                        if (data.ok) {
                            // 予約メッセージの削除に成功した場合、処理完了
                            continue;
                        }
                        // 予約メッセージの削除に失敗した場合、メッセージは既に送信されている可能性がある
                    }
                    // メッセージを検索して削除を試みる
                    // conversations.history APIを使用して、チャンネルのメッセージ履歴を取得
                    const searchText = `<@${msg.slackUserId}>`;
                    const scheduledTime = new Date(existing.scheduledAt).getTime() / 1000;
                    const timeWindow = 900; // 15分（より広い範囲で検索）
                    const oldest = scheduledTime - timeWindow;
                    const latest = scheduledTime + timeWindow;
                    // より多くのメッセージを取得し、時間範囲を指定
                    const historyResp = await (0, undici_1.fetch)(`https://slack.com/api/conversations.history?channel=${msg.slackChannelId}&limit=200&oldest=${oldest}&latest=${latest}`, {
                        method: "GET",
                        headers: {
                            "Content-Type": "application/json; charset=utf-8",
                            Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                        },
                    });
                    const historyData = (await historyResp.json());
                    if (historyData.ok && historyData.messages) {
                        // メッセージ履歴から該当メッセージを検索
                        // 送信時刻（scheduledAt）の前後15分以内で、メッセージ内容が一致するものを探す
                        // 検索用のキーワードを準備（メッセージ本文の最初の数文字）
                        const messageBodyFirstLine = msg.finalMessageBody.split("\n")[0] || "";
                        const messageBodyKeywords = messageBodyFirstLine.trim().substring(0, 20); // 最初の20文字
                        // メッセージ本文を正規化（改行や空白を統一）
                        const normalizeText = (text) => {
                            return text
                                .replace(/\s+/g, " ") // 連続する空白を1つに
                                .trim()
                                .toLowerCase();
                        };
                        const normalizedBody = normalizeText(msg.finalMessageBody);
                        for (const message of historyData.messages) {
                            const messageTime = parseFloat(message.ts);
                            const timeDiff = Math.abs(messageTime - scheduledTime);
                            // 時刻が近い場合
                            if (timeDiff <= timeWindow) {
                                const messageText = message.text || "";
                                const normalizedMessage = normalizeText(messageText);
                                // より柔軟なマッチング条件
                                // 1. メンションが含まれている
                                // 2. メッセージ本文のキーワードが含まれている、または正規化後のテキストが部分的に一致
                                const hasMention = messageText.includes(searchText);
                                const hasKeyword = messageBodyKeywords && messageText.includes(messageBodyKeywords);
                                const hasPartialMatch = normalizedMessage.includes(normalizedBody.substring(0, 30)) ||
                                    normalizedBody.includes(normalizedMessage.substring(0, 30));
                                if (hasMention && (hasKeyword || hasPartialMatch)) {
                                    messageTs = message.ts;
                                    break;
                                }
                            }
                        }
                    }
                    else if (historyData.error) {
                        console.error(`チャンネル履歴取得エラー: ${historyData.error}`);
                    }
                    if (messageTs) {
                        // 見つかったメッセージを削除
                        const deleteResp = await (0, undici_1.fetch)("https://slack.com/api/chat.delete", {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/json; charset=utf-8",
                                Authorization: `Bearer ${SLACK_BOT_TOKEN}`,
                            },
                            body: JSON.stringify({
                                channel: msg.slackChannelId,
                                ts: messageTs,
                            }),
                        });
                        const deleteData = (await deleteResp.json());
                        if (!deleteData.ok) {
                            const errorMsg = `メッセージ削除失敗 (${msg.employeeName}): ${deleteData.error || "unknown error"}`;
                            console.error(errorMsg);
                            deleteErrors.push(errorMsg);
                        }
                    }
                    else {
                        const errorMsg = `メッセージが見つかりません (${msg.employeeName}): チャンネル履歴から該当メッセージを検索できませんでした`;
                        console.warn(errorMsg);
                        deleteErrors.push(errorMsg);
                    }
                }
            }
        }
        catch (err) {
            const errorMsg = `Slack削除エラー (${msg.employeeName}): ${err instanceof Error ? err.message : String(err)}`;
            console.error(errorMsg);
            deleteErrors.push(errorMsg);
        }
    }
    await prisma.scheduledBroadcast.delete({
        where: { id },
    });
    // 削除エラーがあった場合は警告を含めて返す
    if (deleteErrors.length > 0) {
        res.json({
            ok: true,
            warnings: deleteErrors,
            message: "削除は完了しましたが、一部のSlackメッセージの削除に失敗しました"
        });
    }
    else {
        res.json({ ok: true });
    }
});
app.use(express_1.default.static(path_1.default.join(__dirname, "..", "public")));
app.get("*", (_req, res) => {
    res.sendFile(path_1.default.join(__dirname, "..", "public", "index.html"));
});
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
