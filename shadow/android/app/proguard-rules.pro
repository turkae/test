# WebView JavaScript köprüsü: @JavascriptInterface yöntemleri küçültmeden korunmalıdır.
-keepclassmembers class com.shadow.app.ShareBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
