package com.turkae.uygulamam.ui.screens

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.NavHostController
import com.turkae.uygulamam.R
import com.turkae.uygulamam.permissions.NexusPermission
import com.turkae.uygulamam.ui.LocalContainer
import com.turkae.uygulamam.ui.bottomInsetPadding
import com.turkae.uygulamam.ui.components.NeonButton
import com.turkae.uygulamam.ui.components.NeonCard
import com.turkae.uygulamam.ui.components.Pill
import com.turkae.uygulamam.ui.components.ScreenHeader
import com.turkae.uygulamam.ui.theme.Nx
import com.turkae.uygulamam.ui.theme.Space

@Composable
fun PermissionsScreen(nav: NavHostController) {
    val center = LocalContainer.current.permissions
    val state by center.state.collectAsStateWithLifecycle()
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { center.refresh() }

    val notifLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { center.refresh() }
    val locationLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        // İzin penceresi artık gösterilmiyorsa (kalıcı ret) uygulama bilgisi ekranı açılır.
        if (r.values.none { it } && !center.refresh().getValue(NexusPermission.LOCATION)) center.open(NexusPermission.LOCATION) else center.refresh()
    }
    val request: (NexusPermission) -> Unit = { p ->
        if (p == NexusPermission.POST_NOTIFICATIONS && center.needsRuntimeRequest(p) && Build.VERSION.SDK_INT >= 33) {
            notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        } else if (p == NexusPermission.LOCATION && !state.getOrDefault(p, false)) {
            locationLauncher.launch(com.turkae.uygulamam.permissions.LOCATION_PERMISSIONS)
        } else {
            center.open(p)
        }
    }

    LazyColumn(contentPadding = bottomInsetPadding(24), verticalArrangement = Arrangement.spacedBy(Space.sm)) {
        item {
            ScreenHeader(stringResource(R.string.permissions_title), subtitle = stringResource(R.string.permissions_ratio, state.count { it.value }, NexusPermission.entries.size), onBack = { nav.popBackStack() })
            NeonCard(accent = Nx.Line) {
                Text(stringResource(R.string.permissions_intro), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
        }
        items(NexusPermission.entries.toList(), key = { it.name }) { p -> PermissionCard(p, state[p] == true) { request(p) } }
    }
}

@Composable
private fun PermissionCard(p: NexusPermission, granted: Boolean, onGrant: () -> Unit) {
    var expanded by rememberSaveable(p.name) { mutableStateOf(!granted) }
    val color = if (granted) Nx.Green else if (p.essential) Nx.Orange else Nx.TextDim
    NeonCard(accent = color, onClick = { expanded = !expanded }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(if (granted) Icons.Rounded.CheckCircle else Icons.Rounded.ErrorOutline, null, tint = color)
            Spacer(Modifier.width(Space.md))
            Column(Modifier.weight(1f)) {
                Text(stringResource(p.title), style = MaterialTheme.typography.titleSmall, color = Nx.Text)
                Text(stringResource(p.purpose), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            }
            Pill(
                stringResource(if (granted) R.string.granted else if (p.essential) R.string.recommended else R.string.optional),
                color,
            )
        }
        if (expanded) {
            Spacer(Modifier.height(Space.sm))
            Text(stringResource(R.string.perm_used_for), style = MaterialTheme.typography.labelSmall, color = Nx.Cyan)
            Text(stringResource(p.features), style = MaterialTheme.typography.bodySmall, color = Nx.Text)
            Spacer(Modifier.height(Space.xs))
            Text(stringResource(R.string.perm_how), style = MaterialTheme.typography.labelSmall, color = Nx.Cyan)
            Text(stringResource(p.howTo), style = MaterialTheme.typography.bodySmall, color = Nx.TextDim)
            Spacer(Modifier.height(Space.sm))
            NeonButton(
                stringResource(if (granted) R.string.manage else R.string.grant_access), onGrant,
                Modifier.fillMaxWidth(), accent = if (granted) Nx.TextDim else Nx.Cyan, filled = !granted,
            )
        }
    }
}
