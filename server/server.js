
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();

const http = require('http');
const { Server } = require('socket.io');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('./db');

const app = express();
const server = http.createServer(app);

// ===============================
// CORS CONFIGURATION
// ===============================

const allowedOrigins = process.env.CLIENT_URL
    ? [process.env.CLIENT_URL, 'http://localhost:5173']
    : true;

const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ['GET', 'POST'],
    },
});

app.use(cors({
    origin: allowedOrigins,
}));

app.use(express.json());

let matchState = {
    matchId: 'demo',
    team: 'India',
    runs: 186,
    wickets: 4,
    overs: 18,
    balls: 2,
    target: 187,
    recentBalls: ['1', '4', '0', '2', 'W', '1'],
};

let ballSequence = 0;
const chatRateLimit = new Map();

// ===============================
// AUTHENTICATION
// ===============================

function authenticateToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({
            success: false,
            message: 'Access token required',
        });
    }

    try {
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(403).json({
            success: false,
            message: 'Invalid or expired token',
        });
    }
}

function requireAdmin(req, res, next) {
    if (req.user.role !== 'admin') {
        return res.status(403).json({
            success: false,
            message: 'Admin access required',
        });
    }
    next();
}

// ===============================
// HEALTH CHECK
// ===============================

app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'Krikbuzz Live Server is running!',
    });
});

// ===============================
// GET MATCHES
// ===============================

app.get('/api/matches', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT match_id, team_name, runs, wickets,
                    overs, balls, target
             FROM matches
             ORDER BY created_at DESC`
        );

        res.json({
            success: true,
            matches: result.rows,
        });
    } catch (error) {
        console.error('Matches error:', error);
        res.status(500).json({
            success: false,
            message: 'Could not fetch matches',
        });
    }
});

// ===============================
// SIGNUP
// ===============================

app.post('/api/auth/signup', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Username, email and password are required',
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                message: 'Password must be at least 8 characters',
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                success: false,
                message: 'JWT_SECRET is not configured',
            });
        }

        const cleanEmail = email.trim().toLowerCase();
        const hashedPassword = await bcrypt.hash(password, 10);

        const result = await pool.query(
            `INSERT INTO users
             (username, email, password, role)
             VALUES ($1, $2, $3, $4)
             RETURNING id, username, email, role`,
            [username.trim(), cleanEmail, hashedPassword, 'fan']
        );

        const user = result.rows[0];

        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role,
            },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.status(201).json({
            success: true,
            message: 'Account created successfully!',
            user,
            token,
        });

    } catch (error) {
        console.error('Signup error:', error);

        if (error.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'Email already registered',
            });
        }

        res.status(500).json({
            success: false,
            message: 'Signup failed',
        });
    }
});

// ===============================
// LOGIN
// ===============================

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required',
            });
        }

        if (!process.env.JWT_SECRET) {
            return res.status(500).json({
                success: false,
                message: 'JWT_SECRET is not configured',
            });
        }

        const result = await pool.query(
            `SELECT id, username, email, password, role
             FROM users WHERE email = $1`,
            [email.trim().toLowerCase()]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password',
            });
        }

        const user = result.rows[0];
        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password',
            });
        }

        const token = jwt.sign(
            {
                id: user.id,
                email: user.email,
                role: user.role,
            },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.json({
            success: true,
            message: 'Login successful!',
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
            },
            token,
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: 'Login failed',
        });
    }
});

// ===============================
// CHECK LOGGED-IN USER
// ===============================

app.get('/api/auth/me', authenticateToken, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, username, email, role
             FROM users WHERE id = $1`,
            [req.user.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
            });
        }

        res.json({
            success: true,
            user: result.rows[0],
        });

    } catch (error) {
        console.error('User check error:', error);
        res.status(500).json({
            success: false,
            message: 'Could not fetch user',
        });
    }
});

// ===============================
// PREDICTIONS
// ===============================

