package com.mypanel.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(
        name = "PanelNative",
        permissions = {
                @Permission(
                        alias = "notifications",
                        strings = { Manifest.permission.POST_NOTIFICATIONS }
                ),
                @Permission(
                        alias = "mediaVideo",
                        strings = { Manifest.permission.READ_MEDIA_VIDEO }
                ),
                @Permission(
                        alias = "legacyStorage",
                        strings = {
                                Manifest.permission.READ_EXTERNAL_STORAGE,
                                Manifest.permission.WRITE_EXTERNAL_STORAGE
                        }
                )
        }
)
public final class PanelNativePlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void requestRuntimePermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33) {
            boolean notifOk = ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
            boolean mediaOk = ContextCompat.checkSelfPermission(getContext(), Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED;
            if (notifOk && mediaOk) {
                call.resolve(buildStatusObject());
                return;
            }
            requestPermissionForAliases(new String[]{"notifications", "mediaVideo"}, call, "onRuntimePermResult");
        } else if (Build.VERSION.SDK_INT >= 23) {
            boolean storageOk = ContextCompat.checkSelfPermission(getContext(), Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
            if (storageOk) {
                call.resolve(buildStatusObject());
                return;
            }
            requestPermissionForAlias("legacyStorage", call, "onRuntimePermResult");
        } else {
            call.resolve(buildStatusObject());
        }
    }

    @PermissionCallback
    private void onRuntimePermResult(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @SuppressLint("BatteryLife")
    @PluginMethod
    public void requestBatteryExemption(PluginCall call) {
        try {
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(ctx.getPackageName())) {
                    Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    i.setData(Uri.parse("package:" + ctx.getPackageName()));
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(i);
                }
            }
            call.resolve(buildStatusObject());
        } catch (Exception e) {
            call.resolve(buildStatusObject());
        }
    }

    @PluginMethod
    public void initializeStorageAndDatabase(PluginCall call) {
        getBridge().execute(() -> {
            try {
                PanelStorage storage = new PanelStorage(getContext());
                PanelDatabase db = new PanelDatabase(getContext(), storage);
                db.getWritableDatabase();
                db.close();
                JSObject res = new JSObject();
                res.put("ok", true);
                res.put("dataDir", storage.rootDir.getAbsolutePath());
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Storage/DB init failed: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void startLocalServer(PluginCall call) {
        getBridge().execute(() -> {
            try {
                // If a healthy backend is already running (e.g. previous service/process), avoid duplicate start noise.
                if (checkHealthEndpoint()) {
                    JSObject res = buildStatusObject();
                    res.put("ok", true);
                    res.put("serverUrl", "http://127.0.0.1:4000");
                    res.put("alreadyRunning", true);
                    call.resolve(res);
                    return;
                }

                Context ctx = getContext().getApplicationContext();
                Intent svcIntent = new Intent(ctx, PanelBackendService.class);
                ContextCompat.startForegroundService(ctx, svcIntent);

                boolean healthy = false;
                for (int i = 0; i < 25; i++) {
                    if (checkHealthEndpoint()) {
                        healthy = true;
                        break;
                    }
                    Thread.sleep(200);
                }

                JSObject res = buildStatusObject();
                res.put("ok", healthy);
                res.put("serverUrl", "http://127.0.0.1:4000");
                res.put("alreadyRunning", false);
                if (!healthy) {
                    res.put("warning", "Local service started but /api/health is not responding yet. If port 4000 is occupied by another process, stop it and retry.");
                }
                call.resolve(res);
            } catch (Exception e) {
                // Last-resort: if server is healthy despite exception, report success.
                if (checkHealthEndpoint()) {
                    JSObject res = buildStatusObject();
                    res.put("ok", true);
                    res.put("serverUrl", "http://127.0.0.1:4000");
                    res.put("alreadyRunning", true);
                    call.resolve(res);
                    return;
                }
                call.reject("Failed to start background server: " + e.getMessage(), e);
            }
        });
    }

    private boolean checkHealthEndpoint() {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL("http://127.0.0.1:4000/api/health").openConnection();
            conn.setConnectTimeout(600);
            conn.setReadTimeout(600);
            return conn.getResponseCode() == 200;
        } catch (Exception e) {
            return false;
        }
    }

    private JSObject buildStatusObject() {
        Context ctx = getContext();
        boolean notifGranted = Build.VERSION.SDK_INT < 33
                || getPermissionState("notifications") == PermissionState.GRANTED
                || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;

        boolean storageGranted = Build.VERSION.SDK_INT >= 33
                ? ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_MEDIA_VIDEO) == PackageManager.PERMISSION_GRANTED
                : (Build.VERSION.SDK_INT < 23 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED);

        boolean batteryUnrestricted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            batteryUnrestricted = pm == null || pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        }

        JSObject obj = new JSObject();
        obj.put("notificationsGranted", notifGranted);
        obj.put("storageGranted", storageGranted);
        obj.put("appPrivateStorageReady", true);
        obj.put("batteryUnrestricted", batteryUnrestricted);
        obj.put("foregroundServiceRunning", PanelBackendService.isServerAlive());
        obj.put("serverUrl", "http://127.0.0.1:4000");
        obj.put("sdkInt", Build.VERSION.SDK_INT);
        return obj;
    }
}
