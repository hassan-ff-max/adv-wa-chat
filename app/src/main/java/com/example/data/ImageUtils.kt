package com.example.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.util.Base64
import com.google.firebase.Timestamp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object ImageUtils {
    suspend fun encodeUriToDataUri(
        context: Context,
        uri: Uri,
        maxDimension: Int = 512,
        maxBytes: Int = 160_000
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val resolver = context.contentResolver
            val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
                ?: return@withContext Result.failure(IllegalArgumentException("Unable to read selected image"))

            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sampleSize = 1
            while (bounds.outWidth / sampleSize > maxDimension * 2 || bounds.outHeight / sampleSize > maxDimension * 2) {
                sampleSize *= 2
            }
            val decodeOpts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
            val original = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
                ?: return@withContext Result.failure(IllegalArgumentException("Unsupported image format"))

            val scale = minOf(
                1f,
                maxDimension.toFloat() / original.width.coerceAtLeast(1),
                maxDimension.toFloat() / original.height.coerceAtLeast(1)
            )
            val targetW = (original.width * scale).toInt().coerceAtLeast(1)
            val targetH = (original.height * scale).toInt().coerceAtLeast(1)
            val scaled = if (scale < 1f) {
                Bitmap.createScaledBitmap(original, targetW, targetH, true)
            } else {
                original
            }

            var quality = 82
            var encodedBytes: ByteArray
            do {
                val out = ByteArrayOutputStream()
                scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
                encodedBytes = out.toByteArray()
                quality -= 12
            } while (encodedBytes.size > maxBytes && quality >= 30)

            if (scaled !== original) scaled.recycle()
            original.recycle()

            if (encodedBytes.size > maxBytes) {
                return@withContext Result.failure(IllegalArgumentException("Image too large after compression"))
            }

            val b64 = Base64.encodeToString(encodedBytes, Base64.NO_WRAP)
            Result.success("data:image/jpeg;base64,$b64")
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun decodeDataUriToBitmap(dataUri: String): Bitmap? {
        if (!dataUri.startsWith("data:image/")) return null
        val comma = dataUri.indexOf(',')
        if (comma == -1) return null
        return try {
            val raw = Base64.decode(dataUri.substring(comma + 1), Base64.DEFAULT)
            BitmapFactory.decodeByteArray(raw, 0, raw.size)
        } catch (_: Exception) {
            null
        }
    }
}

object TimeFormatter {
    private val timeFmt = SimpleDateFormat("HH:mm", Locale.getDefault())
    private val dateFmt = SimpleDateFormat("MMM d", Locale.getDefault())
    private val fullFmt = SimpleDateFormat("MMM d, yyyy · HH:mm", Locale.getDefault())

    fun formatShort(ts: Timestamp?): String {
        val date = ts?.toDate() ?: return ""
        val diff = System.currentTimeMillis() - date.time
        return if (diff < 86_400_000L) timeFmt.format(date) else dateFmt.format(date)
    }

    fun formatFull(ts: Timestamp?): String {
        val date = ts?.toDate() ?: return "Just now"
        return fullFmt.format(date)
    }

    fun formatRelative(ts: Timestamp?): String {
        val date = ts?.toDate() ?: return "Just now"
        val diffSec = ((System.currentTimeMillis() - date.time) / 1000L).coerceAtLeast(0L)
        return when {
            diffSec < 60 -> "Just now"
            diffSec < 3600 -> "${diffSec / 60}m ago"
            diffSec < 86400 -> "${diffSec / 3600}h ago"
            else -> dateFmt.format(date)
        }
    }

    fun formatDateOnly(ts: Timestamp?): String {
        val date = ts?.toDate() ?: Date()
        return SimpleDateFormat("MMM d, yyyy", Locale.getDefault()).format(date)
    }
}
