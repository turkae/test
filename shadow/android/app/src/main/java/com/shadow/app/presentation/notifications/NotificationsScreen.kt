package com.shadow.app.presentation.notifications

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.shadow.app.R
import com.shadow.app.domain.model.NotificationType
import com.shadow.app.presentation.components.ErrorText
import java.text.DateFormat
import java.util.Date

@Composable
fun NotificationsScreen(vm: NotificationsViewModel, onBack: () -> Unit) {
    val st by vm.state.collectAsStateWithLifecycle()
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(16.dp).verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            TextButton(onClick = onBack) { Text("← " + stringResource(R.string.nav_profile)) }
            Text(stringResource(R.string.notes_title), color = MaterialTheme.colorScheme.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold)
            Text(stringResource(R.string.notes_source), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp)
            ErrorText(st.error)
            when {
                st.disabled -> Text(stringResource(R.string.notes_disabled), color = MaterialTheme.colorScheme.tertiary)
                !st.loaded -> Text(stringResource(R.string.common_loading), color = MaterialTheme.colorScheme.onSurfaceVariant)
                st.items.isEmpty() && st.error == null -> Text(stringResource(R.string.notes_empty), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            if (st.unread > 0) OutlinedButton(onClick = vm::markAllRead, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.notes_mark_all)) }
            st.items.forEach { n ->
                Surface(color = MaterialTheme.colorScheme.surface, shape = MaterialTheme.shapes.medium, modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (!n.read) Text("●", color = MaterialTheme.colorScheme.tertiary)
                            Text(stringResource(typeLabel(n.type)), color = MaterialTheme.colorScheme.secondary, fontSize = 12.sp)
                            n.createdAtMillis?.let { Text(DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT).format(Date(it)), color = MaterialTheme.colorScheme.onSurfaceVariant, fontSize = 12.sp) }
                        }
                        Text(n.title, color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.SemiBold)
                        Text(n.body, color = MaterialTheme.colorScheme.onSurface)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (!n.read) TextButton(onClick = { vm.markRead(n.id) }) { Text(stringResource(R.string.notes_mark_read)) }
                            TextButton(onClick = { vm.delete(n.id) }) { Text(stringResource(R.string.inbox_delete), color = MaterialTheme.colorScheme.error) }
                        }
                    }
                }
            }
        }
    }
}

private fun typeLabel(t: NotificationType) = when (t) {
    NotificationType.SYSTEM -> R.string.notes_type_system
    NotificationType.MODERATION -> R.string.notes_type_moderation
    NotificationType.PREMIUM -> R.string.notes_type_premium
}
