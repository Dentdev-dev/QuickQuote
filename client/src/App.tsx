import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router'
import { ThemeProvider, useTheme } from './theme/ThemeProvider'
import { ErrorBoundary } from './components/ErrorBoundary'
import './App.css'
import './flow.css'
import FlowMotionBackdrop from './components/FlowMotionBackdrop.tsx'

const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const WorkspacePage = lazy(() => import('./pages/WorkspacePage'))
const PublicBusinessPage = lazy(() => import('./pages/PublicBusinessPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
const CustomerAuthPage = lazy(() => import('./pages/CustomerAuthPage'))
const CustomerRequestPage = lazy(() => import('./pages/CustomerRequestPage'))
const CustomerRequestsPage = lazy(() => import('./pages/CustomerRequestsPage'))
const CustomerEstimatesPage = lazy(() => import('./pages/CustomerEstimatesPage'))
const GuestEstimatePage = lazy(() => import('./pages/GuestEstimatePage'))
const OwnerRequestsPage = lazy(() => import('./pages/OwnerRequestsPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const GuestRequestPage = lazy(() => import('./pages/GuestRequestPage'))

type PreviewTab = 'overview' | 'requests' | 'quotes'

const previewTabs: { id: PreviewTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'requests', label: 'Requests' },
  { id: 'quotes', label: 'Quotes' },
]

const previewData: Record<PreviewTab, {
  eyebrow: string
  title: string
  subtitle: string
  metrics: { label: string; value: string; note: string; tone: string }[]
  rows: { name: string; detail: string; status: string; tone: string; amount: string }[]
}> = {
  overview: {
    eyebrow: 'MONDAY, 30 NOVEMBER',
    title: 'Good morning, Dami',
    subtitle: 'Here’s a clear view of the work moving through your business.',
    metrics: [
      { label: 'Open requests', value: '12', note: '+3 this week', tone: 'violet' },
      { label: 'Quotes waiting', value: '08', note: '2 need a follow-up', tone: 'amber' },
      { label: 'Jobs in progress', value: '06', note: 'All on track', tone: 'mint' },
    ],
    rows: [
      { name: 'Amara Okafor', detail: 'Custom dining set · Today, 10:24', status: 'New request', tone: 'violet', amount: 'Review' },
      { name: 'Tunde Bakare', detail: 'Office repaint · Today, 09:10', status: 'Quote sent', tone: 'amber', amount: '₦185,000' },
      { name: 'Zainab Musa', detail: 'Kitchen cabinets · Yesterday', status: 'Job started', tone: 'mint', amount: '₦420,000' },
    ],
  },
  requests: {
    eyebrow: 'YOUR REQUEST INBOX',
    title: 'Nothing slips through',
    subtitle: 'Every new enquiry arrives with the details you need to respond.',
    metrics: [
      { label: 'New today', value: '03', note: 'Ready for review', tone: 'violet' },
      { label: 'Awaiting details', value: '02', note: 'Follow up when ready', tone: 'amber' },
      { label: 'Reviewed', value: '07', note: 'This week', tone: 'mint' },
    ],
    rows: [
      { name: 'Amara Okafor', detail: 'Custom dining set · Today, 10:24', status: 'Needs review', tone: 'violet', amount: 'Open' },
      { name: 'Kelechi Nwosu', detail: 'Birthday catering · Today, 08:42', status: 'Needs review', tone: 'violet', amount: 'Open' },
      { name: 'Tunde Bakare', detail: 'Office repaint · Yesterday', status: 'In progress', tone: 'mint', amount: 'Open' },
    ],
  },
  quotes: {
    eyebrow: 'ESTIMATES THAT FEEL CLEAR',
    title: 'A quote they can trust',
    subtitle: 'Share a tidy breakdown customers can review from any device.',
    metrics: [
      { label: 'Draft quotes', value: '04', note: 'Ready to finish', tone: 'violet' },
      { label: 'Awaiting reply', value: '08', note: 'Links already shared', tone: 'amber' },
      { label: 'Accepted', value: '11', note: 'This month', tone: 'mint' },
    ],
    rows: [
      { name: 'Tunde Bakare', detail: 'Office repaint · Shared today', status: 'Awaiting reply', tone: 'amber', amount: '₦185,000' },
      { name: 'Zainab Musa', detail: 'Kitchen cabinets · Accepted', status: 'Job started', tone: 'mint', amount: '₦420,000' },
      { name: 'Favour James', detail: 'Wedding makeup · Draft', status: 'Draft', tone: 'violet', amount: '₦95,000' },
    ],
  },
}

function ArrowIcon({ diagonal = false }: { diagonal?: boolean }) {
  return diagonal ? (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
      <path d="M5 15 15 5M6 5h9v9" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
      <path d="M3.5 10h12m-5-5 5 5-5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function BrandMark() {
  return <span className="brand-mark" aria-hidden="true"><span>q</span><i /></span>
}

function LandingPage() {
  const { theme, toggleTheme } = useTheme()
  const [activeTab, setActiveTab] = useState<PreviewTab>('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const activePreview = previewData[activeTab]

  useEffect(() => {
    function closeMenuOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', closeMenuOnEscape)
    return () => window.removeEventListener('keydown', closeMenuOnEscape)
  }, [])

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="site-shell">
      <div className="announcement-bar">
        <span className="announcement-spark" aria-hidden="true">✳</span>
        <span>A calmer way to move work forward.</span>
        <a href="#workflow">Meet QuickQuote <ArrowIcon /></a>
      </div>

      <header className="site-header">
        <div className="nav-wrap">
          <a className="brand" href="#home" aria-label="QuickQuote home" onClick={closeMenu}>
            <BrandMark />
            <span>quickquote<span className="brand-period">.</span></span>
          </a>

          <button
            className="menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="primary-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span /><span />
          </button>

          <nav id="primary-navigation" className={menuOpen ? 'primary-nav is-open' : 'primary-nav'} aria-label="Main navigation">
            <a href="#workflow" onClick={closeMenu}>How it works</a>
            <a href="#features" onClick={closeMenu}>What you can do</a>
            <a href="#preview" onClick={closeMenu}>The workspace</a>
            <Link to="/register" onClick={closeMenu}>Create a business account</Link>
            <Link to="/login" onClick={closeMenu}>Owner sign in</Link>
          </nav>

          <div className="nav-actions">
            <button
              className="theme-toggle"
              type="button"
              onClick={toggleTheme}
              aria-label={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}
              title={'Switch to ' + (theme === 'light' ? 'dark' : 'light') + ' mode'}
            >
              {theme === 'light' ? (
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M20.2 15.3A8.4 8.4 0 0 1 8.7 3.8a8.5 8.5 0 1 0 11.5 11.5Z" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
              ) : (
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.7" /><path d="M12 2.5v2m0 15v2m9.5-9.5h-2m-15 0h-2m16.2-6.7-1.4 1.4M6.7 17.3l-1.4 1.4m13.4 0-1.4-1.4M6.7 6.7 5.3 5.3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
              )}
            </button>
            <Link className="nav-login" to="/login">Sign in</Link>
            <Link className="nav-cta" to="/register">Create your business page <ArrowIcon /></Link>
          </div>
        </div>
      </header>

      <main id="home">
        <section className="hero-section" aria-labelledby="hero-title">
          <div className="hero-glow hero-glow-one" aria-hidden="true" />
          <div className="hero-glow hero-glow-two" aria-hidden="true" />
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-icon">✳</span> Made for the way service businesses work</p>
            <h1 id="hero-title">Good work deserves a <span>clear next step.</span></h1>
            <p className="hero-description">Bring customer requests, thoughtful quotes, and real work into one simple flow. So you can spend less time searching chats and more time doing what you do best.</p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/register">Create your business page <ArrowIcon /></Link>
              <a className="button button-quiet" href="#preview"><span className="play-icon">▶</span> Take a quick look</a>
            </div>
            <div className="hero-note"><span className="note-check">✓</span> Start with a business link. Share it anywhere.</div>
          </div>

          <div className="hero-orbit orbit-large" aria-hidden="true" />
          <div className="hero-orbit orbit-small" aria-hidden="true" />
          <div className="hero-sticker sticker-top"><span className="sticker-icon sticker-lilac">↗</span><span><strong>New request</strong><small>Everything in one place</small></span><span className="sticker-dot" /></div>
          <div className="hero-sticker sticker-bottom"><span className="sticker-icon sticker-gold">✦</span><span><strong>Quote accepted</strong><small>A job is ready to start</small></span><span className="sticker-check">✓</span></div>
        </section>

        <section className="workflow-strip" aria-label="QuickQuote workflow">
          <span className="workflow-label">ONE SIMPLE FLOW</span>
          <div className="workflow-steps">
            <span><i className="flow-icon icon-request">↗</i> Request</span>
            <b aria-hidden="true">→</b>
            <span><i className="flow-icon icon-quote">▤</i> Quote</span>
            <b aria-hidden="true">→</b>
            <span><i className="flow-icon icon-job">✦</i> Job</span>
            <b aria-hidden="true">→</b>
            <span><i className="flow-icon icon-done">✓</i> Done</span>
          </div>
        </section>

        <section id="preview" className="preview-section" aria-labelledby="preview-title">
          <div className="section-heading preview-heading">
            <div>
              <p className="section-kicker">YOUR BUSINESS, IN GOOD ORDER</p>
              <h2 id="preview-title">A little more breathing room.</h2>
              <p>One workspace to see what needs your attention and what’s already moving.</p>
            </div>
            <span className="preview-caption"><i /> SAMPLE WORKSPACE</span>
          </div>

          <div className="workspace-frame">
            <aside className="workspace-sidebar" aria-label="Sample workspace navigation">
              <div className="workspace-brand"><BrandMark /><span>studio <small>workspace</small></span></div>
              <p className="sidebar-label">WORKSPACE</p>
              <div className="sidebar-item active"><span>▦</span> Overview</div>
              <div className="sidebar-item"><span>↗</span> Requests <i>3</i></div>
              <div className="sidebar-item"><span>▤</span> Quotes</div>
              <div className="sidebar-item"><span>✦</span> Jobs</div>
              <div className="sidebar-spacer" />
              <div className="business-link-card"><span className="link-card-icon">⌁</span><small>YOUR BUSINESS LINK</small><strong>quickquote.app/b/studio</strong><span className="link-card-action">Share your page <ArrowIcon /></span></div>
              <div className="workspace-user"><span className="avatar">D</span><span><strong>Dami’s Studio</strong><small>Business owner</small></span><span className="user-more">···</span></div>
            </aside>

            <div className="workspace-main">
              <div className="workspace-topbar">
                <div className="mobile-workspace-brand"><BrandMark /><span>studio</span></div>
                <div className="breadcrumb"><span>Workspace</span><b>/</b><strong>{activeTab === 'overview' ? 'Overview' : activeTab === 'requests' ? 'Requests' : 'Quotes'}</strong></div>
                <div className="workspace-top-actions"><span className="search-chip"><span>⌕</span> Search <kbd>⌘ K</kbd></span><span className="top-avatar">D</span></div>
              </div>

              <div className="workspace-content">
                <div className="workspace-welcome">
                  <div><p>{activePreview.eyebrow}</p><h3>{activePreview.title}</h3><span>{activePreview.subtitle}</span></div>
                  <button className="new-request-button" type="button" onClick={() => setActiveTab('requests')}><span>＋</span> New request</button>
                </div>

                <div className="preview-tabs" role="tablist" aria-label="Preview workspace views">
                  {previewTabs.map((tab) => (
                    <button
                      key={tab.id}
                      id={'preview-tab-' + tab.id}
                      className={activeTab === tab.id ? 'preview-tab is-active' : 'preview-tab'}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tab.id}
                      aria-controls="workspace-tab-panel"
                      onClick={() => setActiveTab(tab.id)}
                    >{tab.label}</button>
                  ))}
                </div>

                <div id="workspace-tab-panel" className="preview-panel" role="tabpanel" aria-labelledby={'preview-tab-' + activeTab} key={activeTab}>
                  <div className="metrics-grid">
                    {activePreview.metrics.map((metric) => (
                      <article className="metric-card" key={metric.label}>
                        <span className="metric-icon" data-tone={metric.tone}>{metric.tone === 'violet' ? '↗' : metric.tone === 'amber' ? '▤' : '✦'}</span>
                        <span className="metric-label">{metric.label}</span>
                        <strong>{metric.value}</strong>
                        <small className={'metric-note note-' + metric.tone}>{metric.note}</small>
                      </article>
                    ))}
                  </div>

                  <div className="dashboard-lower">
                    <section className="activity-card" aria-label="Recent work">
                      <div className="panel-heading"><div><strong>{activeTab === 'quotes' ? 'Recent quotes' : activeTab === 'requests' ? 'Latest requests' : 'Recent activity'}</strong><small>A quick look at what’s moving</small></div><button type="button" onClick={() => setActiveTab(activeTab === 'overview' ? 'requests' : activeTab === 'requests' ? 'quotes' : 'overview')}>View all <ArrowIcon /></button></div>
                      <div className="activity-list">
                        {activePreview.rows.map((row) => (
                          <div className="activity-row" key={row.name + row.status}>
                            <span className={'row-avatar avatar-' + row.tone}>{row.name.charAt(0)}</span>
                            <span className="row-person"><strong>{row.name}</strong><small>{row.detail}</small></span>
                            <span className={'row-status status-' + row.tone}>{row.status}</span>
                            <strong className="row-amount">{row.amount}</strong>
                          </div>
                        ))}
                      </div>
                    </section>

                    <aside className="progress-card">
                      <div className="panel-heading"><div><strong>Your week, at a glance</strong><small>Work moving forward</small></div><span className="progress-menu">···</span></div>
                      <div className="progress-number"><strong>24</strong><span>active items</span><em>↑ 12%</em></div>
                      <div className="mini-chart" aria-label="Sample weekly activity chart">
                        {[28, 46, 38, 64, 52, 78, 60, 92, 72, 84, 57, 100, 71, 88, 65, 95].map((height, index) => <i key={index} style={{ '--bar-height': `${height}%`, '--bar-delay': `${index * 32}ms` } as React.CSSProperties} />)}
                      </div>
                      <div className="chart-days"><span>MON</span><span>TUE</span><span>WED</span><span>THU</span><span>FRI</span><span>SAT</span><span>SUN</span></div>
                      <div className="progress-footer"><span><i /> Requests</span><span><i /> Jobs</span></div>
                    </aside>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <p className="preview-disclaimer">A visual preview of the QuickQuote workspace. Sample names and figures shown.</p>
        </section>

        <section id="features" className="features-section" aria-labelledby="features-title">
          <div className="section-heading centered-heading">
            <p className="section-kicker">LESS CHASING. MORE DOING.</p>
            <h2 id="features-title">The details, already in their place.</h2>
            <p>Small, thoughtful tools that help good service feel easy from the very first hello.</p>
          </div>
          <div className="feature-grid">
            <article className="feature-card feature-card-link">
              <div className="feature-art link-art"><span className="link-orbit orbit-a" /><span className="link-orbit orbit-b" /><span className="link-coin">↗</span><span className="link-spark spark-a">✦</span><span className="link-spark spark-b">✳</span></div>
              <div className="feature-body"><span className="feature-number">01 / GET FOUND</span><h3>Your business, one tap away.</h3><p>Set up a shareable business page with a unique link and QR code, ready to put wherever customers find you.</p><a href="#workflow">Start with a clear front door <ArrowIcon diagonal /></a></div>
            </article>
            <article className="feature-card feature-card-quote">
              <div className="feature-art quote-art"><span className="quote-paper"><i /><i /><i /><b>₦</b></span><span className="quote-check">✓</span><span className="quote-stamp">CLEAR<br />QUOTE</span></div>
              <div className="feature-body"><span className="feature-number">02 / MAKE IT CLEAR</span><h3>Good work, clearly priced.</h3><p>Build an itemised quote customers can read, understand, and respond to from their phone.</p><a href="#workflow">Send a quote with confidence <ArrowIcon diagonal /></a></div>
            </article>
            <article className="feature-card feature-card-job">
              <div className="feature-art job-art"><span className="job-route route-one" /><span className="job-route route-two" /><span className="job-node node-start">✓</span><span className="job-node node-middle">✦</span><span className="job-node node-end">↗</span><span className="job-note">Looking good!</span></div>
              <div className="feature-body"><span className="feature-number">03 / KEEP IT MOVING</span><h3>From yes to job started.</h3><p>When a customer accepts, carry the request forward into a job and keep both sides in the loop.</p><a href="#workflow">Keep every next step close <ArrowIcon diagonal /></a></div>
            </article>
          </div>
        </section>

        <section id="workflow" className="workflow-section" aria-labelledby="workflow-title">
          <div className="workflow-copy">
            <p className="section-kicker">BUILT AROUND YOUR DAY</p>
            <h2 id="workflow-title">From “Can you help?” to “Job done.”</h2>
            <p>QuickQuote gives every enquiry a path forward. Your customers can start with a link or QR code; your workflow keeps moving inside QuickQuote. WhatsApp stays optional.</p>
            <a className="text-link" href="#preview">See the workspace <ArrowIcon /></a>
          </div>
          <ol className="steps-list">
            <li><span className="step-index">01</span><span className="step-mark mark-one">↗</span><span><strong>A customer reaches you</strong><small>They open your business link or scan your QR code and send the details you need.</small></span><span className="step-arrow"><ArrowIcon diagonal /></span></li>
            <li><span className="step-index">02</span><span className="step-mark mark-two">▤</span><span><strong>You send a thoughtful quote</strong><small>Review the request, add clear line items, and share a private estimate link.</small></span><span className="step-arrow"><ArrowIcon diagonal /></span></li>
            <li><span className="step-index">03</span><span className="step-mark mark-three">✦</span><span><strong>The work moves forward</strong><small>Acceptance starts a job. You update progress; your customer can follow along.</small></span><span className="step-arrow"><ArrowIcon diagonal /></span></li>
          </ol>
        </section>

        <section className="closing-section" aria-labelledby="closing-title">
          <div className="closing-spark closing-spark-one" aria-hidden="true">✳</div>
          <div className="closing-spark closing-spark-two" aria-hidden="true">✦</div>
          <p className="section-kicker">MAKE SPACE FOR THE WORK</p>
          <h2 id="closing-title">Your next great job starts with a clearer first step.</h2>
          <p>See how requests, quotes, and jobs can move together in QuickQuote.</p>
          <Link className="button button-primary closing-button" to="/register">Create your business page <ArrowIcon /></Link>
          <span className="closing-note">Made for independent service businesses and the people they serve.</span>
        </section>
      </main>

      <footer className="site-footer">
        <a className="brand footer-brand" href="#home" aria-label="QuickQuote home"><BrandMark /><span>quickquote<span className="brand-period">.</span></span></a>
        <span className="footer-message">More clarity for the work that matters.</span>
        <div className="footer-links"><a href="#features">Features</a><a href="#workflow">How it works</a><a href="#home">Back to top ↑</a></div>
        <span className="footer-copyright">© 2026 QuickQuote</span>
      </footer>
    </div>
  )
}

function App() {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <FlowMotionBackdrop />
        <Suspense fallback={<main className="customer-loading" role="status"><span className="loading-orbit" />Opening QuickQuote…</main>}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/app" element={<WorkspacePage />} />
            <Route path="/app/requests" element={<OwnerRequestsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/b/:slug" element={<PublicBusinessPage />} />
            <Route path="/b/:slug/request" element={<CustomerRequestPage />} />
            <Route path="/customer/sign-up" element={<CustomerAuthPage mode="register" />} />
            <Route path="/customer/sign-in" element={<CustomerAuthPage mode="login" />} />
            <Route path="/customer/requests" element={<CustomerRequestsPage />} />
            <Route path="/customer/estimates" element={<CustomerEstimatesPage />} />
            <Route path="/customer/estimates/:estimateId" element={<CustomerEstimatesPage />} />
            <Route path="/estimate/:token" element={<GuestEstimatePage />} />
            <Route path="/request/:token" element={<GuestRequestPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </ThemeProvider>
  )
}

export default App
