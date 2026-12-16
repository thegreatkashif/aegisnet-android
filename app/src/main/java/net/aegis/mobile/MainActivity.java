package net.aegis.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import java.io.*;

public final class MainActivity extends Activity {
    private WebView view;
    private ValueCallback<Uri[]> picker;
    private static final String ROOT = "https://appassets.androidplatform.net/";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        view = new WebView(this);
        view.setBackgroundColor(0xff09090f);
        view.setOnApplyWindowInsetsListener((v,i) -> {
            v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(),
                    i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        setContentView(view);
        WebSettings settings = view.getSettings();
        settings.setUserAgentString(settings.getUserAgentString() + " AegisNetNative/3");
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        view.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w, WebResourceRequest r) {
                return true;
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w, WebResourceRequest r) {
                String url = r.getUrl().toString();
                for (String file : new String[]{"index.html","app.js","model.js","style.css","tools.js","live.js"}) {
                    if (url.equals(ROOT + file)) {
                        String type = file.endsWith("js") ? "application/javascript" :
                                file.endsWith("css") ? "text/css" : "text/html";
                        try { return new WebResourceResponse(type,"UTF-8",getAssets().open(file)); }
                        catch (IOException ignored) { break; }
                    }
                }
                if (url.equals(ROOT + "relay") && "GET".equals(r.getMethod()) && !r.isForMainFrame()) {
                    java.util.Map<String,String> headers = new java.util.TreeMap<>(String.CASE_INSENSITIVE_ORDER);
                    headers.putAll(r.getRequestHeaders());
                    try {
                        FeedClient result = new FeedClient(headers.get("X-Feed-Url"),
                                headers.get("X-Feed-Auth"), headers.get("X-Aegis-Version"));
                        java.util.Map<String,String> response = new java.util.HashMap<>();
                        response.put("Content-Length", Integer.toString(result.body.length));
                        response.put("Cache-Control", "no-store");
                        return new WebResourceResponse("application/octet-stream", null, result.status,
                                result.status == 200 ? "OK" : "Feed unavailable", response,
                                new ByteArrayInputStream(result.body));
                    } catch (Exception failure) {
                        return new WebResourceResponse("text/plain", "UTF-8", 502, "Feed unavailable",
                                null, new ByteArrayInputStream(new byte[0]));
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",null);
            }
        });
        view.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView w, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picker != null) return false;
                picker = cb;
                try {
                    startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 11);
                } catch (android.content.ActivityNotFoundException e) {
                    picker = null;
                    cb.onReceiveValue(null);
                }
                return true;
            }
        });
        view.loadUrl(ROOT + "index.html");
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code,result,data);
        if (code == 11 && picker != null) {
            Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
            picker.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
            picker = null;
        }
    }
    @Override public void onBackPressed() {
        if (view.canGoBack()) view.goBack(); else super.onBackPressed();
    }
    @Override protected void onDestroy() {
        if (picker != null) picker.onReceiveValue(null);
        view.destroy();
        super.onDestroy();
    }
}
