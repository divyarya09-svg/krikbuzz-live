
import { useState, useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import './App.css'

const API = 'https://krikbuzz-live-api-jmva.onrender.com'
const MATCH_ID = 'demo'

function App() {
  const [activeTab, setActiveTab] = useState('Overview')

  const [liveScore, setLiveScore] = useState({
    runs: 186,
    wickets: 4,
    overs: 18,
    balls: 2,
    target: 187,
    recentBalls: ['1', '4', '0', '2', 'W', '1'],
  })

  const [connected, setConnected] = useState(false)
  const [serverStatus, setServerStatus] = useState('Checking...')
  const [chatMessages, setChatMessages] = useState([])
  const [chatInput, setChatInput] = useState('')
  const [chatEmail, setChatEmail] = useState('fan1@example.com')
  const [chatPassword, setChatPassword] = useState('')
  const [chatToken, setChatToken] = useState('')
  const [chatUser, setChatUser] = useState(null)
  const [chatError, setChatError] = useState('')
  const [chatLoading, setChatLoading] = useState(false)

  const [predictionRuns, setPredictionRuns] = useState('200')
  const [predictionWickets, setPredictionWickets] = useState('6')
  const [predictionMessage, setPredictionMessage] = useState('')
  const [leaderboard, setLeaderboard] = useState([])

  const [aiQuestion, setAiQuestion] = useState('')
  const [aiAnswer, setAiAnswer] = useState('')
  const [aiLoading, setAiLoading] = useState(false)

  const socketRef = useRef(null)
  const lastSequenceRef = useRef(0)

  const tabs = [
    'Overview',
    'Scorecard',
    'Predictions',
    'Fan Chat',
    'AI Assistant',
  ]

  // Update score from backend
  const updateScore = (data) => {
    if (!data) return

    setLiveScore((previous) => ({
      ...previous,
      runs: data.runs ?? previous.runs,
      wickets: data.wickets ?? data.wickets ?? previous.wickets,
      overs: data.overs ?? previous.overs,
      balls: data.balls ?? previous.balls,
      target: data.target ?? previous.target,
      recentBalls: data.recentBalls ?? previous.recentBalls,
    }))

    if (Number.isFinite(Number(data.sequence))) {
      lastSequenceRef.current = Math.max(
        lastSequenceRef.current,
        Number(data.sequence)
      )
    }
  }

  // Replay missed balls from database
  const syncMissedBalls = async () => {
    try {
      const response = await fetch(
        `${API}/api/matches/${MATCH_ID}/balls?since=${lastSequenceRef.current}`
      )

      const data = await response.json()

      if (!response.ok || !data.success || !Array.isArray(data.balls)) {
        return
      }

      data.balls.forEach((ball) => {
        if (Number(ball.sequence) <= lastSequenceRef.current) return

        setLiveScore((previous) => {
          const nextRuns = previous.runs + Number(ball.runs || 0)
          const nextWickets = previous.wickets + (ball.wicket ? 1 : 0)

          let nextBalls = previous.balls + 1
          let nextOvers = previous.overs

          if (nextBalls >= 6) {
            nextOvers += 1
            nextBalls = 0
          }

          const ballLabel = ball.wicket
            ? 'W'
            : String(ball.runs ?? 0)

          return {
            ...previous,
            runs: nextRuns,
            wickets: nextWickets,
            overs: nextOvers,
            balls: nextBalls,
            recentBalls: [...previous.recentBalls, ballLabel].slice(-6),
          }
        })

        lastSequenceRef.current = Number(ball.sequence)
      })
    } catch (error) {
      console.error('Ball history error:', error)
    }
  }

  // Socket connection and live updates
  useEffect(() => {
    const socket = io(API, {
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    })

    socketRef.current = socket

    socket.on('connect', () => {
      console.log('Socket Connected')
      setConnected(true)
      socket.emit('joinMatch', MATCH_ID)
    })

    socket.on('disconnect', () => {
      console.log('Socket Disconnected')
      setConnected(false)
    })

    socket.on('connect_error', (error) => {
      console.error('Socket connection error:', error.message)
      setConnected(false)
    })

    socket.on('matchState', async (data) => {
      console.log('Match state received:', data)
      updateScore(data)
      await syncMissedBalls()
    })

    socket.on('ballUpdate', (data) => {
      console.log('New ball received:', data)

      if (data?.sequence && Number(data.sequence) <= lastSequenceRef.current) {
        return
      }

      if (data?.runs !== undefined && data?.wickets !== undefined &&
        data?.overs !== undefined && data?.balls !== undefined) {
        updateScore(data)
      } else {
        syncMissedBalls()
      }
    })

    socket.on('newChatMessage', (message) => {
      setChatMessages((previous) => {
        if (previous.some((item) => item.id === message.id)) {
          return previous
        }

        return [
          ...previous,
          {
            ...message,
            username: message.username || 'Fan',
          },
        ]
      })
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [])

  // Backend health check
  useEffect(() => {
    const checkServer = async () => {
      try {
        const response = await fetch(`${API}/api/health`)
        const data = await response.json()
        setServerStatus(data.success ? 'Online' : 'Offline')
      } catch {
        setServerStatus('Offline')
      }
    }

    checkServer()
    const interval = setInterval(checkServer, 10000)

    return () => clearInterval(interval)
  }, [])

  // Load chat history
  const loadChatHistory = async () => {
    try {
      const response = await fetch(
        `${API}/api/matches/${MATCH_ID}/chat`
      )
      const data = await response.json()

      if (data.success) {
        setChatMessages((previous) => {
          const combined = [...data.chats, ...previous]
          return combined.filter(
            (message, index, self) =>
              index === self.findIndex((item) => item.id === message.id)
          )
        })
      }
    } catch (error) {
      console.error('Chat history error:', error)
    }
  }

  useEffect(() => {
    if (activeTab === 'Fan Chat') {
      loadChatHistory()
    }

    if (activeTab === 'Predictions') {
      loadLeaderboard()
    }
  }, [activeTab])

  // Login
  const handleChatLogin = async (event) => {
    event.preventDefault()
    setChatError('')
    setChatLoading(true)

    try {
      const response = await fetch(`${API}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: chatEmail,
          password: chatPassword,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Login failed')
      }

      setChatToken(data.token)
      setChatUser(data.user)
      setChatPassword('')
      setChatError('')
    } catch (error) {
      setChatError(error.message)
    } finally {
      setChatLoading(false)
    }
  }

  // Send chat message
  const sendChatMessage = async (event) => {
    event.preventDefault()

    if (!chatInput.trim() || !chatToken) return

    setChatLoading(true)
    setChatError('')

    try {
      const response = await fetch(
        `${API}/api/matches/${MATCH_ID}/chat`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${chatToken}`,
          },
          body: JSON.stringify({
            message: chatInput.trim(),
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Message could not be sent')
      }

      if (data.chat) {
        setChatMessages((previous) => {
          if (previous.some((item) => item.id === data.chat.id)) {
            return previous
          }

          return [
            ...previous,
            {
              ...data.chat,
              username: chatUser?.username || 'Fan',
            },
          ]
        })
      }

      setChatInput('')
    } catch (error) {
      setChatError(error.message)
    } finally {
      setChatLoading(false)
    }
  }

  // Submit prediction
  const submitPrediction = async (event) => {
    event.preventDefault()
    setPredictionMessage('')

    if (!chatToken) {
      setPredictionMessage('Please login through Fan Chat first.')
      return
    }

    try {
      const response = await fetch(
        `${API}/api/matches/${MATCH_ID}/predictions`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${chatToken}`,
          },
          body: JSON.stringify({
            predicted_runs: Number(predictionRuns),
            predicted_wickets: Number(predictionWickets),
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Prediction failed')
      }

      setPredictionMessage('Prediction submitted successfully!')
      loadLeaderboard()
    } catch (error) {
      setPredictionMessage(error.message)
    }
  }

  // Load leaderboard
  const loadLeaderboard = async () => {
    try {
      const response = await fetch(
        `${API}/api/matches/${MATCH_ID}/leaderboard`
      )
      const data = await response.json()

      if (data.success) {
        setLeaderboard(data.leaderboard || [])
      }
    } catch (error) {
      console.error('Leaderboard error:', error)
    }
  }

  // AI Assistant
  const askAI = async (event) => {
    event.preventDefault()

    if (!aiQuestion.trim()) return

    setAiLoading(true)
    setAiAnswer('')

    try {
      const response = await fetch(
        `${API}/api/matches/${MATCH_ID}/ask`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(chatToken
              ? { Authorization: `Bearer ${chatToken}` }
              : {}),
          },
          body: JSON.stringify({
            question: aiQuestion.trim(),
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'AI Assistant API is not available yet.')
      }

      setAiAnswer(
        data.answer ||
        data.response ||
        data.message ||
        'No answer received from the server.'
      )
    } catch (error) {
      setAiAnswer(
        'AI Assistant backend is not connected yet. The /api/matches/demo/ask endpoint needs to be added to the server.'
      )
      console.error(error)
    } finally {
      setAiLoading(false)
    }
  }

  const cardStyle = {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: '14px',
    padding: '20px',
    marginBottom: '18px',
  }

  const buttonStyle = {
    padding: '11px 18px',
    border: 'none',
    borderRadius: '8px',
    background: '#2563eb',
    color: 'white',
    cursor: 'pointer',
    fontWeight: '600',
  }

  const inputStyle = {
    width: '100%',
    padding: '12px',
    border: '1px solid #d1d5db',
    borderRadius: '8px',
    marginBottom: '12px',
    boxSizing: 'border-box',
  }

  const isIndiaWon = liveScore.runs >= liveScore.target

  return (
    <div className="app">
      <header className="topbar">
        <div>
          <h2>🏏 Krikbuzz Live</h2>
          <p>Live Cricket Match Centre</p>
        </div>

        <div style={{ textAlign: 'right' }}>
          <span style={{ color: connected ? 'green' : 'red' }}>
            ● {connected ? 'Socket Connected' : 'Socket Disconnected'}
          </span>
          <br />
          <small>Backend: {serverStatus}</small>
        </div>
      </header>

      <div className="dashboard-layout">
        <aside className="sidebar">
          <h3>MENU</h3>

          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={activeTab === tab ? 'active' : ''}
              style={{
                display: 'block',
                width: '100%',
                textAlign: 'left',
                padding: '13px',
                marginBottom: '8px',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                background: activeTab === tab ? '#2563eb' : 'transparent',
                color: activeTab === tab ? '#ffffff' : 'inherit',
              }}
            >
              {tab === 'Overview' && '📊 '}
              {tab === 'Scorecard' && '🏏 '}
              {tab === 'Predictions' && '🎯 '}
              {tab === 'Fan Chat' && '💬 '}
              {tab === 'AI Assistant' && '🤖 '}
              {tab}
            </button>
          ))}
        </aside>

        <main className="main-content">
          {activeTab === 'Overview' && (
            <>
              <h2>Match Overview</h2>

              <section style={cardStyle}>
                <div style={{ textAlign: 'center' }}>
                  <p style={{ color: '#64748b' }}>DEMO MATCH · 2ND INNINGS</p>
                  <h2>🇮🇳 INDIA VS AUSTRALIA 🇦🇺</h2>

                  <h1 style={{ fontSize: '42px', margin: '15px 0' }}>
                    {liveScore.runs}/{liveScore.wickets}
                  </h1>

                  <h3>
                    {liveScore.overs}.{liveScore.balls} Overs
                  </h3>

                  <p>Target: {liveScore.target}</p>

                  <h3>
                    {isIndiaWon
                      ? '⚡ India won! 🏆'
                      : `${Math.max(0, liveScore.target - liveScore.runs)} runs needed to win`}
                  </h3>
                </div>
              </section>

              <div className="stats-grid">
                <section style={cardStyle}>
                  <h4>Current Run Rate</h4>
                  <h2>
                    {liveScore.overs * 6 + liveScore.balls > 0
                      ? (
                        liveScore.runs /
                        ((liveScore.overs * 6 + liveScore.balls) / 6)
                      ).toFixed(2)
                      : '0.00'}
                  </h2>
                </section>

                <section style={cardStyle}>
                  <h4>Wickets</h4>
                  <h2>{liveScore.wickets}/10</h2>
                </section>

                <section style={cardStyle}>
                  <h4>Target</h4>
                  <h2>{liveScore.target}</h2>
                </section>
              </div>

              <section style={cardStyle}>
                <h3>Recent Deliveries</h3>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  {liveScore.recentBalls.map((ball, index) => (
                    <span
                      key={index}
                      style={{
                        padding: '12px',
                        borderRadius: '50%',
                        background: ball === 'W' ? '#fee2e2' : '#dbeafe',
                        minWidth: '20px',
                        textAlign: 'center',
                        fontWeight: 'bold',
                      }}
                    >
                      {ball}
                    </span>
                  ))}
                </div>
              </section>

              <section style={cardStyle}>
                <h3>AI Match Insight</h3>
                <p>
                  India {isIndiaWon
                    ? 'has reached the target and won the match.'
                    : 'is chasing the target. Follow the live score for updates.'}
                </p>
              </section>
            </>
          )}

          {activeTab === 'Scorecard' && (
            <>
              <h2>Scorecard</h2>

              <section style={cardStyle}>
                <h3>🇮🇳 India - 2nd Innings</h3>
                <h1>{liveScore.runs}/{liveScore.wickets}</h1>
                <p>
                  Overs: {liveScore.overs}.{liveScore.balls}
                </p>
                <p>Target: {liveScore.target}</p>
                <p>
                  {isIndiaWon
                    ? 'India won the match!'
                    : 'India is currently chasing.'}
                </p>
              </section>

              <section style={cardStyle}>
                <h3>🇦🇺 Australia</h3>
                <p>Yet to bat in this demo scoreboard.</p>
              </section>
            </>
          )}

          {activeTab === 'Predictions' && (
            <>
              <h2>🎯 Match Predictions</h2>

              <section style={cardStyle}>
                <h3>Predict the Match Score</h3>

                {!chatUser && (
                  <p>Please login in the Fan Chat tab before submitting a prediction.</p>
                )}

                <form onSubmit={submitPrediction}>
                  <label>Predicted Runs</label>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    max="1000"
                    value={predictionRuns}
                    onChange={(e) => setPredictionRuns(e.target.value)}
                    required
                  />

                  <label>Predicted Wickets</label>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    max="10"
                    value={predictionWickets}
                    onChange={(e) => setPredictionWickets(e.target.value)}
                    required
                  />

                  <button style={buttonStyle} type="submit">
                    Submit Prediction
                  </button>
                </form>

                {predictionMessage && (
                  <p style={{ marginTop: '12px' }}>{predictionMessage}</p>
                )}
              </section>

              <section style={cardStyle}>
                <h3>🏆 Fan Leaderboard</h3>

                <button
                  style={buttonStyle}
                  onClick={loadLeaderboard}
                >
                  Refresh Leaderboard
                </button>

                {leaderboard.length === 0 ? (
                  <p>No predictions yet.</p>
                ) : (
                  <ol>
                    {leaderboard.map((fan) => (
                      <li key={fan.id} style={{ padding: '8px' }}>
                        <strong>{fan.username}</strong>
                        {' — '}
                        {fan.predictions_count} prediction(s)
                      </li>
                    ))}
                  </ol>
                )}
                <small>
                  Ranking is based on number of predictions submitted.
                </small>
              </section>
            </>
          )}

          {activeTab === 'Fan Chat' && (
            <>
              <h2>💬 Fan Chat</h2>

              <section style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <h3>Live Discussion</h3>
                  <span style={{ color: connected ? 'green' : 'red' }}>
                    {connected ? '● Live' : '● Offline'}
                  </span>
                </div>

                {!chatUser ? (
                  <form onSubmit={handleChatLogin}>
                    <h3>Login to Join the Conversation</h3>

                    <input
                      style={inputStyle}
                      type="email"
                      placeholder="Email"
                      value={chatEmail}
                      onChange={(e) => setChatEmail(e.target.value)}
                      required
                    />

                    <input
                      style={inputStyle}
                      type="password"
                      placeholder="Password"
                      value={chatPassword}
                      onChange={(e) => setChatPassword(e.target.value)}
                      required
                    />

                    <button
                      style={buttonStyle}
                      type="submit"
                      disabled={chatLoading}
                    >
                      {chatLoading ? 'Logging in...' : 'Login to Chat'}
                    </button>

                    <p style={{ color: '#64748b', fontSize: '13px' }}>
                      Local demo account: fan1@example.com
                    </p>
                  </form>
                ) : (
                  <div>
                    <p>
                      Logged in as <strong>{chatUser.username}</strong>
                    </p>
                    <button
                      style={buttonStyle}
                      onClick={() => {
                        setChatUser(null)
                        setChatToken('')
                      }}
                    >
                      Logout
                    </button>
                  </div>
                )}

                {chatError && (
                  <p style={{ color: 'red' }}>{chatError}</p>
                )}

                <div
                  style={{
                    minHeight: '220px',
                    maxHeight: '350px',
                    overflowY: 'auto',
                    padding: '12px',
                    background: '#f1f5f9',
                    borderRadius: '10px',
                    marginTop: '18px',
                  }}
                >
                  {chatMessages.length === 0 ? (
                    <p>No messages yet. Start the conversation!</p>
                  ) : (
                    chatMessages.map((message) => (
                      <div
                        key={message.id}
                        style={{
                          background: 'white',
                          padding: '10px',
                          borderRadius: '8px',
                          marginBottom: '10px',
                        }}
                      >
                        <strong>{message.username || 'Fan'}</strong>
                        <p style={{ margin: '6px 0' }}>{message.message}</p>
                        <small>
                          {message.created_at
                            ? new Date(message.created_at).toLocaleTimeString()
                            : ''}
                        </small>
                      </div>
                    ))
                  )}
                </div>

                {chatUser && (
                  <form
                    onSubmit={sendChatMessage}
                    style={{
                      display: 'flex',
                      gap: '10px',
                      marginTop: '15px',
                    }}
                  >
                    <input
                      style={{ ...inputStyle, marginBottom: 0 }}
                      type="text"
                      placeholder="Write your message..."
                      value={chatInput}
                      maxLength={300}
                      onChange={(e) => setChatInput(e.target.value)}
                    />

                    <button
                      style={buttonStyle}
                      type="submit"
                      disabled={chatLoading || !chatInput.trim()}
                    >
                      Send
                    </button>
                  </form>
                )}
              </section>
            </>
          )}

          {activeTab === 'AI Assistant' && (
            <>
              <h2>🤖 AI Match Assistant</h2>

              <section style={cardStyle}>
                <h3>Ask the Match</h3>
                <p>
                  Ask a question about the match, score or cricket.
                </p>

                <form onSubmit={askAI}>
                  <textarea
                    style={{
                      ...inputStyle,
                      minHeight: '100px',
                      resize: 'vertical',
                    }}
                    placeholder="Example: How many runs are needed to win?"
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    required
                  />

                  <button
                    style={buttonStyle}
                    type="submit"
                    disabled={aiLoading}
                  >
                    {aiLoading ? 'Thinking...' : 'Ask Assistant'}
                  </button>
                </form>

                {aiAnswer && (
                  <div
                    style={{
                      background: '#eff6ff',
                      padding: '15px',
                      borderRadius: '10px',
                      marginTop: '15px',
                    }}
                  >
                    <strong>Assistant Response</strong>
                    <p>{aiAnswer}</p>
                  </div>
                )}
              </section>

              <section style={cardStyle}>
                <h3>Current Match Information</h3>
                <p>India Score: {liveScore.runs}/{liveScore.wickets}</p>
                <p>Overs: {liveScore.overs}.{liveScore.balls}</p>
                <p>Target: {liveScore.target}</p>
                <p>
                  Runs Needed: {Math.max(0, liveScore.target - liveScore.runs)}
                </p>
              </section>
            </>
          )}
        </main>
      </div>

      <footer style={{ textAlign: 'center', padding: '20px' }}>
        <p>© 2026 Krikbuzz Live | Live Cricket Match Centre</p>
      </footer>
    </div>
  )
}

export default App
