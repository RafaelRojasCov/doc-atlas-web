import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { githubEnabled } from './source/github/config.ts'
import { takeOAuthReturn } from './source/github/oauth.ts'
import { GithubProvider } from './state/github.tsx'
import { StoreProvider } from './state/store.tsx'

// read GitHub's ?code=… return before the store parses the URL, and clean it up
const oauth = githubEnabled ? takeOAuthReturn(location, sessionStorage, (u) => history.replaceState(null, '', u)) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider>
      <GithubProvider oauth={oauth}>
        <App />
      </GithubProvider>
    </StoreProvider>
  </StrictMode>,
)
