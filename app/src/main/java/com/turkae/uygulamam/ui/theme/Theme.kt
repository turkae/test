package com.turkae.uygulamam.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.turkae.nexus.core.model.AccentColor
import com.turkae.uygulamam.R

/** NEXUS renk paleti: çok koyu zemin, grafit yüzeyler, neon turkuaz / elektrik mavisi / kontrollü mor vurgular. */
@Immutable
object Nx {
    val Void = Color(0xFF05070B)
    val Graphite = Color(0xFF0A0F16)
    val Panel = Color(0xFF0F1620)
    val PanelHigh = Color(0xFF151F2C)
    val Line = Color(0xFF1E2A3A)
    val LineBright = Color(0xFF2A3B52)

    val Cyan = Color(0xFF00E5FF)
    val Blue = Color(0xFF2F7BFF)
    val Violet = Color(0xFF9D5CFF)
    val Green = Color(0xFF2BFF88)
    val Orange = Color(0xFFFF9F1C)
    val Red = Color(0xFFFF3B5C)
    val Pink = Color(0xFFFF4FD8)

    val Text = Color(0xFFE6F1FF)
    val TextDim = Color(0xFF8A9BB4)
    val TextFaint = Color(0xFF55657D)
}

/** Tutarlı boşluk sistemi (4 dp tabanlı). */
object Space {
    val xs = 4.dp
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 24.dp
    val xxl = 32.dp
    val screen = 16.dp
}

fun AccentColor.color(): Color = when (this) {
    AccentColor.CYAN -> Nx.Cyan
    AccentColor.BLUE -> Nx.Blue
    AccentColor.VIOLET -> Nx.Violet
    AccentColor.GREEN -> Nx.Green
    AccentColor.ORANGE -> Nx.Orange
    AccentColor.RED -> Nx.Red
    AccentColor.PINK -> Nx.Pink
}

val MonoFamily = FontFamily(
    Font(R.font.jetbrains_mono_regular, FontWeight.Normal),
    Font(R.font.jetbrains_mono_medium, FontWeight.Medium),
    Font(R.font.jetbrains_mono_bold, FontWeight.Bold),
)

private val NexusTypography = Typography(
    displayLarge = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Bold, fontSize = 44.sp, letterSpacing = (-1).sp),
    displaySmall = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Bold, fontSize = 30.sp, letterSpacing = (-0.5).sp),
    headlineMedium = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Bold, fontSize = 24.sp, letterSpacing = 0.5.sp),
    headlineSmall = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Bold, fontSize = 20.sp, letterSpacing = 0.5.sp),
    titleLarge = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Bold, fontSize = 18.sp, letterSpacing = 0.3.sp),
    titleMedium = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 16.sp, letterSpacing = 0.1.sp),
    titleSmall = TextStyle(fontWeight = FontWeight.SemiBold, fontSize = 14.sp),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 22.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontSize = 12.sp, lineHeight = 16.sp),
    labelLarge = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Medium, fontSize = 13.sp, letterSpacing = 0.8.sp),
    labelMedium = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Medium, fontSize = 11.sp, letterSpacing = 1.2.sp),
    labelSmall = TextStyle(fontFamily = MonoFamily, fontWeight = FontWeight.Medium, fontSize = 10.sp, letterSpacing = 1.2.sp),
)

private val NexusColors = darkColorScheme(
    primary = Nx.Cyan,
    onPrimary = Nx.Void,
    primaryContainer = Color(0xFF00363D),
    onPrimaryContainer = Nx.Cyan,
    secondary = Nx.Blue,
    onSecondary = Nx.Text,
    tertiary = Nx.Violet,
    onTertiary = Nx.Text,
    background = Nx.Void,
    onBackground = Nx.Text,
    surface = Nx.Graphite,
    onSurface = Nx.Text,
    surfaceVariant = Nx.Panel,
    onSurfaceVariant = Nx.TextDim,
    surfaceContainer = Nx.Panel,
    surfaceContainerHigh = Nx.PanelHigh,
    surfaceContainerHighest = Nx.PanelHigh,
    surfaceContainerLow = Nx.Graphite,
    surfaceContainerLowest = Nx.Void,
    outline = Nx.LineBright,
    outlineVariant = Nx.Line,
    error = Nx.Red,
    onError = Nx.Void,
)

@Composable
fun NexusTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = NexusColors, typography = NexusTypography, content = content)
}
