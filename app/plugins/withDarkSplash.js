// Expo config plugin: match the Android native splash screen and activity window background
// to the app's Light (#F5F5F7) and Dark (#121215) grounds so cold-booting in dark mode never
// flashes white. Works with zero extra npm dependencies and keeps Expo Go unaffected.
const {
  AndroidConfig,
  withAndroidColors,
  withAndroidColorsNight,
  withAndroidStyles,
} = require('@expo/config-plugins');

const LIGHT_GROUND = '#F5F5F7';
const DARK_GROUND = '#121215';
const SPLASH_STYLE = { name: 'Theme.App.SplashScreen', parent: 'AppTheme' };

function withDarkSplash(config) {
  config = withAndroidColors(config, (cfg) => {
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, {
      name: 'splashscreen_background',
      value: LIGHT_GROUND,
    });
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, {
      name: 'activityBackground',
      value: LIGHT_GROUND,
    });
    return cfg;
  });

  config = withAndroidColorsNight(config, (cfg) => {
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, {
      name: 'splashscreen_background',
      value: DARK_GROUND,
    });
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, {
      name: 'activityBackground',
      value: DARK_GROUND,
    });
    return cfg;
  });

  config = withAndroidStyles(config, (cfg) => {
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
      add: true,
      parent: SPLASH_STYLE,
      name: 'android:windowBackground',
      value: '@color/splashscreen_background',
    });
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
      add: true,
      parent: SPLASH_STYLE,
      name: 'android:windowSplashScreenBackground',
      value: '@color/splashscreen_background',
      targetApi: '31',
    });
    return cfg;
  });

  return config;
}

module.exports = withDarkSplash;
