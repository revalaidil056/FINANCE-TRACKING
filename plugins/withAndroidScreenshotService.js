const {
  withAndroidManifest,
  withDangerousMod,
  createRunOncePlugin,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KOTLIN_PACKAGE = 'com.financetracker.app.screenshot';
const PACKAGE_PATH = 'com/financetracker/app/screenshot';

const SCREENSHOT_MONITOR_SERVICE_KT = `package com.financetracker.app.screenshot

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.database.ContentObserver
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.MediaStore
import androidx.core.app.NotificationCompat
import com.facebook.react.HeadlessJsTaskService

class ScreenshotMonitorService : Service() {

    private var contentObserver: ContentObserver? = null

    companion object {
        const val CHANNEL_ID = "screenshot_monitor_channel"
        const val NOTIFICATION_ID = 1001
        const val PREFS_NAME = "screenshot_service_prefs"
        const val KEY_LAST_MEDIA_ID = "last_media_id"
        const val KEY_SERVICE_RUNNING = "is_service_running"
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        val notification = createForegroundNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        registerScreenshotObserver()
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_SERVICE_RUNNING, true)
            .apply()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        return START_STICKY
    }

    override fun onDestroy() {
        super.onDestroy()
        contentObserver?.let {
            contentResolver.unregisterContentObserver(it)
        }
        getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_SERVICE_RUNNING, false)
            .apply()
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Auto-Scan Transaksi Aktif",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Layanan latar belakang untuk mendeteksi screenshot transaksi finansial"
                setShowBadge(false)
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    private fun createForegroundNotification(): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Auto-Scan Transaksi Aktif")
            .setContentText("Memantau screenshot bukti transaksi 24/7")
            .setSmallIcon(android.R.drawable.ic_menu_camera)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOngoing(true)
            .build()
    }

    private fun registerScreenshotObserver() {
        contentObserver = object : ContentObserver(Handler(Looper.getMainLooper())) {
            override fun onChange(selfChange: Boolean, uri: Uri?) {
                super.onChange(selfChange, uri)
                checkLatestScreenshot()
            }
        }
        contentResolver.registerContentObserver(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            true,
            contentObserver!!
        )
    }

    private fun checkLatestScreenshot() {
        val projection = arrayOf(
            MediaStore.Images.Media._ID,
            MediaStore.Images.Media.DISPLAY_NAME,
            MediaStore.Images.Media.DATA,
            MediaStore.Images.Media.DATE_ADDED
        )
        val sortOrder = "\${MediaStore.Images.Media.DATE_ADDED} DESC"

        try {
            contentResolver.query(
                MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                projection,
                null,
                null,
                sortOrder
            )?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idIndex = cursor.getColumnIndexOrThrow(MediaStore.Images.Media._ID)
                    val nameIndex = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME)
                    val dataIndex = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATA)
                    val dateAddedIndex = cursor.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_ADDED)

                    val id = cursor.getLong(idIndex)
                    val name = cursor.getString(nameIndex) ?: ""
                    val data = cursor.getString(dataIndex) ?: ""
                    val dateAdded = cursor.getLong(dateAddedIndex)

                    val currentTimeSec = System.currentTimeMillis() / 1000
                    val isRecent = (currentTimeSec - dateAdded) <= 15
                    val isScreenshot = name.contains("screenshot", ignoreCase = true) ||
                            data.contains("screenshot", ignoreCase = true) ||
                            data.contains("Screenshots", ignoreCase = true)

                    if (isRecent && isScreenshot) {
                        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                        val lastId = prefs.getLong(KEY_LAST_MEDIA_ID, -1L)
                        if (lastId != id) {
                            prefs.edit().putLong(KEY_LAST_MEDIA_ID, id).apply()

                            val contentUri = Uri.withAppendedPath(
                                MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                                id.toString()
                            )

                            val serviceIntent = Intent(applicationContext, ScreenshotHeadlessTaskService::class.java).apply {
                                putExtra("uri", contentUri.toString())
                            }
                            applicationContext.startService(serviceIntent)
                            HeadlessJsTaskService.acquireWakeLockNow(applicationContext)
                        }
                    }
                }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}
`;

const SCREENSHOT_HEADLESS_TASK_SERVICE_KT = `package com.financetracker.app.screenshot

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

class ScreenshotHeadlessTaskService : HeadlessJsTaskService() {
    override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
        val uri = intent?.getStringExtra("uri") ?: return null
        val data = Arguments.createMap().apply {
            putString("uri", uri)
        }
        return HeadlessJsTaskConfig(
            "ProcessScreenshotHeadlessTask",
            data,
            30000,
            true
        )
    }
}
`;

const BOOT_RECEIVER_KT = `package com.financetracker.app.screenshot

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED ||
            intent.action == Intent.ACTION_MY_PACKAGE_REPLACED ||
            intent.action == "android.intent.action.QUICKBOOT_POWERON"
        ) {
            val prefs = context.getSharedPreferences(ScreenshotMonitorService.PREFS_NAME, Context.MODE_PRIVATE)
            val isEnabled = prefs.getBoolean("auto_scan_enabled", true)
            if (isEnabled) {
                val serviceIntent = Intent(context, ScreenshotMonitorService::class.java)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(serviceIntent)
                } else {
                    context.startService(serviceIntent)
                }
            }
        }
    }
}
`;

const SCREENSHOT_SERVICE_MODULE_KT = `package com.financetracker.app.screenshot

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class ScreenshotServiceModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "ScreenshotServiceModule"

    @ReactMethod
    fun startMonitorService(promise: Promise) {
        try {
            val context = reactApplicationContext
            val intent = Intent(context, ScreenshotMonitorService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
            context.getSharedPreferences(ScreenshotMonitorService.PREFS_NAME, Context.MODE_PRIVATE)
                .edit().putBoolean("auto_scan_enabled", true).apply()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("START_SERVICE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopMonitorService(promise: Promise) {
        try {
            val context = reactApplicationContext
            val intent = Intent(context, ScreenshotMonitorService::class.java)
            context.stopService(intent)
            context.getSharedPreferences(ScreenshotMonitorService.PREFS_NAME, Context.MODE_PRIVATE)
                .edit().putBoolean("auto_scan_enabled", false).apply()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("STOP_SERVICE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun isServiceRunning(promise: Promise) {
        try {
            val prefs = reactApplicationContext.getSharedPreferences(
                ScreenshotMonitorService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            val isRunning = prefs.getBoolean(ScreenshotMonitorService.KEY_SERVICE_RUNNING, false)
            promise.resolve(isRunning)
        } catch (e: Exception) {
            promise.reject("CHECK_STATUS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun requestIgnoreBatteryOptimizations(promise: Promise) {
        try {
            val context = reactApplicationContext
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                val packageName = context.packageName
                if (!powerManager.isIgnoringBatteryOptimizations(packageName)) {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                        data = Uri.parse("package:$packageName")
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                    promise.resolve(false)
                    return
                }
                promise.resolve(true)
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.reject("BATTERY_OPT_ERROR", e.message, e)
        }
    }
}
`;

const SCREENSHOT_SERVICE_PACKAGE_KT = `package com.financetracker.app.screenshot

import android.view.View
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ReactShadowNode
import com.facebook.react.uimanager.ViewManager

class ScreenshotServicePackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
        return listOf(ScreenshotServiceModule(reactContext))
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<View, ReactShadowNode<*>>> {
        return emptyList()
    }
}
`;

function withAndroidScreenshotService(config) {
  // 1. AndroidManifest configuration
  config = withAndroidManifest(config, (modConfig) => {
    const mainApplication = modConfig.modResults.manifest.application?.[0];
    if (!mainApplication) return modConfig;

    const manifest = modConfig.modResults.manifest;

    // Permissions
    const permissionsToAdd = [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.WAKE_LOCK',
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    ];

    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    permissionsToAdd.forEach((permName) => {
      const exists = manifest['uses-permission'].some(
        (p) => p.$?.['android:name'] === permName
      );
      if (!exists) {
        manifest['uses-permission'].push({
          $: { 'android:name': permName },
        });
      }
    });

    // Services
    if (!mainApplication.service) {
      mainApplication.service = [];
    }

    const monitorServiceExists = mainApplication.service.some(
      (s) => s.$?.['android:name'] === '.screenshot.ScreenshotMonitorService'
    );
    if (!monitorServiceExists) {
      mainApplication.service.push({
        $: {
          'android:name': '.screenshot.ScreenshotMonitorService',
          'android:enabled': 'true',
          'android:exported': 'false',
          'android:foregroundServiceType': 'dataSync',
        },
      });
    }

    const headlessServiceExists = mainApplication.service.some(
      (s) => s.$?.['android:name'] === '.screenshot.ScreenshotHeadlessTaskService'
    );
    if (!headlessServiceExists) {
      mainApplication.service.push({
        $: {
          'android:name': '.screenshot.ScreenshotHeadlessTaskService',
          'android:enabled': 'true',
          'android:exported': 'false',
        },
      });
    }

    // Receiver
    if (!mainApplication.receiver) {
      mainApplication.receiver = [];
    }

    const bootReceiverExists = mainApplication.receiver.some(
      (r) => r.$?.['android:name'] === '.screenshot.BootReceiver'
    );
    if (!bootReceiverExists) {
      mainApplication.receiver.push({
        $: {
          'android:name': '.screenshot.BootReceiver',
          'android:enabled': 'true',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
              { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
              { $: { 'android:name': 'android.intent.action.QUICKBOOT_POWERON' } },
            ],
          },
        ],
      });
    }

    return modConfig;
  });

  // 2. Dangerous mod to write Kotlin files during prebuild
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const targetDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app/src/main/java',
        PACKAGE_PATH
      );

      fs.mkdirSync(targetDir, { recursive: true });

      fs.writeFileSync(
        path.join(targetDir, 'ScreenshotMonitorService.kt'),
        SCREENSHOT_MONITOR_SERVICE_KT,
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'ScreenshotHeadlessTaskService.kt'),
        SCREENSHOT_HEADLESS_TASK_SERVICE_KT,
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'BootReceiver.kt'),
        BOOT_RECEIVER_KT,
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'ScreenshotServiceModule.kt'),
        SCREENSHOT_SERVICE_MODULE_KT,
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'ScreenshotServicePackage.kt'),
        SCREENSHOT_SERVICE_PACKAGE_KT,
        'utf8'
      );

      // Register package in MainApplication if file exists
      const mainAppFile = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app/src/main/java/com/financetracker/app/MainApplication.kt'
      );
      if (fs.existsSync(mainAppFile)) {
        let mainAppContent = fs.readFileSync(mainAppFile, 'utf8');
        if (!mainAppContent.includes('ScreenshotServicePackage')) {
          mainAppContent = mainAppContent.replace(
            /package com\.financetracker\.app/,
            'package com.financetracker.app\nimport com.financetracker.app.screenshot.ScreenshotServicePackage'
          );
          mainAppContent = mainAppContent.replace(
            /PackageList\(this\)\.packages/,
            'PackageList(this).packages.apply { add(ScreenshotServicePackage()) }'
          );
          fs.writeFileSync(mainAppFile, mainAppContent, 'utf8');
        }
      }

      return modConfig;
    },
  ]);

  return config;
}

module.exports = createRunOncePlugin(
  withAndroidScreenshotService,
  'withAndroidScreenshotService',
  '1.0.0'
);
