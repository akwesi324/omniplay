import { registerRootComponent } from 'expo';
import { Platform } from 'react-native';

import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);

// The website's assistant. Phones don't get it: it is a web page script.
if (Platform.OS === 'web') {
  const tag = document.createElement('script');
  tag.src = '/masked-assistant.js';
  tag.dataset.bot = 'omniplay';
  tag.dataset.hide = '[data-testid=playing]';
  document.body.append(tag);
}
