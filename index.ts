import { registerRootComponent } from 'expo';

import App from './App';
import { setupWebScale } from './src/kozel/webScale';

setupWebScale(); // no computador, amplia o jogo para as letras não ficarem miúdas

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
