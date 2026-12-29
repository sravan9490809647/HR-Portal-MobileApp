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

    // Add default notification channel meta-data for FCM
    app['meta-data'] = app['meta-data'] || [];
    const addMeta = (name, value) => {
      const exists = app['meta-data'].find((m) => m.$?.['android:name'] === name);
      if (!exists) {
        app['meta-data'].push({
          $: { 'android:name': name, 'android:value': value },
        });
      }
    };
    addMeta(
      'com.google.firebase.messaging.default_notification_channel_id',
      'hr_messages'
    );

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