app.post(
    '/api/matches/:id/predictions',
    authenticateToken,
    async (req, res) => {
        try {
            const { predicted_runs, predicted_wickets } = req.body;
            const matchId = req.params.id;

            if (
                !Number.isInteger(predicted_runs) ||
                !Number.isInteger(predicted_wickets) ||
                predicted_runs < 0 ||
                predicted_runs > 1000 ||
                predicted_wickets < 0 ||
                predicted_wickets > 10
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Enter valid predicted runs and wickets',
                });
            }

            const match = await pool.query(
                'SELECT match_id FROM matches WHERE match_id = $1',
                [matchId]
            );

            if (match.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'Match not found',
                });
            }

            const result = await pool.query(
                `INSERT INTO predictions
                 (user_id, match_id, predicted_runs, predicted_wickets)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id, predicted_runs, predicted_wickets, created_at`,
                [
                    req.user.id,
                    matchId,
                    predicted_runs,
                    predicted_wickets,
                ]
            );

            res.status(201).json({
                success: true,
                message: 'Prediction submitted successfully!',
                prediction: result.rows[0],
            });

        } catch (error) {
            console.error('Prediction error:', error);
            res.status(500).json({
                success: false,
                message: 'Could not submit prediction',
            });
        }
    }
);

// ===============================
// LEADERBOARD
// ===============================

app.get('/api/matches/:id/leaderboard', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT u.id, u.username,
             COUNT(p.id)::INTEGER AS predictions_count
             FROM users u
             JOIN predictions p ON u.id = p.user_id
             WHERE p.match_id = $1
             GROUP BY u.id, u.username
             ORDER BY predictions_count DESC, u.username ASC
             LIMIT 20`,
            [req.params.id]
        );

        res.json({
            success: true,
            leaderboard: result.rows,
        });

    } catch (error) {
        console.error('Leaderboard error:', error);
        res.status(500).json({
            success: false,
            message: 'Could not fetch leaderboard',
        });
    }
});

// ===============================
// FAN CHAT
// ===============================

app.post(
    '/api/matches/:id/chat',
    authenticateToken,
    async (req, res) => {
        try {
            const userId = req.user.id;
            const matchId = req.params.id;
            const message = req.body.message?.trim();

            if (!message || message.length > 300) {
                return res.status(400).json({
                    success: false,
                    message: 'Message must be between 1 and 300 characters.',
                });
            }

            const match = await pool.query(
                'SELECT match_id FROM matches WHERE match_id = $1',
                [matchId]
            );

            if (match.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'Match not found',
                });
            }

            const blockedWords = ['spamword1', 'spamword2'];

            if (
                blockedWords.some(word =>
                    message.toLowerCase().includes(word)
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Message blocked by moderation.',
                });
            }

            const now = Date.now();
            const recent = (chatRateLimit.get(userId) || [])
                .filter(time => now - time < 10000);

            if (recent.length >= 5) {
                return res.status(429).json({
                    success: false,
                    message: 'Too many messages. Please wait.',
                });
            }

            recent.push(now);
            chatRateLimit.set(userId, recent);

            const result = await pool.query(
                `INSERT INTO chat_messages
                 (user_id, match_id, message)
                 VALUES ($1, $2, $3)
                 RETURNING id, user_id, match_id, message, created_at`,
                [userId, matchId, message]
            );

            const chatMessage = {
                ...result.rows[0],
                username: req.user.email,
            };

            io.to(matchId).emit('newChatMessage', chatMessage);

            res.status(201).json({
                success: true,
                message: 'Chat message sent successfully!',
                chat: chatMessage,
            });

        } catch (error) {
            console.error('Chat error:', error);
            res.status(500).json({
                success: false,
                message: 'Failed to send chat message.',
            });
        }
    }
);

// ===============================
// CHAT HISTORY
// ===============================

app.get('/api/matches/:id/chat', async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT c.id, c.message, c.created_at, u.username
             FROM chat_messages c
             JOIN users u ON c.user_id = u.id
             WHERE c.match_id = $1
             ORDER BY c.created_at DESC
             LIMIT 50`,
            [req.params.id]
        );

        res.json({
            success: true,
            chats: result.rows.reverse(),
        });

    } catch (error) {
        console.error('Chat history error:', error);
        res.status(500).json({
            success: false,
            message: 'Could not fetch chat history',
        });
    }
});

