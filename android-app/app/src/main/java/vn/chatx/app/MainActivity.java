package vn.chatx.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.database.ContentObserver;
import android.database.Cursor;
import android.os.Bundle;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.window.SplashScreen;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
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
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private FrameLayout rootView;
    private FrameLayout splashView;
    private ImageView splashLogo;
    private boolean splashFinished = false;
    private long splashStartMs = 0;
    private static final long SPLASH_MIN_MS = 3000;
    private static final long SPLASH_MAX_MS = 6000;

    /** Bridge tối thiểu để app.js nhận ra mình đang chạy trong APK. */
    public static class AndroidBridge {
        @JavascriptInterface
        public String getPlatform() {
            return "android";
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        splashStartMs = SystemClock.elapsedRealtime();
        // Android 12+: giữ màn chờ hệ thống (logo NTTL) tới khi đủ thời gian + trang đã tải xong
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) keepSystemSplash();
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        // Chống chụp màn hình & quay màn hình: nội dung app sẽ trắng khi bị chụp/quay
        // Chống chụp màn hình & quay màn hình: mọi ảnh chụp đều trắng xoá (FLAG_SECURE)
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE);
        // Trước Android 12: dựng lớp phủ logo mở đầu kiểu Unity (sẽ phủ lên WebView ở dưới)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) buildSplashOverlay();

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

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            // Gắn WebView ngay từ đầu để nó tải + vẽ xong phía dưới màn chờ hệ thống,
            // tránh cảnh vừa vào app thì trang/image chưa kịp vẽ (màn hình trống loé lên)
            setContentView(webView);
        } else {
            // Lớp logo phủ lên trên WebView đã gắn sẵn: WebView vẽ xong bên dưới rồi lớp phủ mờ dần đi
            rootView = new FrameLayout(this);
            rootView.addView(webView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            rootView.addView(splashView, new FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            setContentView(rootView);
            applyBarColorsForSplash(true);
            if (splashLogo != null) {
                splashLogo.animate().alpha(1f).scaleX(1f).scaleY(1f).setDuration(700).start();
            }
        }
        // Vẫn LUÔN loadUrl kể cả khi khôi phục từ tiến trình bị giết, tránh màn hình trắng
        // (savedInstanceState không null nhưng WebView vừa tạo đang trống).
        webView.loadUrl(APP_URL);
    }

    /** Thanh trạng thái/điều hướng: sáng giữa màn splash trắng, tối trên nền app màu tím. */
    private void applyBarColorsForSplash(boolean splash) {
        Window window = getWindow();
        window.setStatusBarColor(splash ? Color.WHITE : Color.parseColor("#4f46e5"));
        window.setNavigationBarColor(splash ? Color.WHITE : Color.parseColor("#1b1c2b"));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            int lightBars = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.setSystemBarsAppearance(splash ? lightBars : 0, lightBars);
            }
        } else {
            View decor = window.getDecorView();
            int lightFlags = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decor.setSystemUiVisibility((decor.getSystemUiVisibility() & ~lightFlags) | (splash ? lightFlags : 0));
        }
    }

    /**
     * Android 12+: giữ màn chờ hệ thống hiện logo NTTL STUDIO trên nền trắng cho đủ lâu
     * (và tới khi trang trong WebView đã tải xong), rồi mờ dần để lộ WebView đã vẽ sẵn bên dưới.
     */
    private void keepSystemSplash() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        SplashScreen splashScreen = getSplashScreen();
        splashScreen.setKeepOnScreenCondition(() -> {
            long waited = SystemClock.elapsedRealtime() - splashStartMs;
            return waited < SPLASH_MIN_MS || (!pageLoaded && waited < SPLASH_MAX_MS);
        });
        splashScreen.setOnExitAnimationListener(viewProvider -> {
            applyBarColorsForSplash(false);
            splashFinished = true;
            viewProvider.getView().animate().alpha(0f).setDuration(500)
                    .withEndAction(viewProvider::remove).start();
        });
    }

    /**
     * Trước Android 12: dựng lớp phủ logo mở đầu kiểu Unity.
     * Bitmap được giải mã ngay tại đây (trước khung hình đầu tiên) để logo không hiện trễ/nửa chừng.
     */
    private void buildSplashOverlay() {
        splashView = new FrameLayout(this);
        splashView.setBackgroundColor(Color.WHITE);
        splashLogo = new ImageView(this);
        Bitmap logoBitmap = BitmapFactory.decodeResource(getResources(), R.drawable.nttl_splash_logo);
        if (logoBitmap != null) {
            splashLogo.setImageBitmap(logoBitmap);
        } else {
            splashLogo.setImageResource(R.drawable.nttl_splash_logo);
        }
        splashLogo.setScaleType(ImageView.ScaleType.FIT_CENTER);
        splashLogo.setContentDescription("NTTL STUDIO");
        splashLogo.setAlpha(0f);
        splashLogo.setScaleX(0.94f);
        splashLogo.setScaleY(0.94f);
        Drawable d = splashLogo.getDrawable();
        float density = getResources().getDisplayMetrics().density;
        int logoW = Math.round(300 * density);
        int logoH = logoW;
        if (logoBitmap != null && logoBitmap.getWidth() > 0) {
            logoH = Math.round(logoW * ((float) logoBitmap.getHeight() / (float) logoBitmap.getWidth()));
        } else if (d != null && d.getIntrinsicWidth() > 0 && d.getIntrinsicHeight() > 0) {
            logoH = Math.round(logoW * ((float) d.getIntrinsicHeight() / (float) d.getIntrinsicWidth()));
        }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(logoW, logoH);
        lp.gravity = Gravity.CENTER;
        splashLogo.setLayoutParams(lp);
        splashView.addView(splashLogo);
        mainHandler.postDelayed(this::maybeFinishSplash, SPLASH_MIN_MS);
    }

    private void maybeFinishSplash() {
        if (splashFinished || isFinishing() || isDestroyed()) return;
        long waited = SystemClock.elapsedRealtime() - splashStartMs;
        if (!pageLoaded && waited < SPLASH_MAX_MS) {
            mainHandler.postDelayed(this::maybeFinishSplash, 250);
            return;
        }
        splashFinished = true;
        if (splashView != null) {
            // Mờ cả lớp phủ (nền trắng + logo) để lộ WebView đã vẽ xong bên dưới, không còn cảnh trống loé lên
            splashView.animate().alpha(0f).setDuration(550).withEndAction(() -> {
                if (isFinishing() || isDestroyed()) return;
                applyBarColorsForSplash(false);
                if (rootView != null && splashView != null) rootView.removeView(splashView);
                splashView = null;
            }).start();
        }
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
        mainHandler.removeCallbacksAndMessages(null);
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
