package com.shadow.app.presentation.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.shadow.app.R
import com.shadow.app.domain.model.AccountErrorCode

@Composable
fun errorMessage(code: AccountErrorCode): String = stringResource(
    when (code) {
        AccountErrorCode.INVALID_EMAIL -> R.string.err_invalid_email
        AccountErrorCode.WEAK_PASSWORD -> R.string.err_weak_password
        AccountErrorCode.EMAIL_IN_USE -> R.string.err_email_in_use
        AccountErrorCode.USERNAME_TAKEN -> R.string.err_username_taken
        AccountErrorCode.USERNAME_EMPTY -> R.string.err_username_empty
        AccountErrorCode.USERNAME_FORMAT -> R.string.err_username_format
        AccountErrorCode.USERNAME_RESERVED -> R.string.err_username_reserved
        AccountErrorCode.INVALID_DISPLAY_NAME -> R.string.err_display_name
        AccountErrorCode.INVALID_BIO -> R.string.err_bio
        AccountErrorCode.INVALID_AVATAR -> R.string.err_avatar
        AccountErrorCode.INVALID_CREDENTIALS -> R.string.err_credentials
        AccountErrorCode.TOO_MANY_REQUESTS -> R.string.err_too_many
        AccountErrorCode.NETWORK -> R.string.err_network
        AccountErrorCode.REQUIRES_RECENT_LOGIN -> R.string.err_recent_login
        AccountErrorCode.COOLDOWN -> R.string.err_cooldown
        AccountErrorCode.PREMIUM_REQUIRED -> R.string.err_premium
        AccountErrorCode.NOT_SIGNED_IN -> R.string.err_not_signed_in
        AccountErrorCode.NOT_CONFIGURED -> R.string.backend_not_configured
        AccountErrorCode.PERMISSION -> R.string.err_permission
        AccountErrorCode.CONSENT_REQUIRED -> R.string.err_consent
        AccountErrorCode.INVALID_REPLY -> R.string.err_invalid_reply
        AccountErrorCode.INVALID_REPORT -> R.string.err_invalid_report
        AccountErrorCode.ALREADY_REPORTED -> R.string.err_already_reported
        AccountErrorCode.MESSAGE_NOT_FOUND -> R.string.err_message_not_found
        AccountErrorCode.UNKNOWN -> R.string.err_unknown
    },
)

@Composable
fun ErrorText(code: AccountErrorCode?) {
    if (code != null) Text(errorMessage(code), color = MaterialTheme.colorScheme.error, fontSize = 13.sp)
}

@Composable
fun ShadowField(
    label: String, value: String, onChange: (String) -> Unit, modifier: Modifier = Modifier,
    password: Boolean = false, email: Boolean = false, singleLine: Boolean = true, supporting: String? = null,
) {
    OutlinedTextField(
        value = value, onValueChange = onChange, label = { Text(label) }, singleLine = singleLine,
        modifier = modifier.fillMaxWidth(),
        visualTransformation = if (password) PasswordVisualTransformation() else VisualTransformation.None,
        keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else if (email) KeyboardType.Email else KeyboardType.Text),
        supportingText = supporting?.let { { Text(it) } },
    )
}

@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, enabled: Boolean = true, modifier: Modifier = Modifier) {
    Button(onClick = onClick, enabled = enabled, modifier = modifier.fillMaxWidth()) { Text(text) }
}

/** Hazır avatar: kimlikten (a01..a24) türetilen renk + simge. Dosya yüklemesi yoktur (Spark: Storage yok). */
@Composable
fun AvatarBadge(avatarId: String, size: Dp = 72.dp) {
    val n = avatarId.drop(1).toIntOrNull() ?: 1
    val hue = (n * 47 % 360).toFloat()
    val color = Color.hsv(hue, 0.55f, 0.85f)
    val glyph = listOf("◐", "◑", "◒", "◓", "✦", "✧", "☾", "☽")[n % 8]
    Box(
        modifier = Modifier.size(size).clip(CircleShape).background(color.copy(alpha = 0.35f)),
        contentAlignment = Alignment.Center,
    ) { Text(glyph, color = color, fontSize = (size.value * 0.45f).sp, fontWeight = FontWeight.Bold) }
}
