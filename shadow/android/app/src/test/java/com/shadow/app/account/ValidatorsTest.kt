package com.shadow.app.account

import com.shadow.app.domain.Themes
import com.shadow.app.domain.Validators
import com.shadow.app.domain.model.AccountErrorCode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ValidatorsTest {
    @Test fun `gecerli kullanici adlari kabul edilir ve buyuk harf normallestirilir`() {
        assertNull(Validators.usernameError("ali_01"))
        assertNull(Validators.usernameError("  ALI_01 "))
        assertEquals("ali_01", Validators.normalizeUsername("  ALI_01 "))
    }

    @Test fun `bos biçim ve rezerve kullanici adlari reddedilir`() {
        assertEquals(AccountErrorCode.USERNAME_EMPTY, Validators.usernameError("   "))
        for (bad in listOf("ab", "a".repeat(21), "ali baba", "ali-veli", "alı", "ali.veli")) {
            assertEquals(bad, AccountErrorCode.USERNAME_FORMAT, Validators.usernameError(bad))
        }
        for (r in listOf("admin", "ADMIN", "shadow", "login", "app", "settings")) {
            assertEquals(r, AccountErrorCode.USERNAME_RESERVED, Validators.usernameError(r))
        }
    }

    @Test fun `eposta sifre gorunen ad ve biyografi sinirlari`() {
        assertTrue(Validators.isValidEmail("a@b.dev")); assertFalse(Validators.isValidEmail("a@b")); assertFalse(Validators.isValidEmail("ab.dev"))
        assertFalse(Validators.isValidPassword("1234567")); assertTrue(Validators.isValidPassword("12345678")); assertFalse(Validators.isValidPassword("x".repeat(129)))
        assertFalse(Validators.isValidDisplayName("   ")); assertTrue(Validators.isValidDisplayName("Ali")); assertFalse(Validators.isValidDisplayName("x".repeat(41)))
        assertTrue(Validators.isValidBio("x".repeat(160))); assertFalse(Validators.isValidBio("x".repeat(161)))
    }

    @Test fun `avatar ve tema kimlikleri`() {
        assertEquals(24, Validators.AVATAR_IDS.size)
        assertTrue(Validators.AVATAR_IDS.all(Validators::isValidAvatar))
        assertFalse(Validators.isValidAvatar("a1")); assertFalse(Validators.isValidAvatar("b01"))
        assertTrue(Themes.ALL.filter { it.premium }.all { Validators.isPremiumTheme(it.id) })
        assertTrue(Themes.ALL.filter { !it.premium }.none { Validators.isPremiumTheme(it.id) })
    }

    /** Web ile aynı rezerve ad listesi: iki platformun kuralları ayrışmamalı. */
    @Test fun `rezerve liste web ile ayni`() {
        val web = setOf(
            "admin", "administrator", "root", "shadow", "support", "help", "api", "app", "login", "signup", "register",
            "settings", "privacy", "terms", "about", "null", "undefined", "moderator", "system", "staff", "official",
        )
        assertEquals(web, Validators.RESERVED_USERNAMES)
    }
}
