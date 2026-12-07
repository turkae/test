package com.turkae.uygulamam.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.BatteryChargingFull
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Bolt
import androidx.compose.material.icons.rounded.CleaningServices
import androidx.compose.material.icons.rounded.Coffee
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.FitnessCenter
import androidx.compose.material.icons.rounded.Headphones
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.MenuBook
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.Rocket
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Speed
import androidx.compose.material.icons.rounded.SportsEsports
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material.icons.rounded.Work
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.turkae.uygulamam.R
import com.turkae.uygulamam.ui.theme.MonoFamily
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space

/** Otomasyon simge anahtarları. */
val AutomationIcons: Map<String, ImageVector> = linkedMapOf(
    "bolt" to Icons.Rounded.Bolt,
    "moon" to Icons.Rounded.Bedtime,
    "sun" to Icons.Rounded.WbSunny,
    "work" to Icons.Rounded.Work,
    "speed" to Icons.Rounded.Speed,
    "wifi" to Icons.Rounded.Wifi,
    "home" to Icons.Rounded.Home,
    "music" to Icons.Rounded.Headphones,
    "shield" to Icons.Rounded.Shield,
    "bell" to Icons.Rounded.Notifications,
    "battery" to Icons.Rounded.BatteryChargingFull,
    "rocket" to Icons.Rounded.Rocket,
    "coffee" to Icons.Rounded.Coffee,
    "car" to Icons.Rounded.DirectionsCar,
    "book" to Icons.Rounded.MenuBook,
    "game" to Icons.Rounded.SportsEsports,
    "gym" to Icons.Rounded.FitnessCenter,
    "clean" to Icons.Rounded.CleaningServices,
    "bank" to Icons.Rounded.AccountBalance,
    "spark" to Icons.Rounded.AutoAwesome,
)

fun automationIcon(key: String): ImageVector = AutomationIcons[key] ?: Icons.Rounded.Bolt

/** Arka plan: koyu zemin, üstte hafif turkuaz ışıma ve ince ızgara. Statik çizim, performans dostu. */
@Composable
fun NexusBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    Box(
        modifier
            .fillMaxSize()
            .background(Nx.Void)
            .drawBehind {
                drawRect(
                    Brush.radialGradient(
                        listOf(Nx.Cyan.copy(alpha = 0.10f), Color.Transparent),
                        center = Offset(size.width * 0.85f, 0f),
                        radius = size.width * 0.9f,
                    ),
                )
                drawRect(
                    Brush.radialGradient(
                        listOf(Nx.Violet.copy(alpha = 0.07f), Color.Transparent),
                        center = Offset(0f, size.height * 0.55f),
                        radius = size.width * 0.8f,
                    ),
                )
                val step = 48.dp.toPx()
                val grid = Nx.Line.copy(alpha = 0.25f)
                var x = 0f
                while (x < size.width) { drawLine(grid, Offset(x, 0f), Offset(x, size.height), 1f); x += step }
                var y = 0f
                while (y < size.height) { drawLine(grid, Offset(0f, y), Offset(size.width, y), 1f); y += step }
            },
        content = content,
    )
}

/** İnce neon kenarlıklı kart. */
@Composable
fun NeonCard(
    modifier: Modifier = Modifier,
    accent: Color = Nx.Cyan,
    glow: Boolean = false,
    onClick: (() -> Unit)? = null,
    onLongClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(Space.lg),
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier
            .drawBehind {
                if (glow) {
                    drawRoundRect(
                        accent.copy(alpha = 0.10f),
                        topLeft = Offset(-6.dp.toPx(), -6.dp.toPx()),
                        size = Size(size.width + 12.dp.toPx(), size.height + 12.dp.toPx()),
                        cornerRadius = CornerRadius(24.dp.toPx()),
                    )
                }
            }
            .clip(shape)
            .background(Brush.verticalGradient(listOf(Nx.PanelHigh, Nx.Panel)))
            .border(
                BorderStroke(1.dp, Brush.linearGradient(listOf(accent.copy(alpha = 0.55f), Nx.Line, accent.copy(alpha = 0.15f)))),
                shape,
            )
            .then(
                if (onClick != null) Modifier.combinedClickableCompat(onClick, onLongClick) else Modifier,
            )
            .padding(contentPadding),
        content = content,
    )
}

