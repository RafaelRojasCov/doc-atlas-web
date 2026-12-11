import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { GithubPopup } from './components/GithubPopup.tsx'
import { LangBoundary } from './i18n/react.tsx'
import './index.css'
import { githubEnabled } from './source/github/config.ts'
import { takeOAuthReturn } from './source/github/oauth.ts'
import { takePopup } from './source/github/popup.ts'
import { GithubProvider } from './state/github.tsx'
import { StoreProvider } from './state/store.tsx'

const replace = (u: string) => history.replaceState(null, '', u)
// the window opened to go to GitHub shows only that, not the app
const popup = githubEnabled ? takePopup(location, sessionStorage, replace) : null
// read GitHub's ?code=… return before the store parses the URL, and clean it up
const oauth = githubEnabled ? takeOAuthReturn(location, sessionStorage, replace) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {popup ? (
      <GithubPopup start={popup.start} oauth={oauth} />
    ) : (
      <StoreProvider>
        <GithubProvider oauth={oauth}>
          <LangBoundary>
            <App />
          </LangBoundary>
        </GithubProvider>
      </StoreProvider>
    )}
  </StrictMode>,
)
