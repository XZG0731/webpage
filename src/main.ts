import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import { initDeviceDetection } from './composables/useDevice'

initDeviceDetection()
createApp(App).mount('#app')