// ===============================
// ASK THE MATCH API
// Rule-based match assistant
// ===============================

app.post('/api/matches/:id/ask', async (req, res) => {
    try {
        if (req.params.id !== 'demo') {
            return res.status(404).json({
                success: false,
                message: 'Match not found',
            });
        }

        const rawQuestion = req.body.question;

        if (
            typeof rawQuestion !== 'string' ||
            !rawQuestion.trim() ||
            rawQuestion.trim().length > 300
        ) {
            return res.status(400).json({
                success: false,
                message: 'Question must be between 1 and 300 characters',
            });
        }

        const question = rawQuestion.trim().toLowerCase();

        const runs = Number(matchState.runs);
        const wickets = Number(matchState.wickets);
        const target = Number(matchState.target);
        const overs = Number(matchState.overs);
        const balls = Number(matchState.balls);

        const ballsPlayed = overs * 6 + balls;
        const runsNeeded = Math.max(0, target - runs);

        const runRate = ballsPlayed > 0
            ? (runs / (ballsPlayed / 6)).toFixed(2)
            : '0.00';

        let answer;

        if (
            question.includes('score') ||
            question.includes('india') ||
            question.includes('runs') ||
            question.includes('current')
        ) {
            answer =
                `India's current score is ${runs}/${wickets} ` +
                `in ${overs}.${balls} overs. Target: ${target}. ` +
                `Current run rate: ${runRate}.`;
        } else if (
            question.includes('needed') ||
            question.includes('left') ||
            question.includes('win') ||
            question.includes('target')
        ) {
            answer = runs >= target
                ? `India has reached the target of ${target} runs and won the match!`
                : `India needs ${runsNeeded} more runs to win. ${wickets} wickets have fallen.`;
        } else if (
            question.includes('wicket') ||
            question.includes('out')
        ) {
            answer =
                `${wickets} wickets have fallen. ` +
                `${10 - wickets} wickets remain.`;
        } else if (
            question.includes('over') ||
            question.includes('ball')
        ) {
            answer =
                `India has played ${overs}.${balls} overs. ` +
                `The current run rate is ${runRate}.`;
        } else if (
            question.includes('rate') ||
            question.includes('rr')
        ) {
            answer = `India's current run rate is ${runRate} runs per over.`;
        } else if (
            question.includes('hello') ||
            question === 'hi' ||
            question.startsWith('hi ')
        ) {
            answer =
                'Hello! Welcome to Krikbuzz Live. Ask me about score, wickets, overs, target or run rate.';
        } else {
            answer =
                `Current match update: India ${runs}/${wickets} ` +
                `in ${overs}.${balls} overs. Target: ${target}. ` +
                `Runs needed: ${runsNeeded}. Run rate: ${runRate}. ` +
                `You can ask me about score, wickets, overs, target or run rate.`;
        }

        res.json({
            success: true,
            answer,
            match: {
                runs,
                wickets,
                overs,
                balls,
                target,
                runsNeeded,
                runRate,
            },
        });

    } catch (error) {
        console.error('Ask Match error:', error);
        res.status(500).json({
            success: false,
            message: 'Could not process your question',
        });
    }
});

// ===============================
// BALL HISTORY
// ===============================