@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
private fun Modifier.combinedClickableCompat(onClick: () -> Unit, onLongClick: (() -> Unit)?): Modifier =
    this.then(Modifier.combinedClickable(onClick = onClick, onLongClick = onLongClick, role = Role.Button))

@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier, accent: Color = Nx.Cyan, trailing: (@Composable RowScope.() -> Unit)? = null) {
    Row(modifier.fillMaxWidth().padding(top = Space.sm, bottom = Space.sm), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(width = 3.dp, height = 14.dp).background(accent, RoundedCornerShape(2.dp)))
        Spacer(Modifier.width(Space.sm))
        Text(text.uppercase(), style = MaterialTheme.typography.labelMedium, color = Nx.TextDim, modifier = Modifier.weight(1f))
        trailing?.invoke(this)
    }
}

@Composable
fun StatusDot(color: Color, pulsing: Boolean = false, size: Dp = 8.dp) {
    val alpha = if (pulsing) {
        val t = rememberInfiniteTransition(label = "dot")
        val a by t.animateFloat(0.35f, 1f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "dotAlpha")
        a
    } else 1f
    Box(
        Modifier.size(size).drawBehind {
            drawCircle(color.copy(alpha = 0.25f * alpha), radius = this.size.minDimension)
            drawCircle(color.copy(alpha = alpha))
        },
    )
}

@Composable
fun Pill(text: String, color: Color, modifier: Modifier = Modifier, icon: ImageVector? = null) {
    Row(
        modifier
            .clip(RoundedCornerShape(50))
            .background(color.copy(alpha = 0.12f))
            .border(1.dp, color.copy(alpha = 0.4f), RoundedCornerShape(50))
            .padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, null, tint = color, modifier = Modifier.size(12.dp))
            Spacer(Modifier.width(4.dp))
        }
        Text(text, style = MaterialTheme.typography.labelSmall, color = color, maxLines = 1)
    }
}

@Composable
fun NeonButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    accent: Color = Nx.Cyan,
    enabled: Boolean = true,
    filled: Boolean = true,
) {
    val shape = RoundedCornerShape(14.dp)
    val c = if (enabled) accent else Nx.TextFaint
    Row(
        modifier
            .heightIn(min = 48.dp)
            .clip(shape)
            .background(if (filled) Brush.horizontalGradient(listOf(c.copy(alpha = 0.30f), c.copy(alpha = 0.12f))) else Brush.linearGradient(listOf(Color.Transparent, Color.Transparent)))
            .border(1.dp, c.copy(alpha = if (filled) 0.8f else 0.45f), shape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = Space.lg, vertical = Space.md),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        if (icon != null) {
            Icon(icon, null, tint = c, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(Space.sm))
        }
        Text(text.uppercase(), style = MaterialTheme.typography.labelLarge, color = if (enabled) Nx.Text else Nx.TextFaint, maxLines = 1)
    }
}

/** Dairesel canlı gösterge. */
@Composable
fun RingGauge(
    value: Float,
    color: Color,
    modifier: Modifier = Modifier,
    size: Dp = 96.dp,
    stroke: Dp = 8.dp,
    center: @Composable () -> Unit = {},
) {
    val animated by animateFloatAsState(value.coerceIn(0f, 1f), tween(700), label = "ring")
    Box(modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val w = stroke.toPx()
            val inset = w / 2
            val arcSize = Size(this.size.width - w, this.size.height - w)
            drawArc(Nx.Line, 135f, 270f, false, topLeft = Offset(inset, inset), size = arcSize, style = Stroke(w, cap = StrokeCap.Round))
            drawArc(color.copy(alpha = 0.25f), 135f, 270f * animated, false, topLeft = Offset(inset, inset), size = arcSize, style = Stroke(w * 2.2f, cap = StrokeCap.Round))
            drawArc(
                Brush.sweepGradient(listOf(color.copy(alpha = 0.6f), color, color)),
                135f, 270f * animated, false, topLeft = Offset(inset, inset), size = arcSize, style = Stroke(w, cap = StrokeCap.Round),
            )
        }
        center()
    }
}

