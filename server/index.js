import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { readData, writeData } from './storage.js'

const app = express()
const port = Number(process.env.PORT) || 4000
const jwtSecret = process.env.JWT_SECRET || 'skyline-dev-secret'

app.use(cors())
app.use(express.json())

function createToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
    },
    jwtSecret,
    { expiresIn: '7d' },
  )
}

function sanitizeUser(user) {
  const { passwordHash, ...safeUser } = user
  return safeUser
}

async function authMiddleware(request, response, next) {
  const authHeader = request.headers.authorization

  if (!authHeader?.startsWith('Bearer ')) {
    response.status(401).json({ message: 'Authentication required.' })
    return
  }

  const token = authHeader.slice(7)

  try {
    const payload = jwt.verify(token, jwtSecret)
    const data = await readData()
    const user = data.users.find((entry) => entry.id === payload.sub)

    if (!user) {
      response.status(401).json({ message: 'User no longer exists.' })
      return
    }

    request.user = user
    request.data = data
    next()
  } catch {
    response.status(401).json({ message: 'Invalid or expired token.' })
  }
}

app.get('/api/health', (_request, response) => {
  response.json({ ok: true, service: 'skyline-api' })
})

app.post('/api/auth/register', async (request, response) => {
  const { name, email, password } = request.body ?? {}

  if (!name || !email || !password) {
    response.status(400).json({ message: 'Name, email, and password are required.' })
    return
  }

  const normalizedEmail = String(email).trim().toLowerCase()
  const data = await readData()
  const existingUser = data.users.find((user) => user.email === normalizedEmail)

  if (existingUser) {
    response.status(409).json({ message: 'An account with this email already exists.' })
    return
  }

  const passwordHash = await bcrypt.hash(password, 10)
  const user = {
    id: crypto.randomUUID(),
    name: String(name).trim(),
    email: normalizedEmail,
    passwordHash,
    createdAt: new Date().toISOString(),
  }

  data.users.push(user)
  data.payments.push({
    userId: user.id,
    currentPlan: 'Personal',
    billingCycle: 'monthly',
    paymentMethod: 'Not added',
    status: 'inactive',
    lastUpdated: new Date().toISOString(),
  })
  await writeData(data)

  response.status(201).json({
    token: createToken(user),
    user: sanitizeUser(user),
  })
})

app.post('/api/auth/login', async (request, response) => {
  const { email, password } = request.body ?? {}

  if (!email || !password) {
    response.status(400).json({ message: 'Email and password are required.' })
    return
  }

  const normalizedEmail = String(email).trim().toLowerCase()
  const data = await readData()
  const user = data.users.find((entry) => entry.email === normalizedEmail)

  if (!user) {
    response.status(401).json({ message: 'Invalid email or password.' })
    return
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash)

  if (!passwordMatches) {
    response.status(401).json({ message: 'Invalid email or password.' })
    return
  }

  response.json({
    token: createToken(user),
    user: sanitizeUser(user),
  })
})

app.get('/api/auth/me', authMiddleware, async (request, response) => {
  response.json({
    user: sanitizeUser(request.user),
  })
})

app.get('/api/payments', authMiddleware, async (request, response) => {
  const payment = request.data.payments.find((entry) => entry.userId === request.user.id)

  response.json({
    payment:
      payment ?? {
        userId: request.user.id,
        currentPlan: 'Personal',
        billingCycle: 'monthly',
        paymentMethod: 'Not added',
        status: 'inactive',
        lastUpdated: new Date().toISOString(),
      },
  })
})

app.post('/api/payments/subscribe', authMiddleware, async (request, response) => {
  const { plan, billingCycle, paymentMethod } = request.body ?? {}

  if (!plan || !billingCycle || !paymentMethod) {
    response
      .status(400)
      .json({ message: 'Plan, billing cycle, and payment method are required.' })
    return
  }

  const paymentIndex = request.data.payments.findIndex(
    (entry) => entry.userId === request.user.id,
  )

  const nextPayment = {
    userId: request.user.id,
    currentPlan: plan,
    billingCycle,
    paymentMethod,
    status: 'active',
    lastUpdated: new Date().toISOString(),
  }

  if (paymentIndex >= 0) {
    request.data.payments[paymentIndex] = nextPayment
  } else {
    request.data.payments.push(nextPayment)
  }

  await writeData(request.data)
  response.json({
    payment: nextPayment,
    message: 'Payment plan updated successfully.',
  })
})

app.put('/api/payments/method', authMiddleware, async (request, response) => {
  const { paymentMethod } = request.body ?? {}

  if (!paymentMethod) {
    response.status(400).json({ message: 'Payment method is required.' })
    return
  }

  const paymentIndex = request.data.payments.findIndex(
    (entry) => entry.userId === request.user.id,
  )

  if (paymentIndex < 0) {
    request.data.payments.push({
      userId: request.user.id,
      currentPlan: 'Personal',
      billingCycle: 'monthly',
      paymentMethod,
      status: 'inactive',
      lastUpdated: new Date().toISOString(),
    })
  } else {
    request.data.payments[paymentIndex] = {
      ...request.data.payments[paymentIndex],
      paymentMethod,
      lastUpdated: new Date().toISOString(),
    }
  }

  await writeData(request.data)
  const payment = request.data.payments.find((entry) => entry.userId === request.user.id)

  response.json({
    payment,
    message: 'Payment method saved successfully.',
  })
})

app.listen(port, () => {
  console.log(`Skyline API listening on http://localhost:${port}`)
})
