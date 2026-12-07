package com.shadow.app.share

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.core.content.FileProvider
import com.shadow.app.domain.TextWrap
import java.io.File

/**
 * Yanıt kartı: sosyal medya hikâyesine uygun DİKEY 1080×1920 PNG (web ile aynı yerleşim). Karta GÖNDEREN KİMLİĞİ YAZILMAZ.
 * Çizim android.graphics ile yapılır; yalnızca cihazda/CI derlemesinde doğrulanır (JVM birim testi yoktur — metin yerleşimi
 * [TextWrap] içinde ayrı ve testlidir).
 */
object StoryCardRenderer {
    const val W = 1080
    const val H = 1920

    data class Input(
        val question: String?, val message: String, val reply: String, val footer: String,
        val brand: String, val anonymousLabel: String, val replyLabel: String,
    )

    private fun paint(color: Int, size: Float, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        this.color = color; textSize = size; typeface = if (bold) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
    }

    /** Kutuya sığan en büyük yazı boyutu (max→min, 4'er adım); sığmazsa son boyutta "…" ile kırpılır. */
    private fun fit(text: String, color: Int, maxW: Float, maxH: Float, max: Int, min: Int, bold: Boolean): Pair<Paint, List<String>> {
        var size = max
        while (size >= min) {
            val p = paint(color, size.toFloat(), bold)
            val lines = TextWrap.wrapLines({ p.measureText(it) }, text, maxW)
            if (lines.size * size * 1.28f <= maxH) return p to lines
            size -= 4
        }
        val p = paint(color, min.toFloat(), bold)
        val lines = TextWrap.clampLines(TextWrap.wrapLines({ p.measureText(it) }, text, maxW), maxOf(1, (maxH / (min * 1.28f)).toInt()))
        return p to lines
    }

    fun render(i: Input): Bitmap {
        val bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val bg = Paint().apply {
            shader = LinearGradient(0f, 0f, W * 0.4f, H.toFloat(), intArrayOf(0xFF08040F.toInt(), 0xFF1A0F2E.toInt(), 0xFF2A1250.toInt()),
                floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        }
        c.drawRect(0f, 0f, W.toFloat(), H.toFloat(), bg)

        val brand = paint(0xFFD9A8FF.toInt(), 96f, true).apply { textAlign = Paint.Align.CENTER; setShadowLayer(36f, 0f, 0f, 0xFFB24BFF.toInt()) }
        c.drawText(i.brand, W / 2f, 250f, brand)

        val pad = 90f; val w = W - pad * 2; val inner = w - 100f

        val msgY = 380f; val msgH = 560f
        val box = RectF(pad, msgY, pad + w, msgY + msgH)
        c.drawRoundRect(box, 44f, 44f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF120A1F.toInt() })
        c.drawRoundRect(box, 44f, 44f, Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 4f; color = 0xFFB24BFF.toInt() })
        c.drawText(i.anonymousLabel.uppercase(), pad + 50f, msgY + 76f, paint(0xFFA595C4.toInt(), 34f, true))
        var top = msgY + 120f
        if (!i.question.isNullOrBlank()) {
            val (qp, ql) = fit(i.question, 0xFFD9A8FF.toInt(), inner, 110f, 36, 28, false)
            ql.forEachIndexed { n, l -> c.drawText(l, pad + 50f, top + 36f + n * 46f, qp) }
            top += ql.size * 46f + 28f
        }
        val (mp, ml) = fit(i.message, 0xFFF4EEFF.toInt(), inner, msgY + msgH - top - 50f, 64, 32, true)
        ml.forEachIndexed { n, l -> c.drawText(l, pad + 50f, top + mp.textSize + n * mp.textSize * 1.28f, mp) }

        val repY = msgY + msgH + 60f; val repH = 620f
        val rBox = RectF(pad, repY, pad + w, repY + repH)
        c.drawRoundRect(rBox, 44f, 44f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(pad, repY, pad + w, repY + repH, 0xFFB24BFF.toInt(), 0xFF7B2CFF.toInt(), Shader.TileMode.CLAMP)
        })
        c.drawText(i.replyLabel.uppercase(), pad + 50f, repY + 76f, paint(0xBFFFFFFF.toInt(), 34f, true))
        val (rp, rl) = fit(i.reply, Color.WHITE, inner, repH - 170f, 64, 32, true)
        rl.forEachIndexed { n, l -> c.drawText(l, pad + 50f, repY + 130f + rp.textSize + n * rp.textSize * 1.28f, rp) }

        val fp = paint(0xFFD9A8FF.toInt(), 40f, true).apply { textAlign = Paint.Align.CENTER }
        TextWrap.clampLines(TextWrap.wrapLines({ fp.measureText(it) }, i.footer, w), 2).forEachIndexed { n, l -> c.drawText(l, W / 2f, 1740f + n * 52f, fp) }
        return bmp
    }

    /** PNG'yi önbelleğe yazıp FileProvider ile paylaşım sayfasını açar (depolama izni gerekmez). Arka plan iş parçacığında çağrılmalı. */
    fun saveForShare(context: Context, bmp: Bitmap, id: String): Intent {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        val file = File(dir, "shadow-$id.png")
        file.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"; putExtra(Intent.EXTRA_STREAM, uri); addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        return Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
}
