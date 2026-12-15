package com.mypanel.app;

import android.content.Context;
import android.os.StatFs;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;

import javax.crypto.Cipher;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.net.InetAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

public final class PanelStorage {
    public final File rootDir;
    public final File videosDir;
    public final File thumbnailsDir;
    public final File databasesDir;
    public final File configDir;
    public final File logsDir;
    public final File backupsDir;
    public final File cacheDir;
    public final File metadataDir;
    public final File secretsDir;
    private final byte[] masterKey;
    private static final SecureRandom RNG = new SecureRandom();

    public PanelStorage(Context ctx) {
        this.rootDir = new File(ctx.getFilesDir(), "panel-data");
        this.videosDir = new File(rootDir, "videos");
        this.thumbnailsDir = new File(rootDir, "thumbnails");
        this.databasesDir = new File(rootDir, "databases");
        this.configDir = new File(rootDir, "configuration");
        this.logsDir = new File(rootDir, "logs");
        this.backupsDir = new File(rootDir, "backups");
        this.cacheDir = new File(rootDir, "cache");
        this.metadataDir = new File(rootDir, "metadata");
        this.secretsDir = new File(rootDir, "secrets");
        ensureDirs();
        this.masterKey = loadOrCreateMasterKey();
    }

    public void ensureDirs() {
        File[] dirs = {
                rootDir, videosDir, thumbnailsDir, databasesDir, configDir,
                logsDir, backupsDir, cacheDir, metadataDir, secretsDir
        };
        for (File d : dirs) {
            if (!d.exists()) {
                //noinspection ResultOfMethodCallIgnored
                d.mkdirs();
            }
        }
    }

    private byte[] loadOrCreateMasterKey() {
        File keyFile = new File(secretsDir, ".master.key");
        try {
            if (keyFile.exists() && keyFile.length() >= 32) {
                byte[] b = readFileBytes(keyFile);
                String hex = new String(b, StandardCharsets.UTF_8).trim();
                if (hex.length() == 64) {
                    return hexToBytes(hex);
                }
            }
            byte[] key = new byte[32];
            RNG.nextBytes(key);
            writeFileBytes(keyFile, bytesToHex(key).getBytes(StandardCharsets.UTF_8));
            return key;
        } catch (Exception e) {
            byte[] fallback = new byte[32];
            RNG.nextBytes(fallback);
            return fallback;
        }
    }

