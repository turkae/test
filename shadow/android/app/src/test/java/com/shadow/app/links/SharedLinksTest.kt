package com.shadow.app.links

import com.shadow.app.domain.links.SharedLink
import com.shadow.app.domain.links.SharedLinks
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

private const val BASE = "https://shadow.example.app"

class SharedLinksTest {
    private fun p(s: String) = SharedLinks.parse(s, BASE)

    @Test fun `profil baglantisi ve kullanici adi cozulur`() {
        assertEquals(SharedLink.Profile("ali_01"), p("https://shadow.example.app/ali_01"))
        assertEquals(SharedLink.Profile("ali_01"), p("https://SHADOW.example.app/Ali_01/"))
        assertEquals(SharedLink.Profile("ali_01"), p("@Ali_01"))
        assertEquals(SharedLink.Profile("ali_01"), p("  ali_01  "))
    }

    @Test fun `oyun baglantisi cozulur`() {
        assertEquals(SharedLink.Game("abcdefghij0123456789"), p("https://shadow.example.app/g/abcdefghij0123456789"))
        assertEquals(SharedLink.Game("abcdefghij0123456789"), p("g/abcdefghij0123456789"))
    }

    @Test fun `baska site kullanici bilgisi ve yanlis port reddedilir`() {
        assertNull(p("https://evil.example.com/ali_01"))
        assertNull(p("https://shadow.example.app.evil.com/ali_01"))
        assertNull(p("https://user:pw@shadow.example.app/ali_01"))
        assertNull(p("https://shadow.example.app:8443/ali_01"))
        assertNull(p("javascript://shadow.example.app/ali_01"))
        assertNull(p("intent://shadow.example.app/ali_01"))
    }

    @Test fun `gecersiz yol rezerve ad ve kisa kimlik reddedilir`() {
        assertNull(p(""))
        assertNull(p("admin"))
        assertNull(p("ab"))
        assertNull(p("https://shadow.example.app/g/kisa"))
        assertNull(p("https://shadow.example.app/g/ABCDEFGHIJ0123456789"))
        assertNull(p("https://shadow.example.app/a/b/c"))
        assertNull(p("ali veli"))
        assertNull(p("x".repeat(400)))
    }

    @Test fun `acilacak adres temelden kurulur sorgu ve parca aktarilmaz`() {
        val link = p("https://shadow.example.app/ali_01?utm=x&redirect=https://evil.com#frag")
        assertEquals("https://shadow.example.app/u/ali_01", SharedLinks.url(link!!, "$BASE/"))
        assertEquals("https://shadow.example.app/g/abcdefghij0123456789", SharedLinks.url(SharedLink.Game("abcdefghij0123456789"), BASE))
    }

    @Test
    fun `bos temel adres yapilandirilmamis sayilir ve hicbir baglanti cozulmez`() {
        assertNull(SharedLinks.parse("ali_01", ""))
        assertNull(SharedLinks.parse("https://shadow.example.app/ali_01", "  "))
    }

    @Test
    fun `u yolu profil baglantisi olarak cozulur ve eski kisa yol da calisir`() {
        assertEquals(SharedLink.Profile("ali_01"), p("https://shadow.example.app/u/ali_01"))
        assertEquals(SharedLink.Profile("ali_01"), p("https://shadow.example.app/ali_01"))
        assertNull(p("https://shadow.example.app/u/ali_01/ekstra"))
        assertNull(p("https://kotu.example.com/u/ali_01"))
    }
}
