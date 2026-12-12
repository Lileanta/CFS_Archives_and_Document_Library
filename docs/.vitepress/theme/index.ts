import type { Theme } from 'vitepress'
import Layout from './Layout.vue'
import StatusSeal from './components/StatusSeal.vue'
import PollutionMeter from './components/PollutionMeter.vue'
import CatalogGrid from './components/CatalogGrid.vue'
import RecentFiles from './components/RecentFiles.vue'
import FeaturedDocs from './components/FeaturedDocs.vue'

import './styles/archive.css'

export default {
  Layout,
  enhanceApp({ app }) {
    app.component('StatusSeal', StatusSeal)
    app.component('PollutionMeter', PollutionMeter)
    app.component('CatalogGrid', CatalogGrid)
    app.component('RecentFiles', RecentFiles)
    app.component('FeaturedDocs', FeaturedDocs)
  },
} satisfies Theme
