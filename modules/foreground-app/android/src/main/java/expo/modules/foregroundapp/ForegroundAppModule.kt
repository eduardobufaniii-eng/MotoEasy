package expo.modules.foregroundapp

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Lê qual app esteve em primeiro plano por último, usando o UsageStatsManager.
 * Exige a permissão especial "Acesso ao uso" (PACKAGE_USAGE_STATS).
 */
class ForegroundAppModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ForegroundApp")

    Function("hasUsageAccess") {
      hasUsageAccess()
    }

    Function("openUsageAccessSettings") {
      val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      true
    }

    Function("getForegroundApp") {
      lastForegroundApp()
    }

    Function("getRecentApps") {
      recentApps()
    }
  }

  private fun hasUsageAccess(): Boolean {
    val ops = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ops.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName
      )
    } else {
      @Suppress("DEPRECATION")
      ops.checkOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        context.packageName
      )
    }
    if (mode == AppOpsManager.MODE_ALLOWED) return true

    // Alguns fabricantes devolvem MODE_DEFAULT mesmo com o acesso liberado.
    // Nesse caso, tenta consultar de verdade: se vier evento, está liberado.
    return try {
      val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
        ?: return false
      val now = System.currentTimeMillis()
      val events = usm.queryEvents(now - 60 * 60 * 1000L, now) ?: return false
      events.hasNextEvent()
    } catch (_: Exception) {
      false
    }
  }

  private fun lastForegroundApp(): Map<String, Any>? {
    if (!hasUsageAccess()) return null

    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return null
    val end = System.currentTimeMillis()
    val begin = end - 4 * 60 * 60 * 1000L
    val events = usm.queryEvents(begin, end) ?: return null

    val event = UsageEvents.Event()
    var pkg: String? = null
    var ts = 0L

    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val type = event.eventType
      val resumed = type == UsageEvents.Event.MOVE_TO_FOREGROUND ||
        (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == UsageEvents.Event.ACTIVITY_RESUMED)
      if (!resumed) continue

      val name = event.packageName ?: continue
      // Ignora o próprio No Corre: queremos saber o app de entrega usado antes.
      if (name == context.packageName) continue

      pkg = name
      ts = event.timeStamp
    }

    val found = pkg ?: return null
    val label = try {
      val pm = context.packageManager
      pm.getApplicationLabel(pm.getApplicationInfo(found, 0)).toString()
    } catch (_: Exception) {
      found
    }

    return mapOf(
      "packageName" to found,
      "label" to label,
      "since" to ts.toDouble()
    )
  }

  /**
   * Últimos apps que vieram para a frente, sem repetir. A tela inicial e o
   * seletor de apps também entram aqui; o JavaScript escolhe o app de entrega
   * mais recente, então voltar pra casa não apaga o iFood que estava aberto.
   */
  private fun recentApps(): List<Map<String, Any>> {
    if (!hasUsageAccess()) return emptyList()

    val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
      ?: return emptyList()
    val end = System.currentTimeMillis()
    val begin = end - 4 * 60 * 60 * 1000L
    val events = usm.queryEvents(begin, end) ?: return emptyList()

    val latest = LinkedHashMap<String, Long>()
    val event = UsageEvents.Event()

    while (events.hasNextEvent()) {
      events.getNextEvent(event)
      val type = event.eventType
      val resumed = type == UsageEvents.Event.MOVE_TO_FOREGROUND ||
        (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == UsageEvents.Event.ACTIVITY_RESUMED)
      if (!resumed) continue

      val name = event.packageName ?: continue
      if (name == context.packageName) continue
      if (name == "com.android.systemui") continue
      latest[name] = event.timeStamp
    }

    return latest.entries
      .sortedByDescending { it.value }
      .take(25)
      .map { (pkg, ts) ->
        val label = try {
          val pm = context.packageManager
          pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Exception) {
          pkg
        }
        mapOf(
          "packageName" to pkg,
          "label" to label,
          "since" to ts.toDouble()
        )
      }
  }
}
