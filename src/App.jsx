import { useEffect, useMemo, useState } from 'react'
import './App.css'

const STORAGE_KEY = 'skyline-journal-entries'
const AUTH_STORAGE_KEY = 'skyline-auth-token'

const moodOptions = [
  { value: 'Reflective', accent: 'Soft' },
  { value: 'Calm', accent: 'Clear' },
  { value: 'Focused', accent: 'Steady' },
  { value: 'Joyful', accent: 'Bright' },
  { value: 'Heavy', accent: 'Rainy' },
]

const starterEntries = [
  {
    id: 1,
    title: 'A slower morning',
    mood: 'Calm',
    date: '2026-04-14',
    gratitude: 'A quiet breakfast and time to think',
    content:
      'Started the day without rushing. I noticed how much lighter everything feels when I give myself a gentler pace.',
    favorite: true,
  },
  {
    id: 2,
    title: 'Tiny win at work',
    mood: 'Joyful',
    date: '2026-04-13',
    gratitude: 'Progress that looked impossible last week',
    content:
      'Wrapped up a task I had been avoiding. The best part was realizing consistency helped more than motivation.',
    favorite: false,
  },
]

const emptyForm = {
  title: '',
  mood: moodOptions[0].value,
  date: new Date().toISOString().slice(0, 10),
  gratitude: '',
  content: '',
}

const emptyAuthForm = {
  name: '',
  email: '',
  password: '',
}

const defaultPaymentForm = {
  plan: 'Spider Plus',
  billingCycle: 'monthly',
  paymentMethod: 'UPI',
}

function formatDate(dateValue) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(dateValue))
}

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    ...options,
  })

  const payload = await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(payload.message || 'Something went wrong.')
  }

  return payload
}

