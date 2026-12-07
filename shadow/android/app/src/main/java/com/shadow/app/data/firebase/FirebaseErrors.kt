package com.shadow.app.data.firebase

import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseAuthRecentLoginRequiredException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.FirebaseAuthWeakPasswordException
import com.google.firebase.firestore.FirebaseFirestoreException
import com.shadow.app.domain.model.AccountErrorCode
import com.shadow.app.domain.model.AccountException
import kotlinx.coroutines.CancellationException

/** Firebase istisnalarını uygulama hata kodlarına çevirir (web: shared/auth/errors.ts ile aynı eşleme). */
internal fun mapFirebaseError(e: Throwable): AccountException = when (e) {
    is CancellationException -> throw e   // iptal hataya çevrilmez
    is AccountException -> e
    // FirebaseAuthWeakPasswordException, InvalidCredentials'ın alt sınıfıdır: önce o denetlenmeli.
    is FirebaseAuthWeakPasswordException -> AccountException(AccountErrorCode.WEAK_PASSWORD, e)
    is FirebaseAuthUserCollisionException -> AccountException(AccountErrorCode.EMAIL_IN_USE, e)
    is FirebaseAuthInvalidCredentialsException ->
        AccountException(if (e.errorCode == "ERROR_INVALID_EMAIL") AccountErrorCode.INVALID_EMAIL else AccountErrorCode.INVALID_CREDENTIALS, e)
    is FirebaseAuthInvalidUserException -> AccountException(AccountErrorCode.INVALID_CREDENTIALS, e)
    is FirebaseAuthRecentLoginRequiredException -> AccountException(AccountErrorCode.REQUIRES_RECENT_LOGIN, e)
    is FirebaseTooManyRequestsException -> AccountException(AccountErrorCode.TOO_MANY_REQUESTS, e)
    is FirebaseNetworkException -> AccountException(AccountErrorCode.NETWORK, e)
    is FirebaseFirestoreException -> when (e.code) {
        FirebaseFirestoreException.Code.PERMISSION_DENIED -> AccountException(AccountErrorCode.PERMISSION, e)
        FirebaseFirestoreException.Code.UNAVAILABLE -> AccountException(AccountErrorCode.NETWORK, e)
        else -> AccountException(AccountErrorCode.UNKNOWN, e)
    }
    else -> AccountException(AccountErrorCode.UNKNOWN, e)
}
