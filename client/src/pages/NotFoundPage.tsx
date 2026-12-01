import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <main className="public-business-loading public-business-error">
      <Link className="not-found-home-link" to="/" aria-label="Go to QuickQuote home">quickquote<span>.</span> · Home</Link>
      <span className="public-error-mark">404</span>
      <p className="section-kicker">WRONG TURN</p>
      <h1>We can’t find that page.</h1>
      <p>The link may have moved or been typed incorrectly.</p>
      <Link className="button button-primary" to="/">Back to QuickQuote</Link>
    </main>
  )
}
