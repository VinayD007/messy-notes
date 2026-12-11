package com.oneline.notes

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Process
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.core.content.IntentCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager
import java.io.File
import java.io.IOException
import java.util.concurrent.Executors

class IncomingSharePackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(IncomingShareModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}

class IncomingShareModule(private val context: ReactApplicationContext) :
  ReactContextBaseJavaModule(context) {
  override fun getName() = "MessyNotesIncomingShare"

  override fun initialize() {
    super.initialize()
    synchronized(pending) { eventContext = context }
  }

  override fun invalidate() {
    synchronized(pending) { if (eventContext === context) eventContext = null }
    super.invalidate()
  }

  @ReactMethod
  fun takePendingShares(promise: Promise) {
    val shares = synchronized(pending) {
      pending.toList().also { pending.clear() }
    }
    val result = Arguments.createArray()
    for (share in shares) {
      val images = Arguments.createArray()
      for (image in share.images) {
        images.pushMap(Arguments.createMap().apply {
          putString("uri", Uri.fromFile(image.file).toString())
          putString("name", image.name)
          putString("mimeType", image.mimeType)
          putDouble("size", image.file.length().toDouble())
        })
      }
      result.pushMap(Arguments.createMap().apply {
        putString("text", share.text)
        putArray("images", images)
        putBoolean("skippedImages", share.skippedImages)
      })
    }
    promise.resolve(result)
  }

  private data class Image(val file: File, val name: String, val mimeType: String)
  private data class Share(val text: String, val images: List<Image>, val skippedImages: Boolean)

  companion object {
    // Keep the native intake limits aligned with MAX_ATTACHMENTS_PER_NOTE and MAX_ATTACHMENT_SIZE_BYTES.
    private const val MAX_IMAGES = 12
    private const val MAX_IMAGE_BYTES = 25L * 1024 * 1024
    private const val EVENT = "messyNotesShareReceived"
    private val pending = mutableListOf<Share>()
    private val reader = Executors.newSingleThreadExecutor()
    private var eventContext: ReactApplicationContext? = null

    fun receive(context: Context, intent: Intent) {
      if (intent.action != Intent.ACTION_SEND && intent.action != Intent.ACTION_SEND_MULTIPLE) return

      // Copy while the sender's temporary read grant is available, away from the UI thread.
      reader.execute {
        val share = runCatching { readShare(context, intent) }
          .getOrElse { Share("", emptyList(), true) }
        if (share.text.isEmpty() && share.images.isEmpty() && !share.skippedImages) return@execute
        val react = synchronized(pending) {
          pending.add(share)
          eventContext
        }
        react?.runOnUiQueueThread {
          if (react.hasActiveReactInstance()) react.emitDeviceEvent(EVENT)
        }
      }
    }

    private fun readShare(context: Context, intent: Intent): Share {
      val text = linkedSetOf<String>()
      val uris = linkedSetOf<Uri>()
      fun addText(value: CharSequence?) {
        value?.toString()?.trim()?.takeIf { it.isNotEmpty() }?.let(text::add)
      }
      if (intent.action == Intent.ACTION_SEND_MULTIPLE) {
        val captions = intent.getCharSequenceArrayListExtra(Intent.EXTRA_TEXT)
        if (captions == null) addText(intent.getCharSequenceExtra(Intent.EXTRA_TEXT))
        else captions.forEach(::addText)
        IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
          ?.let(uris::addAll)
      } else {
        addText(intent.getCharSequenceExtra(Intent.EXTRA_TEXT))
        IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)?.let(uris::add)
      }
      intent.clipData?.let { clip ->
        for (i in 0 until clip.itemCount) {
          val item = clip.getItemAt(i)
          addText(item.text)
          item.uri?.let(uris::add)
        }
      }

      val images = uris.take(MAX_IMAGES).mapNotNull { uri ->
        runCatching { copyImage(context, uri, intent.type) }.getOrNull()
      }
      return Share(text.joinToString("\n"), images, images.size < uris.size)
    }

    private fun copyImage(context: Context, uri: Uri, declaredType: String?): Image {
      require(uri.scheme == "content" && context.checkUriPermission(
        uri, Process.myPid(), Process.myUid(), Intent.FLAG_GRANT_READ_URI_PERMISSION
      ) == PackageManager.PERMISSION_GRANTED)

      val resolver = context.contentResolver
      val mimeType = resolver.getType(uri) ?: declaredType ?: throw IOException("Unknown image type")
      require(mimeType.startsWith("image/"))
      val extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(mimeType) ?: "img"
      val metadata = runCatching {
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
          ?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) to cursor.getLong(1) else null
          }
      }.getOrNull()
      require((metadata?.second ?: 0L) <= MAX_IMAGE_BYTES)
      val name = metadata?.first?.substringAfterLast('/')?.take(180)?.takeIf { it.isNotBlank() }
        ?: "Shared photo.$extension"
      val directory = File(context.cacheDir, "incoming-shares").apply { mkdirs() }
      val file = File.createTempFile("shared-", ".$extension", directory)
      try {
        val input = resolver.openInputStream(uri) ?: throw IOException("Missing shared image")
        input.use { source ->
          file.outputStream().use { destination ->
            val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
            var total = 0L
            while (true) {
              val count = source.read(buffer)
              if (count < 0) break
              total += count
              if (total > MAX_IMAGE_BYTES) throw IOException("Shared image exceeds the size limit")
              destination.write(buffer, 0, count)
            }
          }
        }
        require(file.length() > 0)
        return Image(file, name, mimeType)
      } catch (error: Exception) {
        file.delete()
        throw error
      }
    }
  }
}
