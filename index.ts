import { registerRootComponent } from 'expo';
import { AppRegistry } from 'react-native';

import App from './App';
import { processScreenshotHeadless } from './src/core/services/screenshotProcessor';

// Daftarkan Headless JS Task untuk pemrosesan screenshot di latar belakang
AppRegistry.registerHeadlessTask(
  'ProcessScreenshotHeadlessTask',
  () => async (taskData: { uri?: string }) => {
    if (taskData?.uri) {
      await processScreenshotHeadless(taskData.uri);
    }
  }
);

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);

