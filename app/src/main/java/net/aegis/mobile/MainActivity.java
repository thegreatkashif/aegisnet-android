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
                for (String file : new String[]{"index.html","app.js","model.js","style.css","tools.js"}) {
                    if (url.equals(ROOT + file)) {
                        String type = file.endsWith("js") ? "application/javascript" :
                                file.endsWith("css") ? "text/css" : "text/html";
                        try { return new WebResourceResponse(type,"UTF-8",getAssets().open(file)); }
                        catch (IOException ignored) { break; }
                    }
                }
                Uri target = r.getUrl();
                if (!r.isForMainFrame() && "https".equals(target.getScheme())
                        && "/snapshot".equals(target.getEncodedPath())
                        && target.getQuery() == null && target.getUserInfo() == null
                        && ("GET".equals(r.getMethod()) || "OPTIONS".equals(r.getMethod()))) {
                    return null;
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
