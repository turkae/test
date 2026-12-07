package com.turkae.uygulamam.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Apps
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.Image
import com.turkae.nexus.core.command.TurkishText
import com.turkae.uygulamam.R
import com.turkae.uygulamam.device.InstalledApp
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space

@Composable
fun nexusFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = Nx.Cyan,
    unfocusedBorderColor = Nx.Line,
    focusedContainerColor = Nx.Panel,
    unfocusedContainerColor = Nx.Panel,
    focusedLabelColor = Nx.Cyan,
    unfocusedLabelColor = Nx.TextDim,
    cursorColor = Nx.Cyan,
)

@Composable
fun NexusField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    singleLine: Boolean = true,
    placeholder: String? = null,
    keyboardType: KeyboardType = KeyboardType.Text,
    supporting: String? = null,
    isError: Boolean = false,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        label = { Text(label) },
        placeholder = placeholder?.let { { Text(it, color = Nx.TextFaint) } },
        supportingText = supporting?.let { { Text(it, color = if (isError) Nx.Red else Nx.TextFaint) } },
        isError = isError,
        singleLine = singleLine,
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
        colors = nexusFieldColors(),
    )
}

/** Tam sayı alanı; geçersiz giriş sessizce yok sayılmaz, alan kırmızıya döner. */
@Composable
fun NumberField(value: Long, onValueChange: (Long) -> Unit, label: String, range: LongRange, modifier: Modifier = Modifier, suffix: String? = null) {
    var text by remember(value) { mutableStateOf(value.toString()) }
    val parsed = text.toLongOrNull()
    val error = parsed == null || parsed !in range
    NexusField(
        value = text,
        onValueChange = { t ->
            text = t.filter { it.isDigit() || it == '-' }.take(9)
            text.toLongOrNull()?.takeIf { it in range }?.let(onValueChange)
        },
        label = if (suffix != null) "$label ($suffix)" else label,
        modifier = modifier,
        keyboardType = KeyboardType.Number,
        isError = error,
        supporting = if (error) stringResource(R.string.range_hint, range.first, range.last) else null,
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun <T> ChoiceChips(options: List<T>, selected: T?, label: @Composable (T) -> String, onSelect: (T) -> Unit, accent: Color = Nx.Cyan) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(Space.sm), verticalArrangement = Arrangement.spacedBy(2.dp)) {
        options.forEach { o ->
            FilterChip(
                selected = o == selected,
                onClick = { onSelect(o) },
                label = { Text(label(o), style = MaterialTheme.typography.labelMedium) },
                colors = FilterChipDefaults.filterChipColors(
                    containerColor = Nx.Panel,
                    labelColor = Nx.TextDim,
                    selectedContainerColor = accent.copy(alpha = 0.18f),
                    selectedLabelColor = accent,
                ),
                border = FilterChipDefaults.filterChipBorder(
                    enabled = true, selected = o == selected,
                    borderColor = Nx.Line, selectedBorderColor = accent.copy(alpha = 0.7f),
                ),
            )
        }
    }
}

@Composable
fun FormLabel(text: String) {
    Text(text.uppercase(), style = MaterialTheme.typography.labelSmall, color = Nx.TextDim, modifier = Modifier.padding(top = Space.md, bottom = Space.xs))
}

@Composable
fun AppIcon(packageName: String, size: androidx.compose.ui.unit.Dp = 36.dp) {
    val container = LocalContainer.current
    val bitmap by produceState<android.graphics.Bitmap?>(null, packageName) { value = container.apps.icon(packageName) }
    val b = bitmap
    if (b != null) Image(b.asImageBitmap(), null, modifier = Modifier.size(size))
    else Icon(Icons.Rounded.Apps, null, tint = Nx.TextFaint, modifier = Modifier.size(size))
}

/** Yüklü (başlatılabilir) uygulamalardan seçim. */
@Composable
fun AppPickerDialog(onPick: (InstalledApp) -> Unit, onDismiss: () -> Unit) {
    val container = LocalContainer.current
    var query by remember { mutableStateOf("") }
    val apps by produceState<List<InstalledApp>?>(null) { value = container.apps.launchableApps() }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = Nx.PanelHigh,
        title = { Text(stringResource(R.string.pick_app)) },
        text = {
            Column {
                NexusField(query, { query = it }, stringResource(R.string.search))
                Spacer(Modifier.padding(top = Space.sm))
                val list = apps
                if (list == null) {
                    Text(stringResource(R.string.loading), color = Nx.TextDim)
                } else {
                    val q = TurkishText.normalize(query)
                    val filtered = if (q.isBlank()) list else list.filter { TurkishText.normalize(it.label).contains(q) || it.packageName.contains(q) }
                    LazyColumn(Modifier.heightIn(max = 380.dp)) {
                        items(filtered, key = { it.packageName }) { app ->
                            Row(
                                Modifier.fillMaxWidth().clickable { onPick(app); onDismiss() }.padding(vertical = Space.sm),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                AppIcon(app.packageName, 32.dp)
                                Spacer(Modifier.width(Space.md))
                                Column(Modifier.weight(1f)) {
                                    Text(app.label, style = MaterialTheme.typography.bodyMedium, color = Nx.Text, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(app.packageName, style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.cancel), color = Nx.TextDim) } },
    )
}

/** Paket adı alanı + "Uygulama seç" düğmesi. */
@Composable
fun AppSelector(packageName: String?, label: String?, onChange: (pkg: String, label: String) -> Unit, title: String = stringResource(R.string.app)) {
    var picking by remember { mutableStateOf(false) }
    val container = LocalContainer.current
    FormLabel(title)
    Row(
        Modifier.fillMaxWidth().clickable { picking = true }.padding(vertical = Space.sm),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (packageName != null) AppIcon(packageName, 32.dp) else Icon(Icons.Rounded.Search, null, tint = Nx.Cyan)
        Spacer(Modifier.width(Space.md))
        Column(Modifier.weight(1f)) {
            Text(
                label ?: packageName?.let { container.apps.label(it) } ?: stringResource(R.string.pick_app),
                style = MaterialTheme.typography.bodyMedium, color = if (packageName == null) Nx.Cyan else Nx.Text,
            )
            if (packageName != null) Text(packageName, style = MaterialTheme.typography.labelSmall, color = Nx.TextFaint)
        }
        Text(stringResource(R.string.change), style = MaterialTheme.typography.labelMedium, color = Nx.Cyan)
    }
    if (picking) AppPickerDialog(onPick = { onChange(it.packageName, it.label) }, onDismiss = { picking = false })
}