@Composable
fun LinearMeter(value: Float, color: Color, modifier: Modifier = Modifier) {
    val animated by animateFloatAsState(value.coerceIn(0f, 1f), tween(600), label = "meter")
    Box(modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(Nx.Line)) {
        Box(
            Modifier.fillMaxWidth(animated).height(6.dp).clip(RoundedCornerShape(3.dp))
                .background(Brush.horizontalGradient(listOf(color.copy(alpha = 0.6f), color))),
        )
    }
}

/** NEXUS'a özel tarama/yükleme animasyonu. */
@Composable
fun ScanLoader(modifier: Modifier = Modifier, size: Dp = 48.dp, color: Color = Nx.Cyan) {
    val t = rememberInfiniteTransition(label = "scan")
    val angle by t.animateFloat(0f, 360f, infiniteRepeatable(tween(1100, easing = LinearEasing)), label = "angle")
    val inner by t.animateFloat(360f, 0f, infiniteRepeatable(tween(1600, easing = LinearEasing)), label = "inner")
    Canvas(modifier.size(size)) {
        val w = 3.dp.toPx()
        drawArc(color, angle, 90f, false, style = Stroke(w, cap = StrokeCap.Round))
        drawArc(color.copy(alpha = 0.35f), angle + 180f, 60f, false, style = Stroke(w, cap = StrokeCap.Round))
        val pad = this.size.minDimension * 0.22f
        drawArc(
            Nx.Violet, inner, 120f, false,
            topLeft = Offset(pad, pad), size = Size(this.size.width - pad * 2, this.size.height - pad * 2),
            style = Stroke(w * 0.8f, cap = StrokeCap.Round),
        )
        drawCircle(color, radius = 2.5.dp.toPx())
    }
}

/** Hızlı kontrol kutucuğu (dokun: aç/kapat, uzun bas: ilgili sistem ekranı). */
@Composable
fun ControlTile(
    icon: ImageVector,
    label: String,
    status: String,
    active: Boolean,
    modifier: Modifier = Modifier,
    accent: Color = Nx.Cyan,
    onLongClick: (() -> Unit)? = null,
    onClick: () -> Unit,
) {
    val c = if (active) accent else Nx.TextDim
    NeonCard(modifier, accent = if (active) accent else Nx.Line, glow = active, onClick = onClick, onLongClick = onLongClick, contentPadding = PaddingValues(Space.md)) {
        Box(
            Modifier.size(36.dp).clip(CircleShape).background(c.copy(alpha = if (active) 0.18f else 0.08f)),
            contentAlignment = Alignment.Center,
        ) { Icon(icon, null, tint = c, modifier = Modifier.size(20.dp)) }
        Spacer(Modifier.height(Space.sm))
        Text(label, style = MaterialTheme.typography.titleSmall, color = Nx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(status, style = MaterialTheme.typography.labelSmall, color = c, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun LevelSlider(
    icon: ImageVector,
    label: String,
    value: Float,
    onValueChange: (Float) -> Unit,
    modifier: Modifier = Modifier,
    accent: Color = Nx.Cyan,
    enabled: Boolean = true,
    onValueChangeFinished: (() -> Unit)? = null,
) {
    Column(modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icon, null, tint = if (enabled) accent else Nx.TextFaint, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(Space.sm))
            Text(label, style = MaterialTheme.typography.bodyMedium, color = Nx.Text, modifier = Modifier.weight(1f))
            Text("%${(value * 100).toInt()}", style = MaterialTheme.typography.labelLarge, color = if (enabled) accent else Nx.TextFaint)
        }
        Slider(
            value = value,
            onValueChange = onValueChange,
            onValueChangeFinished = onValueChangeFinished,
            enabled = enabled,
            colors = SliderDefaults.colors(
                thumbColor = accent,
                activeTrackColor = accent,
                inactiveTrackColor = Nx.Line,
                activeTickColor = Color.Transparent,
                inactiveTickColor = Color.Transparent,
            ),
        )
    }
}

@Composable
fun NexusSwitch(checked: Boolean, onCheckedChange: (Boolean) -> Unit, enabled: Boolean = true) {
    Switch(
        checked = checked,
        onCheckedChange = onCheckedChange,
        enabled = enabled,
        colors = SwitchDefaults.colors(
            checkedThumbColor = Nx.Void,
            checkedTrackColor = Nx.Cyan,
            uncheckedThumbColor = Nx.TextDim,
            uncheckedTrackColor = Nx.Panel,
            uncheckedBorderColor = Nx.LineBright,
        ),
    )
}

@Composable
fun SettingRow(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    icon: ImageVector? = null,
    accent: Color = Nx.Cyan,
    onClick: (() -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
) {
    Row(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(12.dp))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
            .padding(vertical = Space.md, horizontal = Space.xs),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, null, tint = accent, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(Space.md))
        }
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = Nx.Text)
            if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
        }
        trailing?.invoke()
    }
}

