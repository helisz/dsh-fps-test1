package io.github.helisz.frostbite;

import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import com.getcapacitor.android.R;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.Collections;

/**
 * Fullscreen host for the fixed FROSTBITE live build.
 *
 * Capacitor's SystemBars configuration hides the bars on launch. This activity
 * adds the parts a configuration flag cannot express: sticky immersive behavior,
 * re-hiding after focus/resume/rotation, and edge-to-edge layout into display
 * cutouts. The web game already consumes env(safe-area-inset-*).
 */
public class MainActivity extends BridgeActivity {

    private static final String SITE_ORIGIN = "https://helisz.github.io";

    // The game ships its own browser Fullscreen API buttons. Inside this native
    // shell the window is already fullscreen, and Capacitor's WebChromeClient
    // cancels HTML custom views, so those buttons would be dead UI. Disabling
    // the Fullscreen API before the page's own scripts run makes the game's
    // useFullscreen() report "unsupported", so no button or layout class is
    // ever rendered. Older WebViews without document-start scripts fall back
    // to the post-load CSS/MutationObserver injection below.
    private static final String DISABLE_WEB_FULLSCREEN_API_JS =
        "(function () {"
            + "function disable(proto, name) {"
            + "try { if (proto && name in proto) Object.defineProperty(proto, name, {value: undefined, configurable: true, writable: true}); } catch (e) {}"
            + "}"
            + "disable(Element.prototype, 'requestFullscreen');"
            + "disable(Element.prototype, 'webkitRequestFullscreen');"
            + "disable(HTMLElement.prototype, 'requestFullscreen');"
            + "disable(HTMLElement.prototype, 'webkitRequestFullscreen');"
            + "})();";

    // Fallback for WebViews without DOCUMENT_START_SCRIPT support. Note that
    // the main-menu button uses .ui-icon-btn with aria-label="Enter fullscreen";
    // .menu-fullscreen is dead CSS in the game, so match the aria-label too.
    private static final String HIDE_WEB_FULLSCREEN_CONTROLS_JS =
        "(function () {"
            + "if (!document.documentElement || window.__frostbiteNativeFullscreenControls) return;"
            + "window.__frostbiteNativeFullscreenControls = true;"
            + "var styleId = 'frostbite-native-fullscreen';"
            + "function apply() {"
            + "if (!document.getElementById(styleId)) {"
            + "var style = document.createElement('style');"
            + "style.id = styleId;"
            + "style.textContent = '.touch-fullscreen,.menu-fullscreen,button[aria-label=\"Enter fullscreen\"]{display:none!important}';"
            + "(document.head || document.documentElement).appendChild(style);"
            + "}"
            + "var marked = document.querySelectorAll('.has-fullscreen-btn');"
            + "for (var i = 0; i < marked.length; i++) marked[i].classList.remove('has-fullscreen-btn');"
            + "}"
            + "apply();"
            + "var observer = new MutationObserver(apply);"
            + "observer.observe(document.documentElement, {childList: true, subtree: true, attributes: true, attributeFilter: ['class']});"
            + "})();";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureImmersiveWindow();
        attachWebViewListener();
    }

    @Override
    protected void load() {
        WebView webView = findViewById(R.id.webview);
        if (webView != null && WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            try {
                WebViewCompat.addDocumentStartJavaScript(
                    webView,
                    DISABLE_WEB_FULLSCREEN_API_JS,
                    Collections.singleton(SITE_ORIGIN)
                );
            } catch (IllegalArgumentException ignored) {
                // The post-load fallback still hides the controls.
            }
        }
        super.load();
    }

    private void configureImmersiveWindow() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(attributes);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
        hideSystemBars();
    }

    private void applyImmersiveMode() {
        hideSystemBars();
        getWindow().getDecorView().post(this::hideSystemBars);
    }

    private void hideSystemBars() {
        Window window = getWindow();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());

        // Compat keeps API 24-29 working; the explicit flags preserve sticky
        // behavior on older WebView/Android releases as well.
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            window.getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }
    }

    private void attachWebViewListener() {
        if (getBridge() == null) {
            return;
        }
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public void onPageCommitVisible(WebView view, String url) {
                suppressWebFullscreenControls(view);
            }

            @Override
            public void onPageLoaded(WebView webView) {
                suppressWebFullscreenControls(webView);
            }
        });
    }

    private void suppressWebFullscreenControls(WebView webView) {
        if (webView != null) {
            webView.evaluateJavascript(HIDE_WEB_FULLSCREEN_CONTROLS_JS, null);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        applyImmersiveMode();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
        }
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applyImmersiveMode();
    }
}
