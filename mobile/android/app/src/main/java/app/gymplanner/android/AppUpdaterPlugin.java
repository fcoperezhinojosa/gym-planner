package app.gymplanner.android;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Puente Capacitor (window.Capacitor.Plugins.AppUpdater) para comprobar la versión instalada
 * de la APK Android, descargar una nueva APK con progreso en vivo y lanzar el instalador nativo
 * con un solo toque.
 */
@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String UPDATES_DIR_NAME = "updates";
    private static final String APK_FILE_NAME = "gym-planner-update.apk";
    private static final String APK_PART_FILE_NAME = "gym-planner-update.apk.part";
    private static final String APK_MIME_TYPE = "application/vnd.android.package-archive";
    private static final long STALE_APK_AGE_MS = 24L * 60L * 60L * 1000L;
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int MAX_REDIRECTS = 5;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @Override
    public void load() {
        super.load();
        cleanupStaleCachedApk();
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        call.resolve(buildAppInfoObject());
    }

    @PluginMethod
    public void requestInstallPermission(PluginCall call) {
        boolean granted = canRequestPackageInstalls();
        boolean openedSettings = false;
        if (!granted) {
            openedSettings = openUnknownSourcesSettings();
        }
        JSObject res = new JSObject();
        res.put("granted", granted);
        res.put("openedSettings", openedSettings);
        call.resolve(res);
    }

    @PluginMethod
    public void installPendingApk(PluginCall call) {
        JSObject res = new JSObject();
        File apkFile = getCachedApkFile();
        if (!isValidCachedApk(apkFile)) {
            res.put("launched", false);
            res.put("reason", "no_pending_apk");
            call.resolve(res);
            return;
        }
        if (!canRequestPackageInstalls()) {
            openUnknownSourcesSettings();
            res.put("launched", false);
            res.put("reason", "permission_required");
            call.resolve(res);
            return;
        }
        boolean launched = launchApkInstaller(apkFile);
        res.put("launched", launched);
        if (!launched) {
            res.put("reason", "installer_failed");
        }
        call.resolve(res);
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (!isAllowedDownloadUrl(rawUrl)) {
            call.reject("invalid_url");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(rawUrl));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivitySafe(intent);
            JSObject res = new JSObject();
            res.put("opened", true);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("open_url_failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String expectedSha256 = normalizeSha256(call.getString("expectedSha256", null));

        if (!isAllowedDownloadUrl(rawUrl)) {
            call.reject("invalid_url");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            call.reject("download_in_progress");
            return;
        }

        executor.execute(() -> {
            try {
                File updatesDir = new File(getContext().getCacheDir(), UPDATES_DIR_NAME);
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("No se pudo crear el directorio de actualizaciones");
                }
                File finalApk = new File(updatesDir, APK_FILE_NAME);
                File partApk = new File(updatesDir, APK_PART_FILE_NAME);

                // Si ya tenemos el mismo APK exacto descargado (p. ej. tras conceder permiso), evitamos redescargar.
                boolean reuseCached = false;
                if (expectedSha256 != null && isValidCachedApk(finalApk)) {
                    String cachedSha = computeFileSha256(finalApk);
                    if (expectedSha256.equals(cachedSha)) {
                        reuseCached = true;
                    }
                }

                if (!reuseCached) {
                    if (partApk.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        partApk.delete();
                    }
                    String actualSha256 = downloadApkFile(rawUrl, partApk);
                    emitProgress("verifying", 100, partApk.length(), partApk.length(), null);

                    if (!hasApkZipMagic(partApk)) {
                        //noinspection ResultOfMethodCallIgnored
                        partApk.delete();
                        throw new IllegalStateException("invalid_apk");
                    }

                    if (expectedSha256 != null && !expectedSha256.equals(actualSha256)) {
                        //noinspection ResultOfMethodCallIgnored
                        partApk.delete();
                        throw new IllegalStateException("checksum_mismatch");
                    }

                    if (finalApk.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        finalApk.delete();
                    }
                    if (!partApk.renameTo(finalApk)) {
                        throw new IOException("No se pudo guardar el APK descargado");
                    }
                }

                if (!canRequestPackageInstalls()) {
                    emitProgress("permission_required", 100, finalApk.length(), finalApk.length(), null);
                    mainHandler.post(this::openUnknownSourcesSettings);
                    JSObject res = new JSObject();
                    res.put("status", "permission_required");
                    res.put("downloaded", true);
                    call.resolve(res);
                    return;
                }

                emitProgress("installing", 100, finalApk.length(), finalApk.length(), null);
                mainHandler.post(() -> {
                    boolean launched = launchApkInstaller(finalApk);
                    if (launched) {
                        JSObject res = new JSObject();
                        res.put("status", "installer_launched");
                        res.put("downloaded", true);
                        call.resolve(res);
                    } else {
                        emitProgress("error", 0, 0, 0, "No se pudo abrir el instalador de Android.");
                        call.reject("installer_failed");
                    }
                });
            } catch (Exception e) {
                String code = e.getMessage() != null ? e.getMessage() : "download_failed";
                emitProgress("error", 0, 0, 0, code);
                call.reject(code);
            } finally {
                downloading.set(false);
            }
        });
    }

    private String downloadApkFile(String initialUrl, File targetFile) throws Exception {
        String currentUrl = initialUrl;
        HttpURLConnection conn = null;

        try {
            for (int redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
                if (!isAllowedDownloadUrl(currentUrl)) {
                    throw new IllegalStateException("invalid_url");
                }
                URL url = new URL(currentUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestProperty("Accept", "application/octet-stream, application/vnd.android.package-archive");
                conn.setRequestProperty("User-Agent", "GymPlannerAndroid/" + BuildConfig.VERSION_NAME);

                int code = conn.getResponseCode();
                if (
                    code == HttpURLConnection.HTTP_MOVED_PERM ||
                    code == HttpURLConnection.HTTP_MOVED_TEMP ||
                    code == HttpURLConnection.HTTP_SEE_OTHER ||
                    code == 307 ||
                    code == 308
                ) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.trim().isEmpty()) {
                        throw new IOException("Redirección sin destino");
                    }
                    URL resolved = new URL(url, location);
                    currentUrl = resolved.toString();
                    continue;
                }

                if (code < 200 || code >= 300) {
                    throw new IOException("HTTP " + code);
                }

                long totalBytes = conn.getContentLengthLong();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                byte[] buffer = new byte[16 * 1024];
                long downloaded = 0;
                long lastEmitAt = 0;
                int lastEmitPct = -1;

                emitProgress("downloading", 0, 0, Math.max(0L, totalBytes), null);

                try (
                    InputStream in = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream out = new FileOutputStream(targetFile)
                ) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloaded += read;

                        long now = System.currentTimeMillis();
                        int pct = totalBytes > 0 ? (int) Math.min(99L, (downloaded * 100L) / totalBytes) : 0;
                        if (now - lastEmitAt >= 150L || (totalBytes > 0 && pct - lastEmitPct >= 2)) {
                            lastEmitAt = now;
                            lastEmitPct = pct;
                            emitProgress("downloading", pct, downloaded, Math.max(0L, totalBytes), null);
                        }
                    }
                    out.flush();
                }

                if (downloaded <= 0) {
                    throw new IOException("Archivo vacío");
                }

                emitProgress("downloading", 100, downloaded, totalBytes > 0 ? totalBytes : downloaded, null);
                return toHex(digest.digest());
            }

            throw new IOException("Demasiadas redirecciones");
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private JSObject buildAppInfoObject() {
        Context context = getContext();
        PackageInfo info = getSelfPackageInfo(context);
        long versionCode = info != null ? PackageInfoCompat.getLongVersionCode(info) : BuildConfig.VERSION_CODE;
        String versionName = (info != null && info.versionName != null) ? info.versionName : BuildConfig.VERSION_NAME;

        JSObject obj = new JSObject();
        obj.put("packageName", context.getPackageName());
        obj.put("versionCode", versionCode);
        obj.put("versionName", versionName);
        obj.put("commitSha", BuildConfig.APP_COMMIT_SHA);
        obj.put("buildKind", BuildConfig.APP_BUILD_KIND);
        obj.put("builtAt", BuildConfig.APP_BUILT_AT);
        obj.put("sdkInt", Build.VERSION.SDK_INT);
        obj.put("canRequestPackageInstalls", canRequestPackageInstalls());
        obj.put("hasPendingApk", isValidCachedApk(getCachedApkFile()));
        obj.put("supportsInAppUpdate", true);
        return obj;
    }

    private boolean canRequestPackageInstalls() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true;
        try {
            return getContext().getPackageManager().canRequestPackageInstalls();
        } catch (Exception e) {
            return false;
        }
    }

    private boolean openUnknownSourcesSettings() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        try {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + getContext().getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivitySafe(intent);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean launchApkInstaller(File apkFile) {
        try {
            Context context = getContext();
            Uri apkUri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", apkFile);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(apkUri, APK_MIME_TYPE);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivitySafe(intent);
            return true;
        } catch (ActivityNotFoundException | IllegalArgumentException | SecurityException e) {
            return false;
        }
    }

    private void startActivitySafe(Intent intent) {
        Activity activity = getActivity();
        if (activity != null && !activity.isFinishing()) {
            activity.startActivity(intent);
        } else {
            getContext().startActivity(intent);
        }
    }

    private void emitProgress(String stage, int progress, long downloadedBytes, long totalBytes, String message) {
        JSObject data = new JSObject();
        data.put("stage", stage);
        data.put("progress", progress);
        data.put("downloadedBytes", downloadedBytes);
        data.put("totalBytes", totalBytes);
        if (message != null) {
            data.put("message", message);
        }
        notifyListeners("updateProgress", data);
    }

    private File getCachedApkFile() {
        return new File(new File(getContext().getCacheDir(), UPDATES_DIR_NAME), APK_FILE_NAME);
    }

    private boolean isValidCachedApk(File apkFile) {
        if (apkFile == null || !apkFile.exists() || !apkFile.isFile() || apkFile.length() < 1024) {
            return false;
        }
        return hasApkZipMagic(apkFile);
    }

    private void cleanupStaleCachedApk() {
        try {
            File apkFile = getCachedApkFile();
            if (!apkFile.exists()) return;

            long ageMs = System.currentTimeMillis() - apkFile.lastModified();
            if (ageMs > STALE_APK_AGE_MS || !hasApkZipMagic(apkFile)) {
                //noinspection ResultOfMethodCallIgnored
                apkFile.delete();
                return;
            }

            Context context = getContext();
            PackageInfo installed = getSelfPackageInfo(context);
            PackageInfo archive = getArchiveInfo(context, apkFile);
            if (installed != null && archive != null) {
                long installedCode = PackageInfoCompat.getLongVersionCode(installed);
                long archiveCode = PackageInfoCompat.getLongVersionCode(archive);
                if (archiveCode <= installedCode) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }
            }
        } catch (Exception ignored) {
            // La limpieza es mejor esfuerzo.
        }
    }

    private static boolean hasApkZipMagic(File file) {
        if (!file.exists() || file.length() < 4) return false;
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] header = new byte[4];
            if (in.read(header) != 4) return false;
            return header[0] == 0x50 && header[1] == 0x4B; // "PK" (ZIP / APK)
        } catch (IOException e) {
            return false;
        }
    }

    private static String computeFileSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        byte[] buf = new byte[16 * 1024];
        try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
            int read;
            while ((read = in.read(buf)) != -1) {
                digest.update(buf, 0, read);
            }
        }
        return toHex(digest.digest());
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }

    private static String normalizeSha256(String raw) {
        if (raw == null) return null;
        String cleaned = raw.trim().toLowerCase(Locale.US);
        if (cleaned.startsWith("sha256:")) {
            cleaned = cleaned.substring("sha256:".length());
        }
        return cleaned.matches("^[0-9a-f]{64}$") ? cleaned : null;
    }

    private static boolean isAllowedDownloadUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URI uri = URI.create(rawUrl.trim());
            if (!"https".equalsIgnoreCase(uri.getScheme())) return false;
            String host = uri.getHost();
            if (host == null) return false;
            String lower = host.toLowerCase(Locale.US);
            return (
                lower.equals("github.com") ||
                lower.equals("objects.githubusercontent.com") ||
                lower.equals("release-assets.githubusercontent.com") ||
                lower.equals("github-releases.githubusercontent.com") ||
                lower.endsWith(".vercel.app")
            );
        } catch (Exception e) {
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getSelfPackageInfo(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                return pm.getPackageInfo(context.getPackageName(), PackageManager.PackageInfoFlags.of(0));
            }
            return pm.getPackageInfo(context.getPackageName(), 0);
        } catch (Exception e) {
            return null;
        }
    }

    @SuppressWarnings("deprecation")
    private static PackageInfo getArchiveInfo(Context context, File apkFile) {
        try {
            PackageManager pm = context.getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                return pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), PackageManager.PackageInfoFlags.of(0));
            }
            return pm.getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
        } catch (Exception e) {
            return null;
        }
    }
}
