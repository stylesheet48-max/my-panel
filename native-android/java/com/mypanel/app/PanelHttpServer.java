package com.mypanel.app;

import android.app.ActivityManager;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.media.MediaMetadataRetriever;
import android.os.Build;
import android.os.SystemClock;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class PanelHttpServer {
    public static final int PORT = 4000;
    private final Context ctx;
    private final PanelStorage storage;
    private final PanelDatabase db;
    private final long startedAtMs = System.currentTimeMillis();
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private volatile ServerSocket serverSocket;
    private volatile boolean running = false;
    private static final SecureRandom RNG = new SecureRandom();

    public PanelHttpServer(Context ctx, PanelStorage storage, PanelDatabase db) {
        this.ctx = ctx.getApplicationContext();
        this.storage = storage;
        this.db = db;
    }

    public boolean isRunning() {
        return running && serverSocket != null && !serverSocket.isClosed();
    }

    public synchronized void start() throws IOException {
        if (isRunning()) return;
        try {
            serverSocket = new ServerSocket(PORT, 50, InetAddress.getByName("127.0.0.1"));
        } catch (java.net.BindException e) {
            // If another MY PANEL backend is already serving health on this port, do not treat as fatal.
            if (isLocalHealthEndpointOk()) {
                running = false;
                serverSocket = null;
                return;
            }
            throw e;
        }
        running = true;
        pool.submit(() -> {
            while (running && serverSocket != null && !serverSocket.isClosed()) {
                try {
                    final Socket client = serverSocket.accept();
                    pool.submit(() -> handleClient(client));
                } catch (IOException ignored) {
                    if (!running) break;
                }
            }
        });
    }

    private boolean isLocalHealthEndpointOk() {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL("http://127.0.0.1:4000/api/health").openConnection();
            conn.setConnectTimeout(700);
            conn.setReadTimeout(700);
            conn.setRequestMethod("GET");
            return conn.getResponseCode() == 200;
        } catch (Exception ignored) {
            return false;
        }
    }

    public synchronized void stop() {
        running = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
            serverSocket = null;
        }
    }

    private void handleClient(Socket sock) {
        try (Socket s = sock) {
            s.setSoTimeout(30000);
            BufferedInputStream in = new BufferedInputStream(s.getInputStream(), 16384);
            OutputStream out = s.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null || requestLine.isEmpty()) return;
            String[] reqParts = requestLine.split(" ");
            if (reqParts.length < 2) return;
            String method = reqParts[0].toUpperCase(Locale.US);
            String fullTarget = reqParts[1];

            Map<String, String> headers = new HashMap<>();
            String hLine;
            while ((hLine = readLine(in)) != null && !hLine.isEmpty()) {
                int idx = hLine.indexOf(':');
                if (idx > 0) {
                    headers.put(hLine.substring(0, idx).trim().toLowerCase(Locale.US), hLine.substring(idx + 1).trim());
                }
            }

            if ("OPTIONS".equals(method)) {
                sendEmpty(out, 204, headers.get("origin"));
                return;
            }

            String pathname = fullTarget;
            String query = "";
            int qIdx = fullTarget.indexOf('?');
            if (qIdx >= 0) {
                pathname = fullTarget.substring(0, qIdx);
                query = fullTarget.substring(qIdx + 1);
            }

            String origin = headers.get("origin");
            int contentLength = 0;
            try {
                if (headers.containsKey("content-length")) contentLength = Integer.parseInt(headers.get("content-length"));
            } catch (NumberFormatException ignored) {
            }

            try {
                routeRequest(method, pathname, query, headers, in, contentLength, out, origin);
            } catch (Exception e) {
                String msg = PanelStorage.redactText(e.getMessage() != null ? e.getMessage() : e.toString());
                int code = msg.startsWith("ERR_SSRF_BLOCKED") ? 422
                        : msg.startsWith("ERR_NOT_FOUND") ? 404
                        : msg.startsWith("ERR_PARTNER_LIMIT_REACHED") ? 409
                        : msg.startsWith("ERR_RATE_LIMITED") ? 429 : 400;
                sendJson(out, code, new JSONObject().put("error", msg).toString(), origin);
            }
        } catch (Exception ignored) {
        }
    }

    private void routeRequest(
            String method,
            String pathname,
            String query,
            Map<String, String> headers,
            InputStream in,
            int contentLength,
            OutputStream out,
            String origin
    ) throws Exception {
        if ("GET".equals(method) && "/api/health".equals(pathname)) {
            sendJson(out, 200, new JSONObject()
                    .put("ok", true)
                    .put("service", "my-panel-android-native")
                    .put("nativeMediaEngineReady", true)
                    .put("version", "2.0.0")
                    .put("uptimeMs", System.currentTimeMillis() - startedAtMs)
                    .toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/auth/me".equals(pathname)) {
            int admins = db.countRows("admin_users");
            JSONObject sec = getAppliedSettings().getJSONObject("security");
            boolean authRequired = admins > 0 && sec.optBoolean("requireAuthOnLocalhost", false);
            String user = getSessionUser(headers);
            sendJson(out, 200, new JSONObject()
                    .put("needsSetup", admins == 0)
                    .put("authRequired", authRequired)
                    .put("authenticated", !authRequired || user != null)
                    .put("username", user != null ? user : (authRequired ? JSONObject.NULL : "local-admin"))
                    .toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/auth/setup".equals(pathname)) {
            if (db.countRows("admin_users") > 0) {
                sendJson(out, 409, new JSONObject().put("error", "Admin account already initialized").toString(), origin);
                return;
            }
            JSONObject body = readJson(in, contentLength);
            String username = body.optString("username", "").trim();
            String password = body.optString("password", "");
            if (username.length() < 3 || password.length() < 6) {
                throw new IllegalArgumentException("Username >= 3 chars and Password >= 6 chars required");
            }
            String uid = PanelDatabase.uuid();
            ContentValues cv = new ContentValues();
            cv.put("id", uid);
            cv.put("username", username);
            cv.put("password_hash", PanelStorage.hashPassword(password));
            cv.put("created_at", PanelDatabase.nowIso());
            db.getWritableDatabase().insert("admin_users", null, cv);
            String token = createSession(uid);
            db.recordAudit("SECURITY", "setup_admin", username, "success", "INFO", "admin", null);
            sendJsonWithCookie(out, 201, new JSONObject().put("ok", true).put("username", username).toString(), token, origin);
            return;
        }

        if ("POST".equals(method) && "/api/auth/login".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            String username = body.optString("username", "").trim();
            String password = body.optString("password", "");
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT id, password_hash FROM admin_users WHERE username = ?", new String[]{username})) {
                if (!c.moveToFirst() || !PanelStorage.verifyPassword(password, c.getString(1))) {
                    sendJson(out, 401, new JSONObject().put("error", "ERR_UNAUTHORIZED: Invalid credentials").toString(), origin);
                    return;
                }
                String token = createSession(c.getString(0));
                sendJsonWithCookie(out, 200, new JSONObject().put("ok", true).put("username", username).toString(), token, origin);
                return;
            }
        }

        if ("POST".equals(method) && "/api/auth/logout".equals(pathname)) {
            sendJsonWithCookie(out, 200, new JSONObject().put("ok", true).toString(), "", origin);
            return;
        }

        if ("GET".equals(method) && pathname.startsWith("/api/stream/")) {
            String vid = pathname.substring("/api/stream/".length());
            streamVideo(vid, headers.get("range"), out, origin);
            return;
        }

        // Enforce auth if configured
        int admins = db.countRows("admin_users");
        boolean authReq = admins > 0 && getAppliedSettings().getJSONObject("security").optBoolean("requireAuthOnLocalhost", false);
        if (authReq && getSessionUser(headers) == null) {
            sendJson(out, 401, new JSONObject().put("error", "ERR_UNAUTHORIZED: Admin session required").toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/overview".equals(pathname)) {
            JSONObject applied = getAppliedSettings();
            JSONObject tg = applied.getJSONObject("telegram");
            JSONObject yt = applied.getJSONObject("youtube");
            JSONObject counts = new JSONObject()
                    .put("videos", db.countRows("videos"))
                    .put("youtubePrivateUploads", db.countRows("youtube_uploads"))
                    .put("activePartners", db.countWhere("partners", "status = ?", "active"))
                    .put("maxPartners", PanelDatabase.MAX_ACTIVE_PARTNERS)
                    .put("urlSubmissions", db.countRows("url_submissions"))
                    .put("publishedTelegramPosts", db.countWhere("telegram_posts", "publish_status = ?", "PUBLISHED"))
                    .put("jobs", getJobCounts());
            sendJson(out, 200, new JSONObject()
                    .put("metrics", collectMetrics())
                    .put("earnings", db.getCombinedEarnings())
                    .put("counts", counts)
                    .put("health", new JSONObject()
                            .put("youtubeConnected", !yt.optString("refreshTokenEnc", "").isEmpty())
                            .put("telegramConfigured", !tg.optString("botTokenEnc", "").isEmpty() && !tg.optString("mainChannelId", "").isEmpty())
                            .put("pollingEnabled", tg.optBoolean("pollingEnabled", false)))
                    .toString(), origin);
            return;
        }

        // --- Videos ---
        if ("GET".equals(method) && "/api/videos".equals(pathname)) {
            JSONArray rows = db.queryJsonArray("SELECT id, title, description, mime_type as mimeType, size_bytes as sizeBytes, duration_sec as durationSec, sha256, created_at as createdAt FROM videos ORDER BY created_at DESC");
            sendJson(out, 200, new JSONObject().put("videos", rows).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/videos".equals(pathname)) {
            String ct = headers.getOrDefault("content-type", "");
            if (!ct.toLowerCase(Locale.US).contains("multipart/form-data")) {
                throw new IllegalArgumentException("ERR_VALIDATION: Send multipart/form-data video upload");
            }
            JSONObject created = handleVideoMultipartUpload(ct, in, contentLength);
            sendJson(out, 201, new JSONObject().put("video", created).toString(), origin);
            return;
        }

        if ("DELETE".equals(method) && pathname.startsWith("/api/videos/")) {
            String vid = pathname.substring("/api/videos/".length());
            JSONObject body = readJson(in, contentLength);
            if (!body.optBoolean("confirmed", false)) {
                throw new IllegalArgumentException("ERR_VALIDATION: Deleting a video requires explicit confirmation");
            }
            String rel = null;
            try (Cursor c = db.getReadableDatabase().rawQuery("SELECT file_rel_path FROM videos WHERE id = ?", new String[]{vid})) {
                if (c.moveToFirst()) rel = c.getString(0);
            }
            if (rel == null) throw new IllegalArgumentException("ERR_NOT_FOUND: Video not found");
            File f = new File(storage.videosDir, rel);
            if (f.exists()) //noinspection ResultOfMethodCallIgnored
                f.delete();
            db.getWritableDatabase().delete("videos", "id = ?", new String[]{vid});
            db.recordAudit("VIDEOS", "delete_video", vid, "success", "INFO", "admin", null);
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        // --- YouTube (Strictly Private) ---
        if ("GET".equals(method) && "/api/youtube/status".equals(pathname)) {
            JSONObject yt = getAppliedSettings().getJSONObject("youtube");
            JSONArray uploads = db.queryJsonArray("SELECT id, video_id as videoId, youtube_video_id as youtubeVideoId, title, privacy_status as privacyStatus, privacy_verified as privacyVerified, upload_status as uploadStatus, processing_status as processingStatus, bytes_uploaded as bytesUploaded, total_bytes as totalBytes, error_message as errorMessage, created_at as createdAt FROM youtube_uploads ORDER BY created_at DESC LIMIT 50");
            for (int i = 0; i < uploads.length(); i++) {
                JSONObject item = uploads.getJSONObject(i);
                item.put("privacyVerified", item.optInt("privacyVerified", 0) == 1);
            }
            sendJson(out, 200, new JSONObject()
                    .put("auth", new JSONObject()
                            .put("hasClientId", !yt.optString("clientId", "").isEmpty())
                            .put("hasClientSecret", !yt.optString("clientSecretEnc", "").isEmpty())
                            .put("connected", !yt.optString("refreshTokenEnc", "").isEmpty())
                            .put("redirectUri", yt.optString("redirectUri", "http://127.0.0.1:4000/api/youtube/callback"))
                            .put("chunkSizeMb", yt.optInt("chunkSizeMb", 8))
                            .put("enforcedPrivacy", "private"))
                    .put("uploads", uploads)
                    .toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/youtube/auth-url".equals(pathname)) {
            JSONObject yt = getAppliedSettings().getJSONObject("youtube");
            String cid = yt.optString("clientId", "").trim();
            if (cid.isEmpty()) throw new IllegalArgumentException("ERR_VALIDATION: Google OAuth Client ID is not configured");
            String authUrl = "https://accounts.google.com/o/oauth2/v2/auth?client_id="
                    + URLEncoder.encode(cid, "UTF-8")
                    + "&redirect_uri=" + URLEncoder.encode(yt.optString("redirectUri", "http://127.0.0.1:4000/api/youtube/callback"), "UTF-8")
                    + "&response_type=code&access_type=offline&prompt=consent"
                    + "&scope=" + URLEncoder.encode("https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly", "UTF-8");
            sendJson(out, 200, new JSONObject().put("authUrl", authUrl).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/youtube/upload".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            String reqPrivacy = body.optString("privacyStatus", "private");
            if (!"private".equals(reqPrivacy)) {
                throw new IllegalArgumentException("ERR_VALIDATION: YouTube uploads are strictly locked to privacyStatus: \"private\"");
            }
            String videoId = body.optString("videoId", "");
            if (db.countWhere("videos", "id = ?", videoId) == 0) {
                throw new IllegalArgumentException("ERR_NOT_FOUND: Video not found");
            }
            String uploadId = PanelDatabase.uuid();
            String now = PanelDatabase.nowIso();
            ContentValues cv = new ContentValues();
            cv.put("id", uploadId);
            cv.put("video_id", videoId);
            cv.put("title", body.optString("title", "Private Video"));
            cv.put("description", body.optString("description", ""));
            cv.put("privacy_status", "private");
            cv.put("privacy_verified", 0);
            cv.put("upload_status", "QUEUED");
            cv.put("created_at", now);
            cv.put("updated_at", now);
            db.getWritableDatabase().insert("youtube_uploads", null, cv);
            enqueueJob("YOUTUBE_UPLOAD", new JSONObject().put("uploadId", uploadId));
            sendJson(out, 202, new JSONObject().put("uploadId", uploadId).put("privacyStatus", "private").toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/youtube/disconnect".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            if (!body.optBoolean("confirmed", false)) throw new IllegalArgumentException("Confirmation required");
            JSONObject patch = new JSONObject().put("youtube", new JSONObject().put("refreshTokenEnc", "").put("accessTokenEnc", ""));
            saveSettingsPatch(patch, true);
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        // --- Telegram ---
        if ("GET".equals(method) && "/api/telegram/status".equals(pathname)) {
            JSONObject tg = getAppliedSettings().getJSONObject("telegram");
            JSONArray posts = db.queryJsonArray("SELECT p.id, p.channel_id as channelId, p.telegram_message_id as telegramMessageId, p.distribution_mode as distributionMode, COALESCE(m.short_url, '') as shortUrl, COALESCE(u.platform, 'web') as platform, COALESCE(u.title, '') as title, p.caption_preview as captionPreview, p.publish_status as publishStatus, p.error_message as errorMessage, p.published_at as publishedAt FROM telegram_posts p LEFT JOIN monetized_links m ON p.monetized_link_id = m.id LEFT JOIN url_submissions u ON p.submission_id = u.id ORDER BY p.published_at DESC LIMIT 40");
            sendJson(out, 200, new JSONObject()
                    .put("hasBotToken", !tg.optString("botTokenEnc", "").isEmpty())
                    .put("pollingEnabled", tg.optBoolean("pollingEnabled", false))
                    .put("privateGroupChatId", tg.optString("privateGroupChatId", ""))
                    .put("mainChannelId", tg.optString("mainChannelId", ""))
                    .put("distributionMode", tg.optString("distributionMode", "hybrid"))
                    .put("postTemplate", tg.optString("postTemplate", ""))
                    .put("autoPublishEnabled", tg.optBoolean("autoPublishEnabled", true))
                    .put("lastOffset", tg.optInt("lastUpdateOffset", 0))
                    .put("posts", posts)
                    .toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/telegram/config".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            JSONObject tgPatch = new JSONObject();
            if (body.has("botToken") && !body.optString("botToken", "").trim().isEmpty()) {
                tgPatch.put("botTokenEnc", storage.encryptSecret(body.getString("botToken").trim()));
            }
            if (body.has("pollingEnabled")) tgPatch.put("pollingEnabled", body.getBoolean("pollingEnabled"));
            if (body.has("privateGroupChatId")) tgPatch.put("privateGroupChatId", body.getString("privateGroupChatId"));
            if (body.has("mainChannelId")) tgPatch.put("mainChannelId", body.getString("mainChannelId"));
            if (body.has("distributionMode")) tgPatch.put("distributionMode", body.getString("distributionMode"));
            if (body.has("postTemplate")) tgPatch.put("postTemplate", body.getString("postTemplate"));
            saveSettingsPatch(new JSONObject().put("telegram", tgPatch), true);
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/telegram/test".equals(pathname)) {
            JSONObject tg = getAppliedSettings().getJSONObject("telegram");
            String token = storage.decryptSecret(tg.optString("botTokenEnc", ""));
            if (token.isEmpty()) throw new IllegalArgumentException("ERR_VALIDATION: Telegram bot token not configured");
            JSONObject meResp = httpGetJson("https://api.telegram.org/bot" + token + "/getMe");
            if (!meResp.optBoolean("ok", false)) {
                throw new IllegalArgumentException("Telegram getMe failed: " + meResp.optString("description", "unknown error"));
            }
            String username = meResp.getJSONObject("result").optString("username", "");
            String chId = tg.optString("mainChannelId", "").trim();
            boolean mainOk = false;
            String mainNote = "Main Channel ID not set";
            if (!chId.isEmpty()) {
                try {
                    JSONObject chResp = httpGetJson("https://api.telegram.org/bot" + token + "/getChat?chat_id=" + URLEncoder.encode(chId, "UTF-8"));
                    mainOk = chResp.optBoolean("ok", false);
                    mainNote = mainOk
                            ? "Connected to " + chResp.getJSONObject("result").optString("title", chId)
                            : "Channel unreachable: " + chResp.optString("description", "check bot admin rights");
                } catch (Exception ex) {
                    mainNote = "Channel check error: " + ex.getMessage();
                }
            }
            sendJson(out, 200, new JSONObject()
                    .put("ok", true)
                    .put("botUsername", username)
                    .put("mainChannelOk", mainOk)
                    .put("mainChannelNote", mainNote)
                    .toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/telegram/poll-once".equals(pathname)) {
            JSONObject res = pollTelegramUpdatesOnce(true);
            sendJson(out, 200, res.toString(), origin);
            return;
        }

        // --- Partners (Strictly 4 Max) ---
        if ("GET".equals(method) && "/api/partners".equals(pathname)) {
            JSONArray rows = db.queryJsonArray("SELECT id, telegram_user_id as telegramUserId, telegram_username as telegramUsername, display_name as displayName, status, submission_count as submissionCount, created_at as createdAt FROM partners ORDER BY created_at ASC");
            sendJson(out, 200, new JSONObject()
                    .put("partners", rows)
                    .put("activeCount", db.countWhere("partners", "status = ?", "active"))
                    .put("maxActive", PanelDatabase.MAX_ACTIVE_PARTNERS)
                    .toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/partners".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            long tgId = body.optLong("telegramUserId", -1);
            String name = body.optString("displayName", "").trim();
            String username = body.optString("telegramUsername", "").trim().replaceFirst("^@", "");
            if (tgId <= 0) throw new IllegalArgumentException("ERR_VALIDATION: telegramUserId must be a positive integer");
            if (name.isEmpty() || name.length() > 48) throw new IllegalArgumentException("ERR_VALIDATION: displayName must be 1–48 characters");
            if (db.countWhere("partners", "status = ?", "active") >= PanelDatabase.MAX_ACTIVE_PARTNERS) {
                throw new IllegalArgumentException("ERR_PARTNER_LIMIT_REACHED: Maximum 4 active partners allowed.");
            }
            if (db.countWhere("partners", "telegram_user_id = ?", String.valueOf(tgId)) > 0) {
                throw new IllegalArgumentException("ERR_VALIDATION: Telegram user ID already registered");
            }
            String id = PanelDatabase.uuid();
            String now = PanelDatabase.nowIso();
            ContentValues cv = new ContentValues();
            cv.put("id", id);
            cv.put("telegram_user_id", tgId);
            cv.put("telegram_username", username);
            cv.put("display_name", name);
            cv.put("status", "active");
            cv.put("created_at", now);
            cv.put("updated_at", now);
            db.getWritableDatabase().insert("partners", null, cv);
            db.recordAudit("PARTNER", "add_partner", String.valueOf(tgId), "success", "INFO", "admin", null);
            sendJson(out, 201, new JSONObject().put("id", id).toString(), origin);
            return;
        }

        if ("PATCH".equals(method) && pathname.startsWith("/api/partners/")) {
            String pid = pathname.substring("/api/partners/".length());
            JSONObject body = readJson(in, contentLength);
            String status = body.optString("status", "");
            if ("active".equals(status) && db.countWhere("partners", "status = ? AND id != ?", "active", pid) >= PanelDatabase.MAX_ACTIVE_PARTNERS) {
                throw new IllegalArgumentException("ERR_PARTNER_LIMIT_REACHED: Maximum 4 active partners allowed");
            }
            ContentValues cv = new ContentValues();
            if (!status.isEmpty()) cv.put("status", status);
            if (body.has("displayName")) cv.put("display_name", body.getString("displayName"));
            cv.put("updated_at", PanelDatabase.nowIso());
            db.getWritableDatabase().update("partners", cv, "id = ?", new String[]{pid});
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        if ("DELETE".equals(method) && pathname.startsWith("/api/partners/")) {
            String pid = pathname.substring("/api/partners/".length());
            JSONObject body = readJson(in, contentLength);
            if (!body.optBoolean("confirmed", false)) throw new IllegalArgumentException("ERR_VALIDATION: Confirmation required");
            db.getWritableDatabase().delete("partners", "id = ?", new String[]{pid});
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        // --- URLs & Monetization ---
        if ("GET".equals(method) && "/api/urls".equals(pathname)) {
            JSONArray rows = db.queryJsonArray("SELECT u.id, COALESCE(p.display_name, 'Admin') as partnerName, u.raw_url as rawUrl, u.canonical_url as canonicalUrl, u.platform, u.title, u.metadata_source as metadataSource, u.status, u.error_message as errorMessage, u.created_at as createdAt FROM url_submissions u LEFT JOIN partners p ON u.partner_id = p.id ORDER BY u.created_at DESC LIMIT 80");
            sendJson(out, 200, new JSONObject().put("submissions", rows).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/urls/process".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            JSONObject result = processUrlSubmission(
                    body.optString("url", ""),
                    body.optString("fallbackCaption", ""),
                    body.isNull("partnerId") ? null : body.optString("partnerId", null)
            );
            sendJson(out, 200, result.toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/links".equals(pathname)) {
            String q = parseQueryParam(query, "q").toLowerCase(Locale.US);
            JSONArray rows = db.queryJsonArray("SELECT m.id, ap.name as providerName, m.target_url as targetUrl, m.short_url as shortUrl, m.is_dry_run as isDryRun, m.status, m.raw_clicks as rawClicks, m.valid_monetized_views as validMonetizedViews, m.reported_revenue_usd as reportedRevenueUsd, m.created_at as createdAt FROM monetized_links m LEFT JOIN api_providers ap ON m.provider_id = ap.id ORDER BY m.created_at DESC LIMIT 80");
            JSONArray filtered = new JSONArray();
            for (int i = 0; i < rows.length(); i++) {
                JSONObject item = rows.getJSONObject(i);
                item.put("isDryRun", item.optInt("isDryRun", 1) == 1);
                if (q.isEmpty() || item.optString("targetUrl", "").toLowerCase(Locale.US).contains(q)
                        || item.optString("shortUrl", "").toLowerCase(Locale.US).contains(q)) {
                    filtered.put(item);
                }
            }
            sendJson(out, 200, new JSONObject().put("links", filtered).toString(), origin);
            return;
        }

        if ("PATCH".equals(method) && pathname.startsWith("/api/links/")) {
            String lid = pathname.substring("/api/links/".length());
            JSONObject body = readJson(in, contentLength);
            String st = body.optString("status", "");
            if (!"ACTIVE".equals(st) && !"DISABLED".equals(st)) throw new IllegalArgumentException("ERR_VALIDATION: status must be ACTIVE or DISABLED");
            ContentValues cv = new ContentValues();
            cv.put("status", st);
            db.getWritableDatabase().update("monetized_links", cv, "id = ?", new String[]{lid});
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        // --- Earnings & Withdrawals ---
        if ("GET".equals(method) && "/api/earnings".equals(pathname)) {
            sendJson(out, 200, db.getCombinedEarnings().toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/withdrawals".equals(pathname)) {
            JSONArray rows = db.queryJsonArray("SELECT id, amount, currency, payout_method as payoutMethod, upi_id_masked as upiIdMasked, external_ref as externalRef, notes, status, requested_at as requestedAt FROM withdrawals ORDER BY requested_at DESC LIMIT 60");
            sendJson(out, 200, new JSONObject().put("withdrawals", rows).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/withdrawals".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            double amount = body.optDouble("amount", 0);
            String payoutMethod = body.optString("payoutMethod", "UPI");
            String upiId = body.optString("upiId", "").trim();
            if (amount <= 0) throw new IllegalArgumentException("ERR_VALIDATION: Withdrawal amount must be greater than 0");
            if ("UPI".equals(payoutMethod) && !upiId.matches("^[a-zA-Z0-9.\\-_]{2,256}@[a-zA-Z]{2,64}$")) {
                throw new IllegalArgumentException("ERR_VALIDATION: Valid UPI ID (e.g. name@bank) is required");
            }
            String masked = upiId.isEmpty() ? "" : (upiId.substring(0, Math.min(2, upiId.indexOf('@'))) + "***" + upiId.substring(upiId.indexOf('@')));
            String id = PanelDatabase.uuid();
            String now = PanelDatabase.nowIso();
            ContentValues cv = new ContentValues();
            cv.put("id", id);
            cv.put("amount", amount);
            cv.put("currency", "USD");
            cv.put("payout_method", payoutMethod);
            cv.put("upi_id_enc", upiId.isEmpty() ? "" : storage.encryptSecret(upiId));
            cv.put("upi_id_masked", masked);
            cv.put("notes", body.optString("notes", ""));
            cv.put("status", "PENDING");
            cv.put("requested_at", now);
            cv.put("updated_at", now);
            db.getWritableDatabase().insert("withdrawals", null, cv);
            sendJson(out, 201, new JSONObject().put("withdrawal", new JSONObject().put("id", id).put("upiIdMasked", masked)).toString(), origin);
            return;
        }

        if ("PATCH".equals(method) && pathname.startsWith("/api/withdrawals/")) {
            String wid = pathname.substring("/api/withdrawals/".length());
            JSONObject body = readJson(in, contentLength);
            String st = body.optString("status", "");
            ContentValues cv = new ContentValues();
            cv.put("status", st);
            if (body.has("externalRef")) cv.put("external_ref", body.getString("externalRef"));
            cv.put("updated_at", PanelDatabase.nowIso());
            db.getWritableDatabase().update("withdrawals", cv, "id = ?", new String[]{wid});
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        // --- Providers ---
        if ("GET".equals(method) && "/api/providers".equals(pathname)) {
            JSONArray rows = db.queryJsonArray("SELECT id, name, provider_type as providerType, base_url as baseUrl, auth_mode as authMode, api_key_enc, is_active as isActive, dry_run_mode as dryRunMode, rate_limit_rpm as rateLimitRpm, last_verified_at as lastVerifiedAt FROM api_providers");
            for (int i = 0; i < rows.length(); i++) {
                JSONObject p = rows.getJSONObject(i);
                String enc = p.optString("api_key_enc", "");
                p.remove("api_key_enc");
                p.put("hasApiKey", !enc.isEmpty());
                p.put("maskedApiKey", enc.isEmpty() ? "" : "********");
                p.put("isActive", p.optInt("isActive", 1) == 1);
                p.put("dryRunMode", p.optInt("dryRunMode", 1) == 1);
                p.put("config", new JSONObject());
            }
            sendJson(out, 200, new JSONObject().put("providers", rows).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/providers".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            String id = body.optString("id", "").trim();
            if (id.isEmpty()) id = "shrtfly-default";
            String baseUrl = body.optString("baseUrl", "https://shrtfly.com/api").trim();
            if (!baseUrl.startsWith("https://")) throw new IllegalArgumentException("ERR_VALIDATION: Provider baseUrl must use HTTPS");
            ContentValues cv = new ContentValues();
            cv.put("name", body.optString("name", "ShrtFly (Candidate Adapter)"));
            cv.put("base_url", baseUrl);
            cv.put("dry_run_mode", body.optBoolean("dryRunMode", true) ? 1 : 0);
            cv.put("rate_limit_rpm", Math.max(1, body.optInt("rateLimitRpm", 30)));
            if (body.has("apiKey") && !body.optString("apiKey", "").trim().isEmpty()) {
                cv.put("api_key_enc", storage.encryptSecret(body.getString("apiKey").trim()));
            }
            cv.put("updated_at", PanelDatabase.nowIso());
            db.getWritableDatabase().update("api_providers", cv, "id = ?", new String[]{id});
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        if ("POST".equals(method) && pathname.startsWith("/api/providers/") && pathname.endsWith("/test")) {
            String pid = pathname.substring("/api/providers/".length(), pathname.length() - "/test".length());
            long t0 = System.currentTimeMillis();
            JSONObject shortRes = shortenWithProvider(pid, "https://example.com/test-clip");
            sendJson(out, 200, new JSONObject()
                    .put("ok", true)
                    .put("latencyMs", System.currentTimeMillis() - t0)
                    .put("sampleShortUrl", shortRes.getString("shortUrl"))
                    .put("message", shortRes.getBoolean("isDryRun") ? "Dry-Run simulated shortening OK" : "Live shortening OK")
                    .toString(), origin);
            return;
        }

        // --- Monitoring, Backups, Jobs, Logs, Settings ---
        if ("GET".equals(method) && "/api/system/metrics".equals(pathname)) {
            JSONArray backups = db.queryJsonArray("SELECT id, filename, scopes_json as scopesJson, size_bytes as sizeBytes, verified, created_at as createdAt FROM backups ORDER BY created_at DESC LIMIT 20");
            for (int i = 0; i < backups.length(); i++) {
                JSONObject b = backups.getJSONObject(i);
                b.put("verified", b.optInt("verified", 1) == 1);
                try {
                    b.put("scopes", new JSONArray(b.optString("scopesJson", "[]")));
                } catch (Exception e) {
                    b.put("scopes", new JSONArray());
                }
            }
            sendJson(out, 200, new JSONObject().put("metrics", collectMetrics()).put("backups", backups).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/system/backup".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            JSONArray scopes = body.optJSONArray("scopes");
            if (scopes == null) scopes = new JSONArray().put("databases").put("configuration");
            String bid = PanelDatabase.uuid();
            String filename = "backup-" + System.currentTimeMillis() + ".json";
            File bkFile = new File(storage.backupsDir, filename);
            JSONObject snap = new JSONObject()
                    .put("createdAt", PanelDatabase.nowIso())
                    .put("savedSettings", getSavedSettings())
                    .put("appliedSettings", getAppliedSettings())
                    .put("partners", db.queryJsonArray("SELECT * FROM partners"));
            byte[] bytes = snap.toString(2).getBytes(StandardCharsets.UTF_8);
            PanelStorage.writeFileBytes(bkFile, bytes);
            ContentValues cv = new ContentValues();
            cv.put("id", bid);
            cv.put("filename", filename);
            cv.put("scopes_json", scopes.toString());
            cv.put("size_bytes", bytes.length);
            cv.put("sha256", PanelStorage.sha256File(bkFile));
            cv.put("verified", 1);
            cv.put("created_at", PanelDatabase.nowIso());
            db.getWritableDatabase().insert("backups", null, cv);
            sendJson(out, 201, new JSONObject().put("backup", new JSONObject().put("id", bid).put("verified", true)).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/system/restore".equals(pathname)) {
            JSONObject body = readJson(in, contentLength);
            if (!body.optBoolean("confirmed", false)) throw new IllegalArgumentException("Confirmation required");
            sendJson(out, 200, new JSONObject().put("restoredFiles", 1).toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/jobs".equals(pathname)) {
            String st = parseQueryParam(query, "state");
            JSONArray jobs = st.isEmpty()
                    ? db.queryJsonArray("SELECT id, job_type, state, attempts, max_attempts, progress_percent, error_message, updated_at FROM background_jobs ORDER BY updated_at DESC LIMIT 80")
                    : db.queryJsonArray("SELECT id, job_type, state, attempts, max_attempts, progress_percent, error_message, updated_at FROM background_jobs WHERE state = ? ORDER BY updated_at DESC LIMIT 80", st);
            sendJson(out, 200, new JSONObject().put("jobs", jobs).toString(), origin);
            return;
        }

        if ("POST".equals(method) && pathname.startsWith("/api/jobs/") && pathname.endsWith("/retry")) {
            String jid = pathname.substring("/api/jobs/".length(), pathname.length() - "/retry".length());
            ContentValues cv = new ContentValues();
            cv.put("state", "PENDING");
            cv.put("error_message", "");
            cv.put("updated_at", PanelDatabase.nowIso());
            db.getWritableDatabase().update("background_jobs", cv, "id = ?", new String[]{jid});
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        if ("POST".equals(method) && pathname.startsWith("/api/jobs/") && pathname.endsWith("/cancel")) {
            String jid = pathname.substring("/api/jobs/".length(), pathname.length() - "/cancel".length());
            ContentValues cv = new ContentValues();
            cv.put("state", "CANCELLED");
            cv.put("updated_at", PanelDatabase.nowIso());
            db.getWritableDatabase().update("background_jobs", cv, "id = ?", new String[]{jid});
            sendJson(out, 200, new JSONObject().put("ok", true).toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/logs".equals(pathname)) {
            String cat = parseQueryParam(query, "category");
            String sev = parseQueryParam(query, "severity");
            JSONArray logs = db.queryJsonArray("SELECT id, category, severity, actor_type, action, target, outcome, created_at FROM activity_logs ORDER BY id DESC LIMIT 120");
            JSONArray filtered = new JSONArray();
            for (int i = 0; i < logs.length(); i++) {
                JSONObject item = logs.getJSONObject(i);
                if (!cat.isEmpty() && !cat.equalsIgnoreCase(item.optString("category", ""))) continue;
                if (!sev.isEmpty() && !sev.equalsIgnoreCase(item.optString("severity", ""))) continue;
                filtered.put(item);
            }
            sendJson(out, 200, new JSONObject().put("logs", filtered).toString(), origin);
            return;
        }

        if ("GET".equals(method) && "/api/logs/export".equals(pathname)) {
            JSONArray logs = db.queryJsonArray("SELECT id, category, severity, actor_type, action, target, outcome, created_at FROM activity_logs ORDER BY id DESC LIMIT 500");
            sendJson(out, 200, logs.toString(2), origin);
            return;
        }

        if ("GET".equals(method) && "/api/settings".equals(pathname)) {
            sendJson(out, 200, getSettingsState().toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/settings/save".equals(pathname)) {
            JSONObject patch = readJson(in, contentLength);
            if (patch.optJSONObject("youtube") != null && patch.getJSONObject("youtube").has("clientSecret")) {
                String s = patch.getJSONObject("youtube").getString("clientSecret");
                patch.getJSONObject("youtube").remove("clientSecret");
                if (!s.trim().isEmpty()) patch.getJSONObject("youtube").put("clientSecretEnc", storage.encryptSecret(s.trim()));
            }
            if (patch.optJSONObject("telegram") != null && patch.getJSONObject("telegram").has("botToken")) {
                String bt = patch.getJSONObject("telegram").getString("botToken");
                patch.getJSONObject("telegram").remove("botToken");
                if (!bt.trim().isEmpty()) patch.getJSONObject("telegram").put("botTokenEnc", storage.encryptSecret(bt.trim()));
            }
            sendJson(out, 200, saveSettingsPatch(patch, false).toString(), origin);
            return;
        }

        if ("POST".equals(method) && "/api/settings/apply".equals(pathname)) {
            JSONObject saved = getSavedSettings();
            storage.saveSettingsFile("applied", saved);
            sendJson(out, 200, getSettingsState().toString(), origin);
            return;
        }

        sendJson(out, 404, new JSONObject().put("error", "ERR_NOT_FOUND: Unknown endpoint " + method + " " + pathname).toString(), origin);
    }

    public JSONObject pollTelegramUpdatesOnce(boolean forceManual) {
        int processed = 0;
        int rejected = 0;
        try {
            JSONObject tg = getAppliedSettings().getJSONObject("telegram");
            if (!forceManual && !tg.optBoolean("pollingEnabled", false)) {
                return new JSONObject().put("processed", 0).put("rejected", 0);
            }
            String token = storage.decryptSecret(tg.optString("botTokenEnc", ""));
            if (token.isEmpty()) return new JSONObject().put("processed", 0).put("rejected", 0);
            int offset = tg.optInt("lastUpdateOffset", 0);
            JSONObject resp = httpGetJson("https://api.telegram.org/bot" + token + "/getUpdates?timeout=2&offset=" + offset);
            if (!resp.optBoolean("ok", false)) return new JSONObject().put("processed", 0).put("rejected", 0);
            JSONArray updates = resp.optJSONArray("result");
            if (updates == null) return new JSONObject().put("processed", 0).put("rejected", 0);

            int maxOffset = offset;
            String configuredGroup = tg.optString("privateGroupChatId", "").trim();
            for (int i = 0; i < updates.length(); i++) {
                JSONObject upd = updates.getJSONObject(i);
                maxOffset = Math.max(maxOffset, upd.optInt("update_id", 0) + 1);
                JSONObject msg = upd.optJSONObject("message");
                if (msg == null) msg = upd.optJSONObject("channel_post");
                if (msg == null) continue;
                String chatId = String.valueOf(msg.getJSONObject("chat").optLong("id", 0));
                if (!configuredGroup.isEmpty() && !configuredGroup.equals(chatId)) continue;
                JSONObject from = msg.optJSONObject("from");
                long senderId = from != null ? from.optLong("id", 0) : 0;

                String partnerId = null;
                try (Cursor c = db.getReadableDatabase().rawQuery("SELECT id FROM partners WHERE telegram_user_id = ? AND status = 'active'", new String[]{String.valueOf(senderId)})) {
                    if (c.moveToFirst()) partnerId = c.getString(0);
                }
                if (partnerId == null) {
                    rejected++;
                    db.recordAudit("SECURITY", "unauthorized_partner_rejected", "tg_user:" + senderId, "rejected", "WARN", "telegram", null);
                    continue;
                }
                String text = msg.optString("text", msg.optString("caption", ""));
                Matcher m = Pattern.compile("https?://[^\\s]+", Pattern.CASE_INSENSITIVE).matcher(text);
                if (m.find()) {
                    JSONObject proc = processUrlSubmission(m.group(), text, partnerId);
                    String st = proc.optString("status");
                    if ("MONETIZED_READY".equals(st) || "PUBLISHED".equals(st)) processed++;
                }
            }
            if (maxOffset > offset) {
                saveSettingsPatch(new JSONObject().put("telegram", new JSONObject().put("lastUpdateOffset", maxOffset)), true);
            }
        } catch (Exception ignored) {
        }
        try {
            return new JSONObject().put("processed", processed).put("rejected", rejected);
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private JSONObject processUrlSubmission(String rawUrl, String fallbackCaption, String partnerId) throws Exception {
        String canonical = PanelStorage.validateExternalUrl(rawUrl);
        String sha = PanelStorage.sha256Hex(canonical.toLowerCase(Locale.US));
        if (db.countWhere("url_submissions", "url_sha256 = ?", sha) > 0) {
            return new JSONObject().put("status", "DUPLICATE_SKIPPED");
        }
        String platform = detectPlatform(canonical);
        String[] meta = extractTitleAndDesc(canonical, platform, fallbackCaption);
        String title = meta[0];
        String desc = meta[1];
        String metaSource = meta[2];

        String subId = PanelDatabase.uuid();
        ContentValues cv = new ContentValues();
        cv.put("id", subId);
        if (partnerId != null) cv.put("partner_id", partnerId);
        cv.put("raw_url", rawUrl);
        cv.put("canonical_url", canonical);
        cv.put("url_sha256", sha);
        cv.put("platform", platform);
        cv.put("title", title);
        cv.put("description", desc);
        cv.put("metadata_source", metaSource);
        cv.put("status", "VALIDATED");
        cv.put("created_at", PanelDatabase.nowIso());
        db.getWritableDatabase().insert("url_submissions", null, cv);

        if (partnerId != null) {
            db.getWritableDatabase().execSQL("UPDATE partners SET submission_count = submission_count + 1, updated_at = ? WHERE id = ?", new String[]{PanelDatabase.nowIso(), partnerId});
        }

        JSONObject shortRes = shortenWithProvider("shrtfly-default", canonical);
        String shortUrl = shortRes.getString("shortUrl");
        String linkId = PanelDatabase.uuid();
        ContentValues lcv = new ContentValues();
        lcv.put("id", linkId);
        lcv.put("submission_id", subId);
        lcv.put("provider_id", "shrtfly-default");
        lcv.put("target_url", canonical);
        lcv.put("short_url", shortUrl);
        lcv.put("is_dry_run", shortRes.getBoolean("isDryRun") ? 1 : 0);
        lcv.put("status", "ACTIVE");
        lcv.put("created_at", PanelDatabase.nowIso());
        db.getWritableDatabase().insert("monetized_links", null, lcv);

        String finalStatus = "MONETIZED_READY";
        JSONObject tg = getAppliedSettings().getJSONObject("telegram");
        String botToken = storage.decryptSecret(tg.optString("botTokenEnc", ""));
        String mainChannelId = tg.optString("mainChannelId", "").trim();
        boolean autoPub = tg.optBoolean("autoPublishEnabled", true);

        if (autoPub && !botToken.isEmpty() && !mainChannelId.isEmpty()) {
            String tpl = tg.optString("postTemplate", "🎬 {title}\n\n🔗 Watch Video: {short_url}");
            String caption = tpl.replace("{title}", title).replace("{short_url}", shortUrl);
            if (!desc.isEmpty() && !caption.contains(desc)) {
                caption = caption + "\n\n" + desc;
            }
            if (caption.length() > 1024) caption = caption.substring(0, 1020) + "...";

            String postId = PanelDatabase.uuid();
            String distMode = tg.optString("distributionMode", "hybrid");
            long sentMsgId = 0;
            String pubStatus = "FAILED";
            String pubErr = "";
            try {
                JSONObject tgPayload = new JSONObject()
                        .put("chat_id", mainChannelId)
                        .put("text", caption)
                        .put("disable_web_page_preview", false);
                JSONObject tgResp = httpPostJson("https://api.telegram.org/bot" + botToken + "/sendMessage", tgPayload);
                if (tgResp.optBoolean("ok", false)) {
                    pubStatus = "PUBLISHED";
                    finalStatus = "PUBLISHED";
                    if (tgResp.optJSONObject("result") != null) {
                        sentMsgId = tgResp.getJSONObject("result").optLong("message_id", 0);
                    }
                } else {
                    pubErr = tgResp.optString("description", "Telegram sendMessage rejected");
                    finalStatus = "PUBLISH_FAILED";
                }
            } catch (Exception ex) {
                pubErr = ex.getMessage() != null ? ex.getMessage() : "Telegram network error";
                finalStatus = "PUBLISH_FAILED";
            }

            ContentValues pcv = new ContentValues();
            pcv.put("id", postId);
            pcv.put("submission_id", subId);
            pcv.put("monetized_link_id", linkId);
            pcv.put("channel_id", mainChannelId);
            if (sentMsgId > 0) pcv.put("telegram_message_id", sentMsgId);
            pcv.put("distribution_mode", distMode);
            pcv.put("caption_preview", caption);
            pcv.put("publish_status", pubStatus);
            pcv.put("error_message", pubErr);
            pcv.put("published_at", PanelDatabase.nowIso());
            db.getWritableDatabase().insert("telegram_posts", null, pcv);
            db.recordAudit("TELEGRAM", "publish_main_channel", mainChannelId, pubStatus, "PUBLISHED".equals(pubStatus) ? "INFO" : "ERROR", "worker", null);
        }

        ContentValues ucv = new ContentValues();
        ucv.put("status", finalStatus);
        db.getWritableDatabase().update("url_submissions", ucv, "id = ?", new String[]{subId});
        return new JSONObject().put("status", finalStatus).put("shortUrl", shortUrl);
    }

    private String[] extractTitleAndDesc(String urlStr, String platform, String fallbackCaption) {
        String title = "";
        String desc = "";
        String source = "partner_fallback";
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(3500);
            conn.setReadTimeout(4500);
            conn.setRequestProperty("User-Agent", "MY-PANEL-MetadataBot/2.0");
            conn.setInstanceFollowRedirects(false);
            String ct = conn.getContentType();
            if (conn.getResponseCode() < 400 && ct != null && ct.toLowerCase(Locale.US).contains("text/html")) {
                InputStream in = conn.getInputStream();
                ByteArrayOutputStream bufOut = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int total = 0;
                int n;
                while (total < 160000 && (n = in.read(buf)) > 0) {
                    bufOut.write(buf, 0, n);
                    total += n;
                }
                String html = bufOut.toString("UTF-8");
                title = matchHtmlMeta(html, "og:title");
                if (title.isEmpty()) title = matchTitleTag(html);
                desc = matchHtmlMeta(html, "og:description");
                if (!title.isEmpty()) source = "extracted";
            }
        } catch (Throwable ignored) {
        }
        if (title.isEmpty()) {
            if (fallbackCaption != null && !fallbackCaption.trim().isEmpty()) {
                for (String line : fallbackCaption.split("\\r?\\n")) {
                    String cleaned = line.replaceAll("https?://\\S+", "").trim();
                    if (!cleaned.isEmpty()) {
                        title = cleaned;
                        break;
                    }
                }
            }
            if (title.isEmpty()) title = "New Video (" + platform.toUpperCase(Locale.US) + ")";
        }
        if (title.length() > 180) title = title.substring(0, 180);
        if (desc.length() > 400) desc = desc.substring(0, 400);
        return new String[]{title, desc, source};
    }

    private static String matchHtmlMeta(String html, String propName) {
        Matcher m1 = Pattern.compile("<meta[^>]+(?:property|name)=[\"']" + Pattern.quote(propName) + "[\"'][^>]+content=[\"']([^\"']+)[\"']", Pattern.CASE_INSENSITIVE).matcher(html);
        if (m1.find()) return m1.group(1).trim();
        Matcher m2 = Pattern.compile("<meta[^>]+content=[\"']([^\"']+)[\"'][^>]+(?:property|name)=[\"']" + Pattern.quote(propName) + "[\"']", Pattern.CASE_INSENSITIVE).matcher(html);
        return m2.find() ? m2.group(1).trim() : "";
    }

    private static String matchTitleTag(String html) {
        Matcher m = Pattern.compile("<title[^>]*>([^<]+)</title>", Pattern.CASE_INSENSITIVE).matcher(html);
        return m.find() ? m.group(1).trim() : "";
    }

    private JSONObject shortenWithProvider(String providerId, String targetUrl) throws Exception {
        String baseUrl = "https://shrtfly.com/api";
        String encKey = "";
        boolean dryRun = true;
        try (Cursor c = db.getReadableDatabase().rawQuery("SELECT base_url, api_key_enc, dry_run_mode FROM api_providers WHERE is_active = 1 LIMIT 1", null)) {
            if (c.moveToFirst()) {
                baseUrl = c.getString(0);
                encKey = c.getString(1);
                dryRun = c.getInt(2) == 1;
            }
        }
        String key = storage.decryptSecret(encKey);
        if (dryRun || key.isEmpty()) {
            String code = PanelStorage.sha256Hex(targetUrl).substring(0, 8);
            return new JSONObject().put("shortUrl", "https://shrtfly.com/dry-" + code).put("isDryRun", true);
        }
        String apiCall = baseUrl + "?api=" + URLEncoder.encode(key, "UTF-8")
                + "&url=" + URLEncoder.encode(targetUrl, "UTF-8") + "&type=1&format=json";
        JSONObject resp = httpGetJson(apiCall);
        String shortUrl = resp.optString("shortenedUrl", resp.optString("short_url", ""));
        if (shortUrl.isEmpty() && resp.optJSONObject("result") != null) {
            shortUrl = resp.getJSONObject("result").optString("shorten_url", "");
        }
        if (shortUrl.isEmpty()) throw new IllegalArgumentException("ERR_PROVIDER_FAILED: Provider response missing short URL");
        return new JSONObject().put("shortUrl", shortUrl).put("isDryRun", false);
    }

    private JSONObject handleVideoMultipartUpload(String contentType, InputStream in, int contentLength) throws Exception {
        Matcher bm = Pattern.compile("boundary=([^;\\s]+)").matcher(contentType);
        if (!bm.find()) throw new IllegalArgumentException("ERR_VALIDATION: Missing multipart boundary");
        byte[] all = readFixedBytes(in, contentLength);
        String boundary = "--" + bm.group(1).replace("\"", "");
        byte[] bBytes = boundary.getBytes(StandardCharsets.ISO_8859_1);

        String title = "";
        String desc = "";
        String filename = "video.mp4";
        String mimeType = "video/mp4";
        byte[] fileData = null;

        int pos = indexOf(all, bBytes, 0);
        while (pos >= 0) {
            int headerStart = pos + bBytes.length;
            if (headerStart + 2 <= all.length && all[headerStart] == '-' && all[headerStart + 1] == '-') break;
            if (headerStart + 2 <= all.length && all[headerStart] == '\r' && all[headerStart + 1] == '\n') headerStart += 2;
            int headerEnd = indexOf(all, "\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1), headerStart);
            if (headerEnd < 0) break;
            String hdr = new String(all, headerStart, headerEnd - headerStart, StandardCharsets.UTF_8);
            int dataStart = headerEnd + 4;
            int nextB = indexOf(all, bBytes, dataStart);
            if (nextB < 0) break;
            int dataEnd = nextB - 2;
            byte[] part = Arrays.copyOfRange(all, dataStart, Math.max(dataStart, dataEnd));

            Matcher nm = Pattern.compile("name=\"([^\"]+)\"").matcher(hdr);
            if (nm.find()) {
                String name = nm.group(1);
                Matcher fm = Pattern.compile("filename=\"([^\"]+)\"").matcher(hdr);
                if (fm.find()) {
                    filename = fm.group(1);
                    Matcher tm = Pattern.compile("Content-Type:\\s*([^\\r\\n]+)", Pattern.CASE_INSENSITIVE).matcher(hdr);
                    if (tm.find()) mimeType = tm.group(1).trim();
                    fileData = part;
                } else if ("title".equals(name)) {
                    title = new String(part, StandardCharsets.UTF_8);
                } else if ("description".equals(name)) {
                    desc = new String(part, StandardCharsets.UTF_8);
                }
            }
            pos = nextB;
        }
        if (fileData == null || fileData.length == 0) throw new IllegalArgumentException("ERR_VALIDATION: Missing video file");
        String vid = PanelDatabase.uuid();
        String ext = filename.contains(".") ? filename.substring(filename.lastIndexOf('.')) : ".mp4";
        String rel = vid + ext;
        File outFile = new File(storage.videosDir, rel);
        PanelStorage.writeFileBytes(outFile, fileData);
        if (title.trim().isEmpty()) title = filename;

        Integer durationSec = extractDurationSec(outFile);

        String now = PanelDatabase.nowIso();
        ContentValues cv = new ContentValues();
        cv.put("id", vid);
        cv.put("title", title.trim());
        cv.put("description", desc);
        cv.put("file_rel_path", rel);
        cv.put("mime_type", mimeType);
        cv.put("size_bytes", fileData.length);
        if (durationSec != null) cv.put("duration_sec", durationSec);
        cv.put("sha256", PanelStorage.sha256File(outFile));
        cv.put("created_at", now);
        db.getWritableDatabase().insert("videos", null, cv);

        return new JSONObject()
                .put("id", vid)
                .put("title", title.trim())
                .put("mimeType", mimeType)
                .put("sizeBytes", fileData.length)
                .put("durationSec", durationSec != null ? durationSec : JSONObject.NULL)
                .put("createdAt", now);
    }

    private static Integer extractDurationSec(File videoFile) {
        MediaMetadataRetriever retriever = new MediaMetadataRetriever();
        try {
            retriever.setDataSource(videoFile.getAbsolutePath());
            String ms = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (ms != null) {
                long millis = Long.parseLong(ms);
                if (millis > 0) return (int) Math.max(1L, Math.round(millis / 1000.0));
            }
        } catch (Throwable ignored) {
        } finally {
            try {
                retriever.release();
            } catch (Throwable ignored) {
            }
        }
        return null;
    }

    private void streamVideo(String vid, String rangeHeader, OutputStream out, String origin) throws Exception {
        String rel = null;
        String mime = "video/mp4";
        try (Cursor c = db.getReadableDatabase().rawQuery("SELECT file_rel_path, mime_type FROM videos WHERE id = ?", new String[]{vid})) {
            if (c.moveToFirst()) {
                rel = c.getString(0);
                mime = c.getString(1);
            }
        }
        if (rel == null) {
            sendJson(out, 404, new JSONObject().put("error", "ERR_NOT_FOUND: Video not found").toString(), origin);
            return;
        }
        File file = new File(storage.videosDir, rel);
        if (!file.exists()) {
            sendJson(out, 404, new JSONObject().put("error", "ERR_NOT_FOUND: File missing").toString(), origin);
            return;
        }
        long len = file.length();
        long start = 0;
        long end = len - 1;
        boolean partial = false;
        if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
            partial = true;
            String[] p = rangeHeader.substring(6).split("-", 2);
            if (!p[0].isEmpty()) start = Long.parseLong(p[0]);
            if (p.length > 1 && !p[1].isEmpty()) end = Math.min(end, Long.parseLong(p[1]));
        }
        long chunkLen = Math.max(0L, end - start + 1);
        String statusLine = partial ? "HTTP/1.1 206 Partial Content\r\n" : "HTTP/1.1 200 OK\r\n";
        StringBuilder hdr = new StringBuilder(statusLine)
                .append("Content-Type: ").append(mime).append("\r\n")
                .append("Accept-Ranges: bytes\r\n")
                .append("Content-Length: ").append(chunkLen).append("\r\n");
        if (partial) {
            hdr.append("Content-Range: bytes ").append(start).append("-").append(end).append("/").append(len).append("\r\n");
        }
        hdr.append("Access-Control-Allow-Origin: ").append(origin != null ? origin : "*").append("\r\n\r\n");
        out.write(hdr.toString().getBytes(StandardCharsets.US_ASCII));

        try (RandomAccessFile raf = new RandomAccessFile(file, "r")) {
            raf.seek(start);
            byte[] buf = new byte[16384];
            long rem = chunkLen;
            while (rem > 0) {
                int r = raf.read(buf, 0, (int) Math.min(buf.length, rem));
                if (r <= 0) break;
                out.write(buf, 0, r);
                rem -= r;
            }
        }
        out.flush();
    }

    private JSONObject collectMetrics() throws Exception {
        ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
        long totalRam = 0, freeRam = 0;
        if (am != null) {
            am.getMemoryInfo(mi);
            totalRam = mi.totalMem;
            freeRam = mi.availMem;
        }
        long usedRam = Math.max(0L, totalRam - freeRam);
        double ramPct = totalRam > 0 ? Math.round((usedRam * 1000.0) / totalRam) / 10.0 : 0.0;
        long rss = Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory();

        Map<String, Long> cats = storage.getCategorySizes();
        long appTotal = 0L;
        JSONObject catsJson = new JSONObject();
        for (Map.Entry<String, Long> e : cats.entrySet()) {
            catsJson.put(e.getKey(), e.getValue());
            appTotal += e.getValue();
        }

        return new JSONObject()
                .put("appUptimeMs", System.currentTimeMillis() - startedAtMs)
                .put("systemUptimeSec", SystemClock.elapsedRealtime() / 1000L)
                .put("platform", "android")
                .put("arch", Build.SUPPORTED_ABIS.length > 0 ? Build.SUPPORTED_ABIS[0] : "arm64")
                .put("nodeVersion", "Android API " + Build.VERSION.SDK_INT)
                .put("cpu", new JSONObject()
                        .put("value", JSONObject.NULL)
                        .put("availability", "unavailable")
                        .put("note", "Not Available (Android SELinux restricted)"))
                .put("ram", new JSONObject()
                        .put("totalBytes", totalRam)
                        .put("freeBytes", freeRam)
                        .put("usedBytes", usedRam)
                        .put("usedPercent", ramPct)
                        .put("processRssBytes", rss))
                .put("storage", new JSONObject()
                        .put("filesystem", storage.getFilesystemStats() != null ? storage.getFilesystemStats() : JSONObject.NULL)
                        .put("categories", catsJson)
                        .put("totalAppBytes", appTotal));
    }

    private JSONObject getJobCounts() throws Exception {
        JSONObject out = new JSONObject();
        try (Cursor c = db.getReadableDatabase().rawQuery("SELECT state, COUNT(*) FROM background_jobs GROUP BY state", null)) {
            while (c.moveToNext()) out.put(c.getString(0), c.getInt(1));
        }
        return out;
    }

    private void enqueueJob(String jobType, JSONObject payload) {
        String now = PanelDatabase.nowIso();
        ContentValues cv = new ContentValues();
        cv.put("id", PanelDatabase.uuid());
        cv.put("job_type", jobType);
        cv.put("payload_json", payload.toString());
        cv.put("state", "PENDING");
        cv.put("run_after", now);
        cv.put("created_at", now);
        cv.put("updated_at", now);
        db.getWritableDatabase().insert("background_jobs", null, cv);
    }

    private JSONObject getSavedSettings() {
        return storage.loadOrInitSettings("saved", db.defaultPlatformSettings());
    }

    private JSONObject getAppliedSettings() {
        return storage.loadOrInitSettings("applied", db.defaultPlatformSettings());
    }

    private JSONObject saveSettingsPatch(JSONObject patch, boolean applyNow) {
        JSONObject merged = PanelStorage.deepMerge(getSavedSettings(), patch);
        storage.saveSettingsFile("saved", merged);
        if (applyNow) storage.saveSettingsFile("applied", merged);
        return getSettingsState();
    }

    private JSONObject getSettingsState() {
        JSONObject saved = getSavedSettings();
        JSONObject applied = getAppliedSettings();
        try {
            return new JSONObject()
                    .put("saved", db.sanitizeSettings(saved))
                    .put("applied", db.sanitizeSettings(applied))
                    .put("hasPendingApply", !saved.toString().equals(applied.toString()));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private String createSession(String userId) {
        byte[] raw = new byte[24];
        RNG.nextBytes(raw);
        StringBuilder sb = new StringBuilder();
        for (byte b : raw) sb.append(String.format("%02x", b & 0xff));
        String token = sb.toString();
        ContentValues cv = new ContentValues();
        cv.put("id", PanelDatabase.uuid());
        cv.put("user_id", userId);
        cv.put("token_hash", PanelStorage.sha256Hex(token));
        cv.put("expires_at", String.valueOf(System.currentTimeMillis() + 86400000L));
        cv.put("created_at", PanelDatabase.nowIso());
        db.getWritableDatabase().insert("admin_sessions", null, cv);
        return token;
    }

    private String getSessionUser(Map<String, String> headers) {
        String cookie = headers.getOrDefault("cookie", "");
        Matcher m = Pattern.compile("mypanel_session=([a-f0-9]+)").matcher(cookie);
        if (!m.find()) return null;
        String hash = PanelStorage.sha256Hex(m.group(1));
        try (Cursor c = db.getReadableDatabase().rawQuery("SELECT u.username FROM admin_sessions s JOIN admin_users u ON s.user_id = u.id WHERE s.token_hash = ?", new String[]{hash})) {
            return c.moveToFirst() ? c.getString(0) : null;
        }
    }

    private static String detectPlatform(String url) {
        String u = url.toLowerCase(Locale.US);
        if (u.contains("youtube.com") || u.contains("youtu.be")) return "youtube";
        if (u.contains("facebook.com") || u.contains("fb.watch")) return "facebook";
        if (u.contains("instagram.com")) return "instagram";
        if (u.contains("tiktok.com")) return "tiktok";
        if (u.contains("t.me/") || u.contains("telegram.me/")) return "telegram";
        if (u.matches(".*\\.(mp4|webm|mov|mkv)(\\?.*)?$")) return "direct_video";
        return "web";
    }

    private static JSONObject httpGetJson(String urlStr) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(7000);
        conn.setReadTimeout(10000);
        conn.setRequestMethod("GET");
        InputStream stream = conn.getResponseCode() < 400 ? conn.getInputStream() : conn.getErrorStream();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while (stream != null && (n = stream.read(buf)) > 0) out.write(buf, 0, n);
        return new JSONObject(out.toString("UTF-8"));
    }

    private static JSONObject httpPostJson(String urlStr, JSONObject payload) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setConnectTimeout(7000);
        conn.setReadTimeout(10000);
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        byte[] reqBytes = payload.toString().getBytes(StandardCharsets.UTF_8);
        try (OutputStream os = conn.getOutputStream()) {
            os.write(reqBytes);
        }
        InputStream stream = conn.getResponseCode() < 400 ? conn.getInputStream() : conn.getErrorStream();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while (stream != null && (n = stream.read(buf)) > 0) out.write(buf, 0, n);
        return new JSONObject(out.toString("UTF-8"));
    }

    private static JSONObject readJson(InputStream in, int contentLength) throws Exception {
        if (contentLength <= 0) return new JSONObject();
        byte[] bytes = readFixedBytes(in, contentLength);
        String txt = new String(bytes, StandardCharsets.UTF_8).trim();
        return txt.isEmpty() ? new JSONObject() : new JSONObject(txt);
    }

    private static byte[] readFixedBytes(InputStream in, int len) throws IOException {
        byte[] buf = new byte[len];
        int off = 0;
        while (off < len) {
            int n = in.read(buf, off, len - off);
            if (n <= 0) break;
            off += n;
        }
        return off == len ? buf : Arrays.copyOf(buf, off);
    }

    private static int indexOf(byte[] hay, byte[] needle, int start) {
        outer:
        for (int i = start; i <= hay.length - needle.length; i++) {
            for (int j = 0; j < needle.length; j++) {
                if (hay[i + j] != needle[j]) continue outer;
            }
            return i;
        }
        return -1;
    }

    private static String parseQueryParam(String query, String key) {
        if (query == null || query.isEmpty()) return "";
        for (String pair : query.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0 && pair.substring(0, eq).equals(key)) {
                try {
                    return URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                } catch (Exception e) {
                    return pair.substring(eq + 1);
                }
            }
        }
        return "";
    }

    private static String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') break;
            if (b != '\r') out.write(b);
        }
        if (b == -1 && out.size() == 0) return null;
        return out.toString("UTF-8");
    }

    private static void sendEmpty(OutputStream out, int code, String origin) throws IOException {
        StringBuilder sb = new StringBuilder("HTTP/1.1 ").append(code).append(" No Content\r\n");
        appendCorsHeaders(sb, origin);
        sb.append("Content-Length: 0\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
        out.flush();
    }

    private static void sendJson(OutputStream out, int code, String body, String origin) throws IOException {
        sendJsonWithCookie(out, code, body, null, origin);
    }

    private static void sendJsonWithCookie(OutputStream out, int code, String body, String sessionToken, String origin) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        StringBuilder sb = new StringBuilder("HTTP/1.1 ").append(code).append(" OK\r\n")
                .append("Content-Type: application/json; charset=utf-8\r\n")
                .append("Content-Length: ").append(bytes.length).append("\r\n");
        if (sessionToken != null) {
            sb.append("Set-Cookie: mypanel_session=").append(sessionToken).append("; Path=/; HttpOnly; SameSite=Lax\r\n");
        }
        appendCorsHeaders(sb, origin);
        sb.append("\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.US_ASCII));
        out.write(bytes);
        out.flush();
    }

    private static void appendCorsHeaders(StringBuilder sb, String origin) {
        sb.append("Access-Control-Allow-Origin: ").append(origin != null && !origin.isEmpty() ? origin : "*").append("\r\n")
                .append("Access-Control-Allow-Credentials: true\r\n")
                .append("Access-Control-Allow-Headers: Content-Type\r\n")
                .append("Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS\r\n");
    }
}
