package com.mypanel.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public final class PanelBackendService extends Service {
    public static final String CHANNEL_ID = "my_panel_local_server";
    public static volatile boolean isServiceRunning = false;
    private static volatile PanelHttpServer sharedHttpServer = null;

    private PanelStorage storage;
    private PanelDatabase db;
    private PanelHttpServer httpServer;
    private ScheduledExecutorService workerScheduler;

    public static boolean isServerAlive() {
        return isServiceRunning && sharedHttpServer != null && sharedHttpServer.isRunning();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        storage = new PanelStorage(this);
        db = new PanelDatabase(this, storage);
        httpServer = new PanelHttpServer(this, storage, db);
        sharedHttpServer = httpServer;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification notification = buildNotification("Local Backend & Worker active on 127.0.0.1:4000");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(101, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(101, notification);
        }

        try {
            if (httpServer != null && httpServer.isRunning()) {
                isServiceRunning = true;
            } else {
                httpServer.start();
                isServiceRunning = httpServer.isRunning();
            }

            if (isServiceRunning && (workerScheduler == null || workerScheduler.isShutdown())) {
                workerScheduler = Executors.newSingleThreadScheduledExecutor();
                workerScheduler.scheduleWithFixedDelay(() -> {
                    try {
                        if (httpServer != null && httpServer.isRunning()) {
                            httpServer.pollTelegramUpdatesOnce(false);
                        }
                    } catch (Throwable ignored) {
                    }
                }, 10, 15, TimeUnit.SECONDS);
            }
        } catch (java.net.BindException e) {
            // Port already in use: if an existing MY PANEL backend is already healthy, treat as running.
            if (isLocalHealthOk()) {
                isServiceRunning = true;
                db.recordAudit("SYSTEM", "backend_service_already_running", "127.0.0.1:4000", "Existing healthy backend detected; skipped duplicate bind/start", "WARN", "service", null);
            } else {
                isServiceRunning = false;
                db.recordAudit("SYSTEM", "backend_service_start_error", "127.0.0.1:4000", "bind failed: " + e.getMessage(), "ERROR", "service", null);
            }
        } catch (Exception e) {
            String msg = e.getMessage() != null ? e.getMessage() : e.toString();
            String lower = msg.toLowerCase(java.util.Locale.US);
            if (msg.contains("EADDRINUSE") || lower.contains("address already in use")) {
                if (isLocalHealthOk()) {
                    isServiceRunning = true;
                    db.recordAudit("SYSTEM", "backend_service_already_running", "127.0.0.1:4000", "Existing healthy backend detected; skipped duplicate bind/start", "WARN", "service", null);
                    return START_STICKY;
                }
            }
            isServiceRunning = false;
            db.recordAudit("SYSTEM", "backend_service_start_error", "127.0.0.1:4000", msg, "ERROR", "service", null);
        }

        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        isServiceRunning = false;
        if (workerScheduler != null) {
            workerScheduler.shutdownNow();
        }
        if (httpServer != null) {
            httpServer.stop();
        }
        sharedHttpServer = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private boolean isLocalHealthOk() {
        try {
            java.net.HttpURLConnection conn = (java.net.HttpURLConnection) new java.net.URL("http://127.0.0.1:4000/api/health").openConnection();
            conn.setConnectTimeout(700);
            conn.setReadTimeout(700);
            conn.setRequestMethod("GET");
            int code = conn.getResponseCode();
            return code == 200;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "MY PANEL Local Server",
                    NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Keeps the offline-first local HTTP server & Telegram automation worker running");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private Notification buildNotification(String text) {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("MY PANEL Local Server")
                .setContentText(text)
                .setSmallIcon(android.R.drawable.stat_notify_sync)
                .setOngoing(true)
                .setContentIntent(pi)
                .build();
    }
}
