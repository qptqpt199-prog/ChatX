package vn.chatx.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.database.ContentObserver;
import android.database.Cursor;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.util.ArrayList;

/**
 * ChatX — app nhắn tin bí mật, ẩn danh.
 * Toàn bộ giao diện + dữ liệu nằm trong WebView (assets/www) và bộ nhớ riêng của app:
 * gỡ app hoặc xoá dữ liệu app là mất hết (allowBackup=false nên không có bản sao đám mây).
 * Đăng nhập: chỉ nhập tên, không mật khẩu (xử lý trong app.js khi phát hiện AndroidApp bridge).
 */
public class MainActivity extends Activity {

    private static final int REQ_PERMS = 1001;
    private static final int REQ_FILE = 1002;

    private WebView webView;
    private boolean pageLoaded = false;
    private static final String APP_URL = "file:///android_asset/www/index.html";
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingPermission;
    private ContentObserver screenshotObserver;

    /** Bridge tối thiểu để app.js nhận ra mình đang chạy trong APK. */
    public static class AndroidBridge {
        @JavascriptInterface
        public String getPlatform() {
            return "android";
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        // Chống chụp màn hình & quay màn hình: nội dung app sẽ trắng khi bị chụp/quay
        // TAM TAT KHOA CHUP MAN HINH (FLAG_SECURE) de chup anh dang APKPure.
        // Khi nao muon bat lai chong chup/quay man hinh: bo dau "//" dong duoi day.
        // window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        window.setStatusBarColor(Color.parseColor("#4f46e5"));
        window.setNavigationBarColor(Color.parseColor("#1b1c2b"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#4f46e5"));

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);      // localStorage của ChatX nằm ở đây — xoá app là bay màu
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(settings.getUserAgentString() + " ChatXApp/1.0");

        webView.addJavascriptInterface(new AndroidBridge(), "AndroidApp");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageLoaded = true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                // Nhân tiến trình WebView bị hệ thống giết (thiếu RAM) -> tạo lại Activity thay vì màn hình trắng
                if (webView != null) {
                    webView.destroy();
                    webView = null;
                }
                recreate();
                return true;
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                // App chỉ mở file nội bộ đóng gói trong APK, không điều hướng ra ngoài
                return url != null && !url.startsWith("file:///android_asset/");
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "Chọn ảnh để gửi"), REQ_FILE);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                boolean needAudio = false;
                boolean needVideo = false;
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) needAudio = true;
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) needVideo = true;
                }
                boolean granted = true;
                if (needAudio && checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) granted = false;
                if (needVideo && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) granted = false;
                if (granted) {
                    request.grant(request.getResources());
                } else {
                    pendingPermission = request;
                    ArrayList<String> perms = new ArrayList<>();
                    if (needAudio) perms.add(Manifest.permission.RECORD_AUDIO);
                    if (needVideo) perms.add(Manifest.permission.CAMERA);
                    requestPermissions(perms.toArray(new String[0]), REQ_PERMS);
                }
            }
        });

        registerScreenshotObserver();

        setContentView(webView);
        // LUÔN tải lại trang: khi app bị Android khôi phục từ nền sau khi bị giết tiến trình,
        // savedInstanceState không null nhưng WebView vừa tạo đang trống -> màn hình trắng nếu bỏ qua loadUrl.
        webView.loadUrl(APP_URL);
    }

    /**
     * Cố gắng phát hiện chụp màn hình bằng cách quan sát MediaStore.
     * Android không có API chính thức cho việc này nên đây là cách tiếp cận tốt nhất có thể:
     * khi phát hiện ảnh chụp mới, báo lên JS để thông báo cho người đang chat.
     * (FLAG_SECURE ở trên mới là lớp chặn chụp/quay thật sự.)
     */
    private void registerScreenshotObserver() {
        try {
            screenshotObserver = new ContentObserver(new Handler(Looper.getMainLooper())) {
                @Override
                public void onChange(boolean selfChange, Uri uri) {
                    super.onChange(selfChange, uri);
                    if (webView == null || uri == null) return;
                    try (Cursor c = getContentResolver().query(uri,
                            new String[]{MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_ADDED},
                            null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            String name = c.getString(0);
                            long added = c.getLong(1);
                            long nowSec = System.currentTimeMillis() / 1000;
                            if (name != null && name.toLowerCase().contains("screenshot") && Math.abs(nowSec - added) < 120) {
                                webView.evaluateJavascript("window.onScreenshotDetected && window.onScreenshotDetected()", null);
                            }
                        }
                    } catch (Exception ignored) {}
                }
            };
            getContentResolver().registerContentObserver(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, true, screenshotObserver);
        } catch (Exception ignored) {}
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_PERMS && pendingPermission != null) {
            boolean allGranted = grantResults.length > 0;
            for (int r : grantResults) {
                if (r != PackageManager.PERMISSION_GRANTED) allGranted = false;
            }
            if (allGranted) {
                pendingPermission.grant(pendingPermission.getResources());
            } else {
                pendingPermission.deny();
                Toast.makeText(this, "Cần quyền mic/camera mới dùng được tính năng này", Toast.LENGTH_LONG).show();
            }
            pendingPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_FILE && fileCallback != null) {
            Uri[] uris = null;
            if (resultCode == RESULT_OK && data != null) {
                Uri uri = null;
                if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    uri = data.getClipData().getItemAt(0).getUri();
                } else {
                    uri = data.getData();
                }
                if (uri != null) uris = new Uri[]{uri};
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (webView == null) { finish(); return; }
        // Đang ở khung chat -> app.js quay về danh sách chat và trả "true" (đừng thoát app)
        webView.evaluateJavascript(
                "(function(){try{return (window.exitChatToList && window.exitChatToList()) ? 'true' : 'false';}catch(e){return 'false';}})()",
                value -> {
                    if (!"true".equals(value)) finish();
                });
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null && !pageLoaded) {
            webView.loadUrl(APP_URL);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onDestroy() {
        if (screenshotObserver != null) {
            try { getContentResolver().unregisterContentObserver(screenshotObserver); } catch (Exception ignored) {}
            screenshotObserver = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
