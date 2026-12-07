package com.shadow.app.presentation.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Web tasarım belirteçleriyle (shadow/web/src/shared/ui/tokens.css) aynı değerler.
object ShadowColors {
    val Black = Color(0xFF08040F)
    val Surface = Color(0xFF120A1F)
    val Surface2 = Color(0xFF1A0F2E)
    val PurpleDeep = Color(0xFF2A1250)
    val PurpleNeon = Color(0xFFB24BFF)
    val PurpleSoft = Color(0xFFD9A8FF)
    val Pink = Color(0xFFFF7AC8)
    val Text = Color(0xFFF4EEFF)
    val Muted = Color(0xFFA595C4)
    val Border = Color(0xFF2B1D47)
    val Danger = Color(0xFFFF5C7A)
}

private val ShadowDarkScheme = darkColorScheme(
    primary = ShadowColors.PurpleNeon,
    onPrimary = ShadowColors.Black,
    secondary = ShadowColors.Pink,
    onSecondary = ShadowColors.Black,
    tertiary = ShadowColors.PurpleSoft,
    background = ShadowColors.Black,
    onBackground = ShadowColors.Text,
    surface = ShadowColors.Surface,
    onSurface = ShadowColors.Text,
    surfaceVariant = ShadowColors.Surface2,
    onSurfaceVariant = ShadowColors.Muted,
    outline = ShadowColors.Border,
    error = ShadowColors.Danger,
)

/** Marka kimliği gereği uygulama yalnızca koyu temayla çalışır. */
@Composable
fun ShadowTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = ShadowDarkScheme, content = content)
}