app.get('/api/matches/:id/balls', async (req, res) => {
    try {
        const since = Number(req.query.since || 0);

        if (!Number.isInteger(since) || since < 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid sequence number',
            });
        }

        const result = await pool.query(
            `SELECT sequence, runs, wicket, created_at
             FROM balls
             WHERE match_id = $1 AND sequence > $2
             ORDER BY sequence ASC`,
            [req.params.id, since]
        );

        res.json({
            success: true,
            balls: result.rows,
        });

    } catch (error) {
        console.error('Ball history error:', error);
        res.status(500).json({
            success: false,
            message: 'Could not fetch ball history',
        });
    }
});

// ===============================
// SIMULATE NEW BALL
// ===============================

async function simulateBall() {
    if (
        matchState.runs >= matchState.target ||
        matchState.wickets >= 10
    ) {
        return;
    }

    const outcomes = [0, 1, 1, 2, 3, 4, 6, 'W'];
    const result = outcomes[
        Math.floor(Math.random() * outcomes.length)
    ];

    if (result === 'W') {
        matchState.wickets += 1;
    } else {
        matchState.runs += result;
    }

    matchState.balls += 1;

    if (matchState.balls === 6) {
        matchState.overs += 1;
        matchState.balls = 0;
    }

    matchState.recentBalls.push(String(result));
    matchState.recentBalls = matchState.recentBalls.slice(-6);

    const nextSequence = ballSequence + 1;

    try {
        await pool.query(
            `INSERT INTO balls
             (match_id, sequence, runs, wicket)
             VALUES ($1, $2, $3, $4)`,
            [
                matchState.matchId,
                nextSequence,
                result === 'W' ? 0 : result,
                result === 'W',
            ]
        );

        await pool.query(
            `UPDATE matches
             SET runs = $1, wickets = $2, overs = $3, balls = $4
             WHERE match_id = $5`,
            [
                matchState.runs,
                matchState.wickets,
                matchState.overs,
                matchState.balls,
                matchState.matchId,
            ]
        );

        ballSequence = nextSequence;

        io.to('demo').emit('ballUpdate', {
            ...matchState,
            result,
            sequence: ballSequence,
        });

        console.log(
            'New ball:', result,
            'Score:', `${matchState.runs}/${matchState.wickets}`,
            'Sequence:', ballSequence
        );

    } catch (error) {
        console.error('Ball save error:', error);
    }
}

// ===============================
// ADMIN SIMULATE API
// ===============================

app.post(
    '/api/matches/:id/simulate',
    authenticateToken,
    requireAdmin,
    async (req, res) => {
        try {
            if (req.params.id !== 'demo') {
                return res.status(404).json({
                    success: false,
                    message: 'Match not found',
                });
            }

            if (
                matchState.runs >= matchState.target ||
                matchState.wickets >= 10
            ) {
                return res.status(400).json({
                    success: false,
                    message: 'Match has already finished',
                });
            }

            await simulateBall();

            res.json({
                success: true,
                message: 'Ball simulated successfully',
                match: matchState,
                sequence: ballSequence,
            });

        } catch (error) {
            console.error('Simulation error:', error);
            res.status(500).json({
                success: false,
                message: 'Could not simulate ball',
            });
        }
    }
);

// ===============================
// DATABASE INITIALIZATION
// ===============================