@Composable
fun InfoRow(label: String, value: String, valueColor: Color = Nx.Text) {
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.Top) {
        Text(label, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim, modifier = Modifier.weight(0.42f))
        Text(value, style = MaterialTheme.typography.bodySmall.copy(fontFamily = MonoFamily), color = valueColor, modifier = Modifier.weight(0.58f))
    }
}

@Composable
fun EmptyState(icon: ImageVector, title: String, body: String, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    Column(modifier.fillMaxWidth().padding(Space.xl), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.size(64.dp).clip(CircleShape).background(Nx.Cyan.copy(alpha = 0.08f)), contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = Nx.Cyan, modifier = Modifier.size(30.dp))
        }
        Spacer(Modifier.height(Space.md))
        Text(title, style = MaterialTheme.typography.titleMedium, color = Nx.Text)
        Spacer(Modifier.height(Space.xs))
        Text(body, style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
        if (action != null) {
            Spacer(Modifier.height(Space.lg))
            action()
        }
    }
}

/** Ekran başlığı (geri düğmeli veya düğmesiz). */
@Composable
fun ScreenHeader(
    title: String,
    subtitle: String? = null,
    onBack: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {},
) {
    Row(
        Modifier.fillMaxWidth().statusBarsPadding().padding(start = if (onBack == null) Space.screen else Space.xs, end = Space.sm, top = Space.md, bottom = Space.sm),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, stringResource(R.string.back), tint = Nx.Text) }
        }
        Column(Modifier.weight(1f)) {
            if (subtitle != null) Text(subtitle.uppercase(), style = MaterialTheme.typography.labelSmall, color = Nx.Cyan)
            Text(title, style = MaterialTheme.typography.headlineSmall, color = Nx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        actions()
    }
}

@Composable
fun ConfirmDialog(
    title: String,
    text: String,
    confirm: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    danger: Boolean = false,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Nx.PanelHigh,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { Text(text, style = MaterialTheme.typography.bodyMedium, color = Nx.TextDim) },
        confirmButton = {
            TextButton(onClick = { onConfirm(); onDismiss() }) {
                Text(confirm, color = if (danger) Nx.Red else Nx.Cyan, fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel), color = Nx.TextDim) } },
    )
}

@Composable
fun AccentIcon(icon: ImageVector, color: Color, modifier: Modifier = Modifier, size: Dp = 40.dp) {
    Box(
        modifier.size(size).clip(RoundedCornerShape(12.dp)).background(color.copy(alpha = 0.14f))
            .border(1.dp, color.copy(alpha = 0.35f), RoundedCornerShape(12.dp)),
        contentAlignment = Alignment.Center,
    ) { Icon(icon, null, tint = color, modifier = Modifier.size(size * 0.5f)) }
}
