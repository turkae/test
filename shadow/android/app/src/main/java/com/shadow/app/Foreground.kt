package com.shadow.app

/** Uygulama ekranda mı? Ön plandayken web arayüzü sesi/rozeti kendisi yönetir; arka plan dinleyici yinelenen bildirim göndermez. */
object Foreground { @Volatile var visible = false }
