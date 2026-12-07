package com.shadow.app.presentation.components

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import com.shadow.app.R

/** Kaba kategori etiketi (cihaz/OS/tarayıcı/ekran/kaynak). */
@Composable
fun categoryLabel(key: String): String = when (key) {
    "mobile" -> stringResource(R.string.visitors_cat_mobile)
    "desktop" -> stringResource(R.string.visitors_cat_desktop)
    "tablet" -> stringResource(R.string.visitors_cat_tablet)
    "android" -> "Android"; "ios" -> "iOS"; "windows" -> "Windows"; "macos" -> "macOS"; "linux" -> "Linux"
    "chrome" -> "Chrome"; "safari" -> "Safari"; "firefox" -> "Firefox"; "edge" -> "Edge"
    "direct" -> stringResource(R.string.visitors_cat_direct)
    "instagram" -> "Instagram"; "snapchat" -> "Snapchat"; "whatsapp" -> "WhatsApp"
    "twitter" -> "X / Twitter"; "tiktok" -> "TikTok"; "telegram" -> "Telegram"
    "small" -> stringResource(R.string.hints_screen_small)
    "medium" -> stringResource(R.string.hints_screen_medium)
    "large" -> stringResource(R.string.hints_screen_large)
    else -> stringResource(R.string.visitors_cat_other)
}
