// The entry of the GTK build, which asks for index.js. Expo keeps using index.ts.
// Linux has no Expo native modules, so the root component is registered with React Native.
import { AppRegistry } from 'react-native';

import App from './App';

AppRegistry.registerComponent('pocket-review', () => App);