    public String encryptSecret(String plain) {
        if (plain == null || plain.isEmpty()) return "";
        try {
            byte[] iv = new byte[12];
            RNG.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(masterKey, "AES"), new GCMParameterSpec(128, iv));
            byte[] out = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            return Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(out, Base64.NO_WRAP);
        } catch (Exception e) {
            return "";
        }
    }

    public String decryptSecret(String cipherText) {
        if (cipherText == null || !cipherText.contains(":")) return "";
        try {
            String[] parts = cipherText.split(":", 2);
            byte[] iv = Base64.decode(parts[0], Base64.NO_WRAP);
            byte[] data = Base64.decode(parts[1], Base64.NO_WRAP);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(masterKey, "AES"), new GCMParameterSpec(128, iv));
            return new String(c.doFinal(data), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    public static String hashPassword(String password) {
        try {
            byte[] salt = new byte[16];
            RNG.nextBytes(salt);
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, 12000, 256);
            byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return bytesToHex(salt) + ":" + bytesToHex(hash);
        } catch (Exception e) {
            return sha256Hex(password);
        }
    }

    public static boolean verifyPassword(String password, String stored) {
        if (stored == null || !stored.contains(":")) return false;
        try {
            String[] parts = stored.split(":", 2);
            byte[] salt = hexToBytes(parts[0]);
            byte[] expected = hexToBytes(parts[1]);
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, 12000, 256);
            byte[] actual = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return MessageDigest.isEqual(expected, actual);
        } catch (Exception e) {
            return false;
        }
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return bytesToHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return "";
        }
    }

    public static String sha256File(File f) {
        try (FileInputStream in = new FileInputStream(f)) {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
            return bytesToHex(md.digest());
        } catch (Exception e) {
            return "";
        }
    }

    public static String maskSecret(String val) {
        if (val == null || val.isEmpty()) return "";
        if (val.length() <= 6) return "******";
        return val.substring(0, 3) + "***" + val.substring(val.length() - 3);
    }

    public static String redactText(String text) {
        if (text == null) return "";
        return text
                .replaceAll("bot[0-9]{6,}:[A-Za-z0-9_-]{20,}", "bot***:***")
                .replaceAll("(?i)(Bearer\\s+)[A-Za-z0-9._-]{12,}", "$1***")
                .replaceAll("(?i)([?&](?:api|key|token|secret)=)[^&\\s]+", "$1***");
    }

    public static String validateExternalUrl(String rawUrl) throws IllegalArgumentException {
        try {
            URI u = new URI(rawUrl.trim());
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase();
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                throw new IllegalArgumentException("ERR_SSRF_BLOCKED: Only http/https URLs are permitted");
            }
            String host = u.getHost();
            if (host == null || host.trim().isEmpty()) {
                throw new IllegalArgumentException("ERR_SSRF_BLOCKED: URL host missing");
            }
            String lh = host.toLowerCase();
            if ("localhost".equals(lh) || lh.endsWith(".local") || lh.endsWith(".internal")) {
                throw new IllegalArgumentException("ERR_SSRF_BLOCKED: Loopback/internal hostnames are blocked");
            }
            InetAddress[] addrs = InetAddress.getAllByName(host);
            for (InetAddress addr : addrs) {
                if (addr.isAnyLocalAddress() || addr.isLoopbackAddress() || addr.isLinkLocalAddress()
                        || addr.isSiteLocalAddress() || addr.isMulticastAddress()) {
                    throw new IllegalArgumentException("ERR_SSRF_BLOCKED: Private or loopback IP target blocked");
                }
                byte[] b = addr.getAddress();
                if (b.length == 4) {
                    int b0 = b[0] & 0xFF;
                    int b1 = b[1] & 0xFF;
                    // 100.64.0.0/10 CGNAT & 169.254.0.0/16 metadata
                    if ((b0 == 100 && b1 >= 64 && b1 <= 127) || (b0 == 169 && b1 == 254) || b0 == 0) {
                        throw new IllegalArgumentException("ERR_SSRF_BLOCKED: Reserved/CGNAT IP blocked");
                    }
                }
            }
            return u.toASCIIString();
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("ERR_SSRF_BLOCKED: Invalid URL (" + e.getMessage() + ")");
        }
    }

    public Map<String, Long> getCategorySizes() {
        Map<String, Long> map = new LinkedHashMap<>();
        map.put("videos", folderSize(videosDir));
        map.put("thumbnails", folderSize(thumbnailsDir));
        map.put("databases", folderSize(databasesDir));
        map.put("configuration", folderSize(configDir));
        map.put("logs", folderSize(logsDir));
        map.put("backups", folderSize(backupsDir));
        map.put("cache", folderSize(cacheDir));
        map.put("metadata", folderSize(metadataDir));
        return map;
    }

    public long folderSize(File dir) {
        if (dir == null || !dir.exists()) return 0L;
        if (dir.isFile()) return dir.length();
        long sum = 0L;
        File[] list = dir.listFiles();
        if (list != null) {
            for (File f : list) sum += folderSize(f);
        }
        return sum;
    }

    public JSONObject getFilesystemStats() {
        JSONObject obj = new JSONObject();
        try {
            StatFs sf = new StatFs(rootDir.getAbsolutePath());
            long total = sf.getTotalBytes();
            long free = sf.getAvailableBytes();
            obj.put("totalBytes", total);
            obj.put("freeBytes", free);
            obj.put("usedBytes", Math.max(0L, total - free));
        } catch (Exception ignored) {
            return null;
        }
        return obj;
    }

    public JSONObject loadOrInitSettings(String keyName, JSONObject defaults) {
        File f = new File(configDir, "settings." + keyName + ".json");
        try {
            if (f.exists()) {
                return deepMerge(defaults, new JSONObject(new String(readFileBytes(f), StandardCharsets.UTF_8)));
            }
            writeFileBytes(f, defaults.toString(2).getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
        }
        return defaults;
    }

    public void saveSettingsFile(String keyName, JSONObject data) {
        File f = new File(configDir, "settings." + keyName + ".json");
        try {
            writeFileBytes(f, data.toString(2).getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
        }
    }

    public static JSONObject deepMerge(JSONObject base, JSONObject patch) {
        JSONObject out = new JSONObject();
        try {
            JSONArray baseNames = base.names();
            if (baseNames != null) {
                for (int i = 0; i < baseNames.length(); i++) {
                    String k = baseNames.getString(i);
                    out.put(k, base.get(k));
                }
            }
            JSONArray patchNames = patch.names();
            if (patchNames != null) {
                for (int i = 0; i < patchNames.length(); i++) {
                    String k = patchNames.getString(i);
                    Object v = patch.get(k);
                    if (v instanceof JSONObject && out.opt(k) instanceof JSONObject) {
                        out.put(k, deepMerge(out.getJSONObject(k), (JSONObject) v));
                    } else {
                        out.put(k, v);
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    public static byte[] readFileBytes(File f) throws Exception {
        try (FileInputStream in = new FileInputStream(f);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    public static void writeFileBytes(File f, byte[] data) throws Exception {
        File tmp = new File(f.getParentFile(), f.getName() + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            out.write(data);
            out.getFD().sync();
        }
        if (f.exists()) {
            //noinspection ResultOfMethodCallIgnored
            f.delete();
        }
        if (!tmp.renameTo(f)) {
            try (FileOutputStream out = new FileOutputStream(f)) {
                out.write(data);
            }
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
        }
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) sb.append(String.format("%02x", b & 0xff));
        return sb.toString();
    }

    private static byte[] hexToBytes(String hex) {
        int len = hex.length();
        byte[] out = new byte[len / 2];
        for (int i = 0; i < len; i += 2) {
            out[i / 2] = (byte) ((Character.digit(hex.charAt(i), 16) << 4) + Character.digit(hex.charAt(i + 1), 16));
        }
        return Arrays.copyOf(out, out.length);
    }
}
