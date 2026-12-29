const {
  withAndroidManifest,
  withMainActivity,
} = require('@expo/config-plugins');

/**
 * Adds Android permissions, Notifee foreground service types (mediaProjection for
 * WebRTC screen sharing, microphone/camera/phoneCall for calls), and lock-screen
 * wake attributes so incoming calls ring and light up the screen even when the
 * user is not actively using the app.
 */
function withCallForegroundService(config) {
  config = withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const app = manifest.application?.[0];
    if (!app) return cfg;

    // Ensure MainActivity can show over lock screen and wake screen on incoming calls
    const mainActivity = (app.activity || []).find(
      (a) => a.$?.['android:name'] === '.MainActivity'
    );
    if (mainActivity) {
      mainActivity.$['android:showWhenLocked'] = 'true';
      mainActivity.$['android:turnScreenOn'] = 'true';
      mainActivity.$['android:launchMode'] = 'singleTask';
    }

    // Declare Notifee foreground service with mediaProjection + mic + camera + phoneCall
    app.service = app.service || [];
    const existingService = app.service.find(
      (s) => s.$?.['android:name'] === 'app.notifee.core.ForegroundService'
    );
    if (!existingService) {
      app.service.push({
        $: {
          'android:name': 'app.notifee.core.ForegroundService',
          'android:foregroundServiceType':
            'mediaProjection|microphone|camera|phoneCall|dataSync',
          'android:exported': 'false',
        },
      });
    } else {
      existingService.$['android:foregroundServiceType'] =
        'mediaProjection|microphone|camera|phoneCall|dataSync';
    }

    // Add default notification channel meta-data for FCM (with tools:replace to avoid merger conflicts)
    app['meta-data'] = app['meta-data'] || [];
    const upsertMeta = (name, value, replaceAttr) => {
      const exists = app['meta-data'].find((m) => m.$?.['android:name'] === name);
      if (!exists) {
        const attrs = { 'android:name': name, 'android:value': value };
        if (replaceAttr) attrs['tools:replace'] = replaceAttr;
        app['meta-data'].push({ $: attrs });
      } else if (replaceAttr) {
        exists.$['tools:replace'] = replaceAttr;
      }
    };
    upsertMeta(
      'com.google.firebase.messaging.default_notification_channel_id',
      'hr_messages',
      'android:value'
    );
    const colorMeta = app['meta-data'].find(
      (m) => m.$?.['android:name'] === 'com.google.firebase.messaging.default_notification_color'
    );
    if (colorMeta) {
      colorMeta.$['tools:replace'] = 'android:resource';
    }

    return cfg;
  });

  config = withMainActivity(config, (cfg) => {
    if (
      cfg.modResults.language === 'kt' &&
      !cfg.modResults.contents.includes('setShowWhenLocked')
    ) {
      cfg.modResults.contents = cfg.modResults.contents.replace(
        'super.onCreate(savedInstanceState)',
        `super.onCreate(savedInstanceState)
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    }`
      );
    }
    return cfg;
  });

  return config;
}

module.exports = withCallForegroundService;