function App() {
  const [entries, setEntries] = useState(() => {
    const savedEntries = localStorage.getItem(STORAGE_KEY)

    if (!savedEntries) {
      return starterEntries
    }

    try {
      return JSON.parse(savedEntries)
    } catch {
      return starterEntries
    }
  })
  const [form, setForm] = useState(emptyForm)
  const [search, setSearch] = useState('')
  const [selectedMood, setSelectedMood] = useState('All')
  const [selectedEntryId, setSelectedEntryId] = useState(() => starterEntries[0].id)
  const [token, setToken] = useState(() => localStorage.getItem(AUTH_STORAGE_KEY) ?? '')
  const [currentUser, setCurrentUser] = useState(null)
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState(emptyAuthForm)
  const [authMessage, setAuthMessage] = useState('Sign in to unlock saved payment settings.')
  const [isAuthLoading, setIsAuthLoading] = useState(false)
  const [payment, setPayment] = useState(null)
  const [paymentForm, setPaymentForm] = useState(defaultPaymentForm)
  const [paymentMessage, setPaymentMessage] = useState(
    'Connect your account to save your plan and payment method.',
  )
  const [isPaymentLoading, setIsPaymentLoading] = useState(false)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries))
  }, [entries])

  useEffect(() => {
    if (token) {
      localStorage.setItem(AUTH_STORAGE_KEY, token)
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY)
    }
  }, [token])

  useEffect(() => {
    if (!token) {
      setCurrentUser(null)
      setPayment(null)
      return
    }

    let isCancelled = false

    async function hydrateSession() {
      try {
        const authPayload = await apiRequest('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        })
        const paymentPayload = await apiRequest('/api/payments', {
          headers: { Authorization: `Bearer ${token}` },
        })

        if (isCancelled) {
          return
        }

        setCurrentUser(authPayload.user)
        setPayment(paymentPayload.payment)
        setPaymentForm({
          plan: paymentPayload.payment.currentPlan || 'Spider Plus',
          billingCycle: paymentPayload.payment.billingCycle || 'monthly',
          paymentMethod: paymentPayload.payment.paymentMethod || 'UPI',
        })
        setAuthMessage(`Signed in as ${authPayload.user.name}.`)
        setPaymentMessage('Your payment settings are synced with the backend.')
      } catch (error) {
        if (isCancelled) {
          return
        }

        setToken('')
        setCurrentUser(null)
        setPayment(null)
        setAuthMessage(error.message)
      }
    }

    hydrateSession()

    return () => {
      isCancelled = true
    }
  }, [token])

  const filteredEntries = useMemo(() => {
    return entries.filter((entry) => {
      const matchesMood =
        selectedMood === 'All' ? true : entry.mood === selectedMood
      const matchesSearch = [entry.title, entry.content, entry.gratitude]
        .join(' ')
        .toLowerCase()
        .includes(search.toLowerCase())

      return matchesMood && matchesSearch
    })
  }, [entries, search, selectedMood])

  const selectedEntry =
    entries.find((entry) => entry.id === selectedEntryId) ?? filteredEntries[0] ?? null

  const stats = useMemo(() => {
    const favorites = entries.filter((entry) => entry.favorite).length
    const moods = new Set(entries.map((entry) => entry.mood)).size

    return {
      total: entries.length,
      favorites,
      moods,
    }
  }, [entries])

  function handleChange(event) {
    const { name, value } = event.target
    setForm((currentForm) => ({ ...currentForm, [name]: value }))
  }

  function handleSubmit(event) {
    event.preventDefault()

    if (!form.title.trim() || !form.content.trim()) {
      return
    }

    const newEntry = {
      id: Date.now(),
      title: form.title.trim(),
      mood: form.mood,
      date: form.date,
      gratitude: form.gratitude.trim(),
      content: form.content.trim(),
      favorite: false,
    }

    setEntries((currentEntries) => [newEntry, ...currentEntries])
    setSelectedEntryId(newEntry.id)
    setForm({
      ...emptyForm,
      date: new Date().toISOString().slice(0, 10),
    })
  }

  function toggleFavorite(entryId) {
    setEntries((currentEntries) =>
      currentEntries.map((entry) =>
        entry.id === entryId
          ? { ...entry, favorite: !entry.favorite }
          : entry,
      ),
    )
  }

  function deleteEntry(entryId) {
    const nextEntries = entries.filter((entry) => entry.id !== entryId)

    setEntries(nextEntries)

    if (selectedEntryId === entryId) {
      setSelectedEntryId(nextEntries[0]?.id ?? null)
    }
  }

  function clearEntries() {
    setEntries([])
    setSelectedEntryId(null)
  }

  function browseHistory() {
    document.getElementById('history')?.scrollIntoView({ behavior: 'smooth' })
  }

  function handleAuthChange(event) {
    const { name, value } = event.target
    setAuthForm((currentForm) => ({ ...currentForm, [name]: value }))
  }

  async function handleAuthSubmit(event) {
    event.preventDefault()
    setIsAuthLoading(true)
    setAuthMessage('Working on your account...')

    try {
      const endpoint =
        authMode === 'register' ? '/api/auth/register' : '/api/auth/login'
      const payload = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(authForm),
      })

      setToken(payload.token)
      setCurrentUser(payload.user)
      setAuthForm(emptyAuthForm)
      setAuthMessage(
        authMode === 'register'
          ? 'Account created successfully.'
          : 'Welcome back.',
      )
    } catch (error) {
      setAuthMessage(error.message)
    } finally {
      setIsAuthLoading(false)
    }
  }

  function handleLogout() {
    setToken('')
    setCurrentUser(null)
    setPayment(null)
    setAuthMessage('You have been signed out.')
    setPaymentMessage('Connect your account to save your plan and payment method.')
  }

  function handlePaymentChange(event) {
    const { name, value } = event.target
    setPaymentForm((currentForm) => ({ ...currentForm, [name]: value }))
  }

  async function savePaymentMethod() {
    if (!token) {
      setPaymentMessage('Sign in first to save your payment method.')
      return
    }

    setIsPaymentLoading(true)
    setPaymentMessage('Saving your payment method...')

    try {
      const payload = await apiRequest('/api/payments/method', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ paymentMethod: paymentForm.paymentMethod }),
      })

      setPayment(payload.payment)
      setPaymentMessage(payload.message)
    } catch (error) {
      setPaymentMessage(error.message)
    } finally {
      setIsPaymentLoading(false)
    }
  }

  async function handleSubscribe() {
    if (!token) {
      setPaymentMessage('Create an account or sign in before updating payments.')
      return
    }

    setIsPaymentLoading(true)
    setPaymentMessage('Updating your subscription...')

    try {
      const payload = await apiRequest('/api/payments/subscribe', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(paymentForm),
      })

      setPayment(payload.payment)
      setPaymentMessage(payload.message)
    } catch (error) {
      setPaymentMessage(error.message)
    } finally {
      setIsPaymentLoading(false)
    }
  }

  return (
    <main className="app-shell">
      <header className="topbar card">
        <div className="brand-lockup">
          <span className="brand-mark">SJ</span>
          <div>
            <span className="eyebrow">Spider journal</span>
            <h2>Skyline</h2>
          </div>
        </div>

        <nav className="menu-bar" aria-label="Primary">
          <a href="#auth">Auth</a>
          <a href="#write">Write Today</a>
          <a href="#history">History</a>
          <a href="#timeline">Timeline</a>
          <a href="#payments">Payments</a>
        </nav>

        <button
          type="button"
          className="ghost-button browse-button"
          onClick={browseHistory}
        >
          Browse
        </button>
      </header>

      <section className="hero-panel">
        <div className="hero-copy">
          <span className="eyebrow">Personal journal</span>
          <h1>Skyline</h1>
          <p>
            A calm, modern space to capture your thoughts, moods, gratitude,
            and the moments you want to keep.
          </p>
        </div>

        <div className="hero-stats" aria-label="Journal statistics">
          <article>
            <strong>{stats.total}</strong>
            <span>Total entries</span>
          </article>
          <article>
            <strong>{stats.favorites}</strong>
            <span>Starred notes</span>
          </article>
          <article>
            <strong>{stats.moods}</strong>
            <span>Moods tracked</span>
          </article>
        </div>
      </section>

      <section className="auth-panel card" id="auth">
        <div className="section-heading">
          <div>
            <span className="section-kicker">Authentication</span>
            <h2>Secure your journal account</h2>
          </div>
          {currentUser ? (
            <button type="button" className="ghost-button" onClick={handleLogout}>
              Log out
            </button>
          ) : null}
        </div>

        <div className="auth-grid">
          <form className="auth-form" onSubmit={handleAuthSubmit}>
            {authMode === 'register' ? (
              <label>
                Name
                <input
                  name="name"
                  value={authForm.name}
                  onChange={handleAuthChange}
                  placeholder="Peter Parker"
                />
              </label>
            ) : null}

            <label>
              Email
              <input
                name="email"
                type="email"
                value={authForm.email}
                onChange={handleAuthChange}
                placeholder="you@example.com"
              />
            </label>

            <label>
              Password
              <input
                name="password"
                type="password"
                value={authForm.password}
                onChange={handleAuthChange}
                placeholder="Enter a secure password"
              />
            </label>

            <div className="auth-actions">
              <button className="primary-button auth-submit" type="submit">
                {isAuthLoading
                  ? 'Please wait...'
                  : authMode === 'register'
                    ? 'Create account'
                    : 'Sign in'}
              </button>
              <button
                type="button"
                className="ghost-button"
                onClick={() =>
                  setAuthMode((currentMode) =>
                    currentMode === 'register' ? 'login' : 'register',
                  )
                }
              >
                {authMode === 'register' ? 'Use login instead' : 'Create account'}
              </button>
            </div>
          </form>

          <div className="auth-status">
            <span className="entry-mood">Backend status</span>
            <h3>{currentUser ? `Hello, ${currentUser.name}` : 'Not signed in'}</h3>
            <p className="entry-content">{authMessage}</p>
            <div className="auth-chip-row">
              <span className="status-chip">
                {currentUser ? currentUser.email : 'Local access only'}
              </span>
              <span className="status-chip">
                {token ? 'JWT active' : 'JWT missing'}
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="workspace">
        <form className="composer card" id="write" onSubmit={handleSubmit}>
          <div className="section-heading">
            <div>
              <span className="section-kicker">Write today</span>
              <h2>New journal entry</h2>
            </div>
            <button
              type="button"
              className="ghost-button"
              onClick={clearEntries}
            >
              Clear
            </button>
          </div>

          <div className="field-grid">
            <label>
              Title
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                placeholder="What stands out from today?"
              />
            </label>

            <label>
              Date
              <input
                type="date"
                name="date"
                value={form.date}
                onChange={handleChange}
              />
            </label>

            <label>
              Mood
              <select name="mood" value={form.mood} onChange={handleChange}>
                {moodOptions.map((mood) => (
                  <option key={mood.value} value={mood.value}>
                    {mood.value} - {mood.accent}
                  </option>
                ))}
              </select>
            </label>

            <label className="wide">
              Gratitude
              <input
                name="gratitude"
                value={form.gratitude}
                onChange={handleChange}
                placeholder="Something small you appreciate"
              />
            </label>

            <label className="wide">
              Entry
              <textarea
                name="content"
                value={form.content}
                onChange={handleChange}
                rows="8"
                placeholder="Write freely. This space is just for you."
              />
            </label>
          </div>

          <button className="primary-button" type="submit">
            Save entry
          </button>
        </form>

        <section className="history-panel card" id="history">
          <div className="section-heading">
            <div>
              <span className="section-kicker">History panel</span>
              <h2>Previous journals</h2>
            </div>
          </div>

          <div className="history-list">
            {entries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={
                  selectedEntryId === entry.id
                    ? 'history-item history-item-active'
                    : 'history-item'
                }
                onClick={() => setSelectedEntryId(entry.id)}
              >
                <span className="history-meta">
                  <span className="entry-mood">{entry.mood}</span>
                  <span className="entry-date">{formatDate(entry.date)}</span>
                </span>
                <strong>{entry.title}</strong>
                <span className="history-snippet">{entry.content.slice(0, 72)}...</span>
              </button>
            ))}
          </div>
        </section>

        <section className="library card" id="timeline">
          <div className="section-heading">
            <div>
              <span className="section-kicker">Your archive</span>
              <h2>Journal timeline</h2>
            </div>
          </div>

          <div className="toolbar">
            <input
              aria-label="Search entries"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by title, thought, or gratitude..."
            />

            <div className="filter-row">
              <button
                type="button"
                className={selectedMood === 'All' ? 'filter active' : 'filter'}
                onClick={() => setSelectedMood('All')}
              >
                All
              </button>
              {moodOptions.map((mood) => (
                <button
                  key={mood.value}
                  type="button"
                  className={
                    selectedMood === mood.value ? 'filter active' : 'filter'
                  }
                  onClick={() => setSelectedMood(mood.value)}
                >
                  {mood.value}
                </button>
              ))}
            </div>
          </div>

          {selectedEntry ? (
            <article className="selected-entry">
              <div className="entry-topline">
                <div>
                  <span className="entry-mood">{selectedEntry.mood}</span>
                  <h3>{selectedEntry.title}</h3>
                </div>
                <span className="entry-date">{formatDate(selectedEntry.date)}</span>
              </div>

              {selectedEntry.gratitude ? (
                <p className="gratitude">Grateful for: {selectedEntry.gratitude}</p>
              ) : null}

              <p className="entry-content">{selectedEntry.content}</p>

              <div className="entry-actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => toggleFavorite(selectedEntry.id)}
                >
                  {selectedEntry.favorite ? 'Unstar' : 'Star'}
                </button>
                <button
                  type="button"
                  className="ghost-button danger"
                  onClick={() => deleteEntry(selectedEntry.id)}
                >
                  Delete
                </button>
              </div>
            </article>
          ) : null}

          <div className="entry-list">
            {filteredEntries.length > 0 ? (
              filteredEntries.map((entry) => (
                <article
                  className={
                    selectedEntryId === entry.id ? 'entry-card entry-card-active' : 'entry-card'
                  }
                  key={entry.id}
                >
                  <div className="entry-topline">
                    <div>
                      <span className="entry-mood">{entry.mood}</span>
                      <h3>{entry.title}</h3>
                    </div>
                    <span className="entry-date">{formatDate(entry.date)}</span>
                  </div>

                  {entry.gratitude ? (
                    <p className="gratitude">Grateful for: {entry.gratitude}</p>
                  ) : null}

                  <p className="entry-content">{entry.content}</p>

                  <div className="entry-actions">
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => setSelectedEntryId(entry.id)}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="ghost-button"
                      onClick={() => toggleFavorite(entry.id)}
                    >
                      {entry.favorite ? 'Unstar' : 'Star'}
                    </button>
                    <button
                      type="button"
                      className="ghost-button danger"
                      onClick={() => deleteEntry(entry.id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-state">
                <h3>No entries found</h3>
                <p>
                  Try changing the search or mood filter, or write a new entry
                  to get started.
                </p>
              </div>
            )}
          </div>
        </section>
      </section>

      <section className="payments card" id="payments">
        <div className="section-heading">
          <div>
            <span className="section-kicker">Payments</span>
            <h2>Subscription and support</h2>
          </div>
          <button
            type="button"
            className="primary-button payment-button"
            onClick={handleSubscribe}
          >
            {isPaymentLoading ? 'Saving...' : 'Upgrade Plan'}
          </button>
        </div>

        <div className="payment-grid">
          <article className="payment-card">
            <span className="entry-mood">Current plan</span>
            <h3>{payment?.currentPlan || 'Personal'}</h3>
            <p className="entry-content">
              {payment?.status === 'active'
                ? `Your backend subscription is active with ${payment.currentPlan}.`
                : 'Your journal is ready for everyday writing, and you can enable paid features any time.'}
            </p>
          </article>

          <article className="payment-card featured-payment">
            <span className="entry-mood">Premium</span>
            <h3>Spider Plus</h3>
            <p className="price-tag">Rs 299 / month</p>
            <p className="entry-content">
              Unlock a premium look, advanced themes, expanded history tools,
              and future cloud sync support.
            </p>
            <div className="payment-form">
              <label>
                Plan
                <select
                  name="plan"
                  value={paymentForm.plan}
                  onChange={handlePaymentChange}
                >
                  <option value="Personal">Personal</option>
                  <option value="Spider Plus">Spider Plus</option>
                  <option value="Spider Max">Spider Max</option>
                </select>
              </label>

              <label>
                Billing cycle
                <select
                  name="billingCycle"
                  value={paymentForm.billingCycle}
                  onChange={handlePaymentChange}
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
            </div>
          </article>

          <article className="payment-card">
            <span className="entry-mood">Billing</span>
            <h3>Payment method</h3>
            <label>
              Method
              <select
                name="paymentMethod"
                value={paymentForm.paymentMethod}
                onChange={handlePaymentChange}
              >
                <option value="UPI">UPI</option>
                <option value="Card">Card</option>
                <option value="Wallet">Wallet</option>
              </select>
            </label>
            <p className="entry-content">
              Saved method: {payment?.paymentMethod || 'Not added yet'}
            </p>
            <button type="button" className="ghost-button" onClick={savePaymentMethod}>
              Save payment method
            </button>
          </article>
        </div>

        <div className="payment-footer">
          <span className="status-chip">
            {payment?.status === 'active' ? 'Subscription active' : 'Subscription inactive'}
          </span>
          <span className="status-chip">
            {payment?.lastUpdated
              ? `Updated ${formatDate(payment.lastUpdated)}`
              : 'No backend payment update yet'}
          </span>
          <p className="entry-content">{paymentMessage}</p>
        </div>
      </section>
    </main>
  )
}

export default App