async function initializeDatabase() {
    // 1. MATCHES TABLE
    await pool.query(`
        CREATE TABLE IF NOT EXISTS matches (
            match_id VARCHAR(100) PRIMARY KEY,
            team_name VARCHAR(100) NOT NULL,
            runs INTEGER DEFAULT 0,
            wickets INTEGER DEFAULT 0,
            overs INTEGER DEFAULT 0,
            balls INTEGER DEFAULT 0,
            target INTEGER DEFAULT 0,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // 2. USERS TABLE
    await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            username VARCHAR(100) NOT NULL,
            email VARCHAR(255) UNIQUE NOT NULL,
            password VARCHAR(255) NOT NULL,
            role VARCHAR(20) DEFAULT 'fan',
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // 3. BALLS TABLE
    await pool.query(`
        CREATE TABLE IF NOT EXISTS balls (
            id SERIAL PRIMARY KEY,
            match_id VARCHAR(100) REFERENCES matches(match_id),
            sequence INTEGER NOT NULL,
            runs INTEGER DEFAULT 0,
            wicket BOOLEAN DEFAULT FALSE,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(match_id, sequence)
        )
    `);

    // 4. PREDICTIONS TABLE
    await pool.query(`
        CREATE TABLE IF NOT EXISTS predictions (
            id SERIAL PRIMARY KEY,
            user_id INTEGER REFERENCES users(id),
            match_id VARCHAR(100) REFERENCES matches(match_id),
            predicted_runs INTEGER NOT NULL,
            predicted_wickets INTEGER NOT NULL,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // 5. CHAT MESSAGES TABLE
    await pool.query(`
        CREATE TABLE IF NOT EXISTS chat_messages (
            id SERIAL PRIMARY KEY,
            user_id INTEGER REFERENCES users(id),
            match_id VARCHAR(100) REFERENCES matches(match_id),
            message TEXT NOT NULL,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // 6. CREATE DEMO MATCH
    await pool.query(
        `INSERT INTO matches
         (match_id, team_name, runs, wickets, overs, balls, target)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (match_id) DO NOTHING`,
        [
            matchState.matchId,
            matchState.team,
            matchState.runs,
            matchState.wickets,
            matchState.overs,
            matchState.balls,
            matchState.target,
        ]
    );

    // 7. RESTORE SAVED MATCH
    const matchResult = await pool.query(
        `SELECT team_name, runs, wickets, overs, balls, target
         FROM matches WHERE match_id = $1`,
        ['demo']
    );

    if (matchResult.rows.length > 0) {
        const saved = matchResult.rows[0];

        matchState = {
            ...matchState,
            team: saved.team_name,
            runs: saved.runs,
            wickets: saved.wickets,
            overs: saved.overs,
            balls: saved.balls,
            target: saved.target,
        };
    }

    // 8. RESTORE BALL SEQUENCE
    const result = await pool.query(
        `SELECT COALESCE(MAX(sequence), 0) AS last_sequence
         FROM balls WHERE match_id = $1`,
        ['demo']
    );

    ballSequence = Number(result.rows[0].last_sequence);

    console.log('Neon database tables initialized!');
    console.log('Neon PostgreSQL match state restored!');
    console.log(
        'Current Score:',
        `${matchState.runs}/${matchState.wickets}`
    );
    console.log('Ball history sequence:', ballSequence);

    setInterval(simulateBall, 3000);
}

// ===============================
// SOCKET.IO CONNECTIONS
// ===============================

io.on('connection', (socket) => {
    console.log('Fan connected:', socket.id);

    socket.on('joinMatch', async (matchId, since = 0) => {
        if (matchId !== 'demo') return;

        socket.join(matchId);

        console.log(`Fan joined match: ${matchId}`);

        socket.emit('matchState', {
            ...matchState,
            sequence: ballSequence,
        });

        // Replay any missed balls after reconnecting
        try {
            const lastSeen = Number(since);

            if (Number.isInteger(lastSeen) && lastSeen >= 0) {
                const missed = await pool.query(
                    `SELECT sequence, runs, wicket, created_at
                     FROM balls
                     WHERE match_id = $1 AND sequence > $2
                     ORDER BY sequence ASC`,
                    [matchId, lastSeen]
                );

                socket.emit('missedBalls', missed.rows);
            }
        } catch (error) {
            console.error('Replay error:', error);
        }
    });

    socket.on('disconnect', () => {
        console.log('Fan disconnected:', socket.id);
    });
});

// ===============================
// START SERVER
// ===============================

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        await initializeDatabase();

        server.listen(PORT, '0.0.0.0', () => {
            console.log(
                `Krikbuzz Live server running on port ${PORT}`
            );
        });

    } catch (error) {
        console.error('Database initialization failed:', error);
        process.exit(1);
    }
}

startServer();
