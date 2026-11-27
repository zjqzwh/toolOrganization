import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import HistoryApp from './HistoryApp.vue'

// 同一个入口分两个视图：默认是主界面，?view=history 是独立的运行历史窗口。
const view = new URLSearchParams(window.location.search).get('view')

createApp(view === 'history' ? HistoryApp : App).mount('#app')
