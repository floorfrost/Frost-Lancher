package com.floorfrost.launcher;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.webkit.WebViewAssetLoader;

/**
 * Main Frost Launcher Android activity hosting the lag-optimized Vue UI in a
 * hardware-accelerated WebView backed by WebViewAssetLoader and FrostWebBridge.
 */
public class FrostLauncherActivity extends AppCompatActivity {
    private static final String START_URL =
            "https://appassets.androidplatform.net/assets/frost-ui/index.html";

    private WebView webView;
    private FrostWebBridge bridge;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrostAmethystLauncher.initAmethystRuntime(this);
        FrostInstanceStore store = new FrostInstanceStore(this);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#070C1D"));
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        WebView.setWebContentsDebuggingEnabled(true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);

        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(
                    WebView view,
                    WebResourceRequest request
            ) {
                Uri url = request.getUrl();
                if ("appassets.androidplatform.net".equals(url.getHost())) {
                    WebResourceResponse resp = assetLoader.shouldInterceptRequest(url);
                    if (resp != null) {
                        String path = url.getPath();
                        if (path != null && (path.endsWith(".js") || path.endsWith(".mjs"))) {
                            resp.setMimeType("application/javascript");
                        } else if (path != null && path.endsWith(".css")) {
                            resp.setMimeType("text/css");
                        }
                    }
                    return resp;
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                Log.e("FrostWebView", "WebResourceError: " + request.getUrl() + " -> " + error.getDescription());
                super.onReceivedError(view, request, error);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = url.getHost();
                String scheme = url.getScheme();
                if ("appassets.androidplatform.net".equals(host)) {
                    return false;
                }
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (Throwable ignored) {
                    }
                }
                return true;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                Log.d("FrostWebView", consoleMessage.messageLevel() + ": " + consoleMessage.message());
                return super.onConsoleMessage(consoleMessage);
            }
        });

        bridge = new FrostWebBridge(this, webView, store);
        webView.addJavascriptInterface(bridge, "FrostAndroid");

        setContentView(webView);
        webView.loadUrl(START_URL);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    moveTaskToBack(true);
                }
            }
        });
    }

    @Override
    protected void onPause() {
        FrostAmethystLauncher.clearCurrentActivity();
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        FrostAmethystLauncher.setCurrentActivity(this);
        if (bridge != null && FrostAmethystLauncher.consumeReturningFromGame()) {
            bridge.notifyReturnedFromGame();
        }
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (bridge != null) {
            bridge.shutdown();
        }
        if (webView != null) {
            webView.removeJavascriptInterface("FrostAndroid");
            webView.destroy();
        }
        super.onDestroy();
    }
}
