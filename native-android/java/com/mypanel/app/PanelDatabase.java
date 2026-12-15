package com.mypanel.app;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import java.util.UUID;

public final class PanelDatabase extends SQLiteOpenHelper {
    public static final int MAX_ACTIVE_PARTNERS = 4;

    public PanelDatabase(Context ctx, PanelStorage storage) {
        super(ctx, new File(storage.databasesDir, "panel_platform.db").getAbsolutePath(), null, 1);
    }

    @Override
    public void onConfigure(SQLiteDatabase db) {
        super.onConfigure(db);
        db.enableWriteAheadLogging();
        db.setForeignKeyConstraintsEnabled(true);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE IF NOT EXISTS admin_users (id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS admin_sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT UNIQUE NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS videos (id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT DEFAULT '', file_rel_path TEXT NOT NULL, mime_type TEXT NOT NULL, size_bytes INTEGER NOT NULL, duration_sec INTEGER, sha256 TEXT NOT NULL, created_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS youtube_uploads (id TEXT PRIMARY KEY, video_id TEXT NOT NULL, youtube_video_id TEXT DEFAULT '', title TEXT NOT NULL, description TEXT DEFAULT '', privacy_status TEXT NOT NULL DEFAULT 'private' CHECK (privacy_status = 'private'), privacy_verified INTEGER NOT NULL DEFAULT 0, upload_status TEXT NOT NULL, processing_status TEXT DEFAULT 'unknown', bytes_uploaded INTEGER NOT NULL DEFAULT 0, total_bytes INTEGER NOT NULL DEFAULT 0, error_message TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS partners (id TEXT PRIMARY KEY, telegram_user_id INTEGER UNIQUE NOT NULL, telegram_username TEXT DEFAULT '', display_name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')), submission_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS url_submissions (id TEXT PRIMARY KEY, partner_id TEXT, telegram_chat_id TEXT DEFAULT '', telegram_message_id INTEGER, raw_url TEXT NOT NULL, canonical_url TEXT NOT NULL, url_sha256 TEXT UNIQUE NOT NULL, platform TEXT NOT NULL, title TEXT DEFAULT '', description TEXT DEFAULT '', thumbnail_rel_path TEXT DEFAULT '', metadata_source TEXT NOT NULL DEFAULT 'partner_fallback', status TEXT NOT NULL, error_message TEXT DEFAULT '', created_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS api_providers (id TEXT PRIMARY KEY, name TEXT NOT NULL, provider_type TEXT NOT NULL, base_url TEXT NOT NULL, auth_mode TEXT NOT NULL, api_key_enc TEXT DEFAULT '', config_json TEXT DEFAULT '{}', is_active INTEGER NOT NULL DEFAULT 1, dry_run_mode INTEGER NOT NULL DEFAULT 1, rate_limit_rpm INTEGER NOT NULL DEFAULT 30, last_verified_at TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS monetized_links (id TEXT PRIMARY KEY, submission_id TEXT, provider_id TEXT NOT NULL, target_url TEXT NOT NULL, short_url TEXT NOT NULL, is_dry_run INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'ACTIVE', raw_clicks INTEGER, valid_monetized_views INTEGER, reported_revenue_usd REAL, created_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS telegram_posts (id TEXT PRIMARY KEY, submission_id TEXT, monetized_link_id TEXT, channel_id TEXT NOT NULL, telegram_message_id INTEGER, distribution_mode TEXT NOT NULL, caption_preview TEXT NOT NULL, publish_status TEXT NOT NULL, error_message TEXT DEFAULT '', published_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS withdrawals (id TEXT PRIMARY KEY, amount REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'USD', payout_method TEXT NOT NULL, upi_id_enc TEXT DEFAULT '', upi_id_masked TEXT DEFAULT '', external_ref TEXT DEFAULT '', notes TEXT DEFAULT '', status TEXT NOT NULL DEFAULT 'PENDING', requested_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS background_jobs (id TEXT PRIMARY KEY, job_type TEXT NOT NULL, payload_json TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'PENDING', attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 3, progress_percent INTEGER NOT NULL DEFAULT 0, error_message TEXT DEFAULT '', run_after TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS activity_logs (id INTEGER PRIMARY KEY AUTOINCREMENT, category TEXT NOT NULL, severity TEXT NOT NULL, actor_type TEXT NOT NULL, action TEXT NOT NULL, target TEXT DEFAULT '', outcome TEXT NOT NULL, metadata_json TEXT DEFAULT '{}', created_at TEXT NOT NULL)");
        db.execSQL("CREATE TABLE IF NOT EXISTS backups (id TEXT PRIMARY KEY, filename TEXT NOT NULL, scopes_json TEXT NOT NULL, size_bytes INTEGER NOT NULL, sha256 TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)");

        seedDefaults(db);
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {
    }

    public static String nowIso() {
        SimpleDateFormat sdf = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
        return sdf.format(new Date());
    }

    public static String uuid() {
        return UUID.randomUUID().toString();
    }

    private void seedDefaults(SQLiteDatabase db) {
        try (Cursor c = db.rawQuery("SELECT COUNT(*) FROM api_providers", null)) {
            if (c.moveToFirst() && c.getInt(0) == 0) {
                String now = nowIso();
                ContentValues cv = new ContentValues();
                cv.put("id", "shrtfly-default");
                cv.put("name", "ShrtFly (Candidate Adapter)");
                cv.put("provider_type", "shrtfly_candidate");
                cv.put("base_url", "https://shrtfly.com/api");
                cv.put("auth_mode", "query_api");
                cv.put("api_key_enc", "");
                cv.put("config_json", "{\"type\":1,\"supportsStatsApi\":false}");
                cv.put("is_active", 1);
                cv.put("dry_run_mode", 1);
                cv.put("rate_limit_rpm", 30);
                cv.put("last_verified_at", "");
                cv.put("created_at", now);
                cv.put("updated_at", now);
                db.insert("api_providers", null, cv);
            }
        }
    }

    public void recordAudit(String category, String action, String target, String outcome, String severity, String actorType, JSONObject meta) {
        ContentValues cv = new ContentValues();
        cv.put("category", category.toUpperCase(Locale.US));
        cv.put("severity", severity.toUpperCase(Locale.US));
        cv.put("actor_type", actorType);
        cv.put("action", PanelStorage.redactText(action));
        cv.put("target", PanelStorage.redactText(target == null ? "" : target));
        cv.put("outcome", PanelStorage.redactText(outcome));
        cv.put("metadata_json", PanelStorage.redactText(meta != null ? meta.toString() : "{}"));
        cv.put("created_at", nowIso());
        getWritableDatabase().insert("activity_logs", null, cv);
    }

    public int countRows(String table) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT COUNT(*) FROM " + table, null)) {
            return c.moveToFirst() ? c.getInt(0) : 0;
        }
    }

    public int countWhere(String table, String whereClause, String... args) {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT COUNT(*) FROM " + table + " WHERE " + whereClause, args)) {
            return c.moveToFirst() ? c.getInt(0) : 0;
        }
    }

    public JSONObject defaultPlatformSettings() {
        try {
            JSONObject root = new JSONObject();
            root.put("general", new JSONObject()
                    .put("platformName", "MY PANEL")
                    .put("frontendPort", 3000)
                    .put("backendPort", 4000)
                    .put("publicBaseUrl", "http://127.0.0.1:4000")
                    .put("maxVideoSizeMb", 500)
                    .put("confirmDestructiveActions", true));
            root.put("appearance", new JSONObject()
                    .put("colorMode", "light")
                    .put("theme", "rose-prism")
                    .put("accent", "pink")
                    .put("glassmorphism", true)
                    .put("compactLayout", false)
                    .put("animationsEnabled", true)
                    .put("uiSoundsEnabled", true));
            root.put("security", new JSONObject()
                    .put("requireAuthOnLocalhost", false)
                    .put("strictSsrfProtection", true)
                    .put("maskSecretsInLogs", true)
                    .put("sessionTtlHours", 24));
            root.put("telegram", new JSONObject()
                    .put("pollingEnabled", false)
                    .put("botTokenEnc", "")
                    .put("privateGroupChatId", "")
                    .put("mainChannelId", "")
                    .put("distributionMode", "hybrid")
                    .put("postTemplate", "🎬 {title}\n\n🔗 Watch Video: {short_url}")
                    .put("autoPublishEnabled", true)
                    .put("lastUpdateOffset", 0));
            root.put("youtube", new JSONObject()
                    .put("clientId", "")
                    .put("clientSecretEnc", "")
                    .put("refreshTokenEnc", "")
                    .put("accessTokenEnc", "")
                    .put("redirectUri", "http://127.0.0.1:4000/api/youtube/callback")
                    .put("chunkSizeMb", 8));
            root.put("storage", new JSONObject()
                    .put("lowStorageWarningPercent", 85)
                    .put("autoCleanTempCache", false));
            return root;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    public JSONObject sanitizeSettings(JSONObject s) {
        try {
            JSONObject out = new JSONObject(s.toString());
            JSONObject tg = out.getJSONObject("telegram");
            String bt = tg.optString("botTokenEnc", "");
            tg.put("hasBotToken", !bt.isEmpty());
            tg.put("botTokenEnc", bt.isEmpty() ? "" : "******** (encrypted)");

            JSONObject yt = out.getJSONObject("youtube");
            String cs = yt.optString("clientSecretEnc", "");
            String rt = yt.optString("refreshTokenEnc", "");
            yt.put("hasClientSecret", !cs.isEmpty());
            yt.put("hasRefreshToken", !rt.isEmpty());
            yt.put("clientSecretEnc", cs.isEmpty() ? "" : "******** (encrypted)");
            yt.put("refreshTokenEnc", rt.isEmpty() ? "" : "******** (encrypted)");
            yt.put("accessTokenEnc", yt.optString("accessTokenEnc", "").isEmpty() ? "" : "********");
            return out;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    public JSONObject getCombinedEarnings() {
        JSONObject out = new JSONObject();
        try {
            SQLiteDatabase db = getReadableDatabase();
            String provName = "ShrtFly (Candidate Adapter)";
            try (Cursor c = db.rawQuery("SELECT name FROM api_providers WHERE is_active = 1 LIMIT 1", null)) {
                if (c.moveToFirst()) provName = c.getString(0);
            }
            int linkCount = countRows("monetized_links");
            double paidWithdrawals = 0.0;
            try (Cursor c = db.rawQuery("SELECT COALESCE(SUM(amount), 0) FROM withdrawals WHERE status = 'PAID'", null)) {
                if (c.moveToFirst()) paidWithdrawals = c.getDouble(0);
            }
            out.put("centralAccountProvider", provName);
            out.put("statsApiSupported", false);
            out.put("combinedBalanceUsd", JSONObject.NULL);
            out.put("combinedRevenueUsd", JSONObject.NULL);
            out.put("totalRawClicks", JSONObject.NULL);
            out.put("totalValidMonetizedViews", JSONObject.NULL);
            out.put("totalMonetizedLinks", linkCount);
            out.put("totalPaidWithdrawalsUsd", paidWithdrawals);
            out.put("availabilityMessage", "ShrtFly public developer API supports link shortening only; check balance & valid views on your ShrtFly Publisher Dashboard.");
        } catch (Exception ignored) {
        }
        return out;
    }

    public JSONArray queryJsonArray(String sql, String... args) {
        JSONArray arr = new JSONArray();
        try (Cursor c = getReadableDatabase().rawQuery(sql, args)) {
            String[] cols = c.getColumnNames();
            while (c.moveToNext()) {
                JSONObject row = new JSONObject();
                for (int i = 0; i < cols.length; i++) {
                    int t = c.getType(i);
                    if (t == Cursor.FIELD_TYPE_NULL) row.put(cols[i], JSONObject.NULL);
                    else if (t == Cursor.FIELD_TYPE_INTEGER) row.put(cols[i], c.getLong(i));
                    else if (t == Cursor.FIELD_TYPE_FLOAT) row.put(cols[i], c.getDouble(i));
                    else row.put(cols[i], c.getString(i));
                }
                arr.put(row);
            }
        } catch (Exception ignored) {
        }
        return arr;
    }
}
