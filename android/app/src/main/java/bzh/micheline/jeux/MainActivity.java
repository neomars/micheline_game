package bzh.micheline.jeux;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.ApplicationInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;

/**
 * Micheline sur Fire TV : une seule activité, en plein écran, qui affiche le jeu (des pages web embarquées dans l'application,
 * dossier assets/) dans une WebView. Tout se joue hors ligne.
 *
 * La télécommande envoie des flèches et OK, que la page comprend directement. Retour, Menu et Lecture/Pause, eux, ne sont pas
 * transmis à la page par la WebView : on les lui renvoie ici. Retour fait d'abord ce qu'il doit dans le jeu (fermer une fenêtre,
 * mettre en pause, revenir au menu) et ne quitte l'application que depuis l'accueil.
 */
public class MainActivity extends Activity {
    private static final String TAG = "Micheline";
    private static final String HOST = "appassets.androidplatform.net";
    /** « ?tv » : mode télécommande (marges de sécurité des téléviseurs, contour de focus), quel que soit le modèle de télé. */
    private static final String START_URL = "https://" + HOST + "/assets/index.html?tv";
    /** Si la page ne répond pas à Retour dans ce délai (page plantée), on quitte quand même. */
    private static final int BACK_TIMEOUT_MS = 1500;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private WebViewAssetLoader assets;
    private WebView web;
    private boolean backPending;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // la télé ne doit pas se mettre en veille pendant une partie
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        assets = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web = buildWebView();
        setContentView(web);
        web.requestFocus();
        web.loadUrl(START_URL);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView buildWebView() {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.parseColor("#14295A"));
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        w.setFocusable(true);
        w.setFocusableInTouchMode(true);

        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                 // localStorage : progression, records, réglages
        s.setMediaPlaybackRequiresUserGesture(false); // la musique démarre dès qu'une partie commence
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setUseWideViewPort(true);
        s.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) s.setSafeBrowsingEnabled(false);
        // inspection à distance (chrome://inspect) seulement pour une compilation de test
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);

        w.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                WebResourceResponse r = assets.shouldInterceptRequest(request.getUrl());
                if (r != null) return r;
                // le jeu n'a besoin de rien d'autre : tout ce qui ne vient pas de l'application est refusé
                return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", null, new ByteArrayInputStream(new byte[0]));
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !HOST.equals(request.getUrl().getHost());
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                Log.e(TAG, "La vue web a été arrêtée (plantage : " + detail.didCrash() + "), on relance le jeu");
                ui.post(MainActivity.this::recreate);
                return true;
            }
        });

        // la console de la page va dans logcat (adb logcat -s Micheline)
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                int level = m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.DEBUG;
                Log.println(level, TAG, m.message() + "  (" + m.sourceId() + ":" + m.lineNumber() + ")");
                return true;
            }
        });
        return w;
    }

    /* ---------- télécommande ---------- */

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        final boolean first = e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0;
        switch (e.getKeyCode()) {
            case KeyEvent.KEYCODE_BACK:
                if (first) onRemoteBack();
                return true;
            case KeyEvent.KEYCODE_MENU:
                if (first) sendKey("ContextMenu");
                return true;
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
                if (first) sendKey("MediaPlayPause");
                return true;
            default:
                return super.dispatchKeyEvent(e);   // flèches, OK, clavier : la page s'en occupe
        }
    }

    /** Retour : on demande d'abord au jeu (MG.ui.tvBack) ; s'il n'en a pas besoin (on est à l'accueil), l'application se ferme. */
    private void onRemoteBack() {
        if (web == null || backPending) return;
        backPending = true;
        final Runnable giveUp = () -> {
            if (!backPending) return;
            backPending = false;
            quit();
        };
        ui.postDelayed(giveUp, BACK_TIMEOUT_MS);
        web.evaluateJavascript(
                "(function(){try{return !!(window.MG&&MG.ui&&MG.ui.tvBack&&MG.ui.tvBack());}catch(e){return false;}})()",
                value -> {
                    if (!backPending) return;
                    backPending = false;
                    ui.removeCallbacks(giveUp);
                    if (!"true".equals(value)) quit();
                });
    }

    /** Une touche que la vue web ne transmet pas : on la joue dans la page comme si elle venait d'un clavier. */
    private void sendKey(String key) {
        if (web == null) return;
        web.evaluateJavascript("document.dispatchEvent(new KeyboardEvent('keydown',{key:'" + key + "',code:'" + key
                + "',bubbles:true,cancelable:true}))", null);
    }

    private void quit() {
        finishAndRemoveTask();
    }

    /* ---------- vie de l'application ---------- */

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();       // la page revient au premier plan (le jeu s'était mis en pause tout seul en la quittant)
            web.requestFocus();
        }
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();   // la page passe en arrière-plan : le jeu se met en pause et coupe la musique
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemUi();
            if (web != null) web.requestFocus();
        }
    }

    @SuppressWarnings("deprecation")
    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        if (web != null) {
            ViewParent parent = web.getParent();
            if (parent instanceof ViewGroup) ((ViewGroup) parent).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
