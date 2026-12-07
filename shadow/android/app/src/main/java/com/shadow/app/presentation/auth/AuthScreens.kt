package com.shadow.app.presentation.auth

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalConfiguration
import androidx.hilt.navigation.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.shadow.app.R
import com.shadow.app.presentation.components.ErrorText
import com.shadow.app.presentation.components.PrimaryButton
import com.shadow.app.presentation.components.ShadowField

@Composable
private fun AuthScaffold(title: String, content: @Composable () -> Unit) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(stringResource(R.string.app_name), color = MaterialTheme.colorScheme.primary, fontSize = 32.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 5.sp)
            Text(title, color = MaterialTheme.colorScheme.onBackground, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
            content()
        }
    }
}

@Composable
private fun currentLocaleTag(): String = if (LocalConfiguration.current.locales[0].language == "en") "en" else "tr"

@Composable
fun LoginScreen(onRegister: () -> Unit, onForgot: () -> Unit, vm: LoginViewModel = hiltViewModel()) {
    val s by vm.state.collectAsStateWithLifecycle()
    AuthScaffold(stringResource(R.string.auth_login_title)) {
        ShadowField(stringResource(R.string.auth_email), s.email, vm::onEmail, email = true)
        ShadowField(stringResource(R.string.auth_password), s.password, vm::onPassword, password = true)
        ErrorText(s.error)
        PrimaryButton(stringResource(if (s.busy) R.string.common_loading else R.string.auth_login_submit), vm::submit, enabled = !s.busy)
        TextButton(onClick = onForgot) { Text(stringResource(R.string.auth_forgot_link)) }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.auth_no_account), color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton(onClick = onRegister) { Text(stringResource(R.string.auth_register_title)) }
        }
    }
}

@Composable
fun RegisterScreen(onLogin: () -> Unit, vm: RegisterViewModel = hiltViewModel()) {
    val s by vm.state.collectAsStateWithLifecycle()
    vm.locale = currentLocaleTag()
    AuthScaffold(stringResource(R.string.auth_register_title)) {
        ShadowField(stringResource(R.string.auth_username), s.username, vm::onUsername, supporting = stringResource(R.string.auth_username_hint))
        ShadowField(stringResource(R.string.auth_display_name), s.displayName, vm::onDisplayName)
        ShadowField(stringResource(R.string.auth_email), s.email, vm::onEmail, email = true)
        ShadowField(stringResource(R.string.auth_password), s.password, vm::onPassword, password = true, supporting = stringResource(R.string.auth_password_hint))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = s.consent, onCheckedChange = vm::onConsent)
            Text(stringResource(R.string.auth_consent), color = MaterialTheme.colorScheme.onBackground, fontSize = 13.sp)
        }
        ErrorText(s.error)
        PrimaryButton(stringResource(if (s.busy) R.string.common_loading else R.string.auth_register_submit), vm::submit, enabled = !s.busy)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(stringResource(R.string.auth_have_account), color = MaterialTheme.colorScheme.onSurfaceVariant)
            TextButton(onClick = onLogin) { Text(stringResource(R.string.auth_login_title)) }
        }
    }
}

@Composable
fun ForgotScreen(onBack: () -> Unit, vm: ForgotViewModel = hiltViewModel()) {
    val s by vm.state.collectAsStateWithLifecycle()
    AuthScaffold(stringResource(R.string.auth_forgot_title)) {
        ShadowField(stringResource(R.string.auth_email), s.email, vm::onEmail, email = true)
        ErrorText(s.error)
        if (s.sent) Text(stringResource(R.string.auth_forgot_sent), color = MaterialTheme.colorScheme.tertiary)
        PrimaryButton(stringResource(if (s.busy) R.string.common_loading else R.string.auth_forgot_submit), vm::submit, enabled = !s.busy)
        TextButton(onClick = onBack) { Text(stringResource(R.string.auth_login_title)) }
    }
}

/** Auth hesabı var ama users belgesi yok (kayıt yarıda kalmış): kullanıcı adını seçip tamamlar ya da çıkış yapar. */
@Composable
fun CompleteRegistrationScreen(onLogout: () -> Unit, vm: CompleteRegistrationViewModel = hiltViewModel()) {
    val s by vm.state.collectAsStateWithLifecycle()
    vm.locale = currentLocaleTag()
    AuthScaffold(stringResource(R.string.auth_complete_title)) {
        Text(stringResource(R.string.auth_complete_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
        ShadowField(stringResource(R.string.auth_username), s.username, vm::onUsername, supporting = stringResource(R.string.auth_username_hint))
        ShadowField(stringResource(R.string.auth_display_name), s.displayName, vm::onDisplayName)
        ErrorText(s.error)
        PrimaryButton(stringResource(if (s.busy) R.string.common_loading else R.string.auth_complete_submit), vm::submit, enabled = !s.busy)
        TextButton(onClick = onLogout) { Text(stringResource(R.string.nav_logout)) }
    }
}
