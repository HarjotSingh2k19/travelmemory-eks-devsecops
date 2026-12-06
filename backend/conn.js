const mongoose = require('mongoose')

// Fail fast while the database is unreachable. By default Mongoose queues queries until it
// reconnects and the driver waits up to 30 s to find a server, so during an outage requests
// hung instead of failing.
mongoose.set('bufferCommands', false)
const CONNECT_OPTIONS = { serverSelectionTimeoutMS: 5000 }
const RETRY_MS = 5000
const PING_TIMEOUT_MS = 2000

const db = mongoose.connection
db.on('connected', () => console.log('DB connected'))
db.on('disconnected', () => console.error('DB disconnected'))
db.on('error', (err) => console.error('DB ERROR:', err.message))

// Keep trying to connect at startup. Without this, a database that was not reachable when the
// pod started caused an unhandled rejection that crashed the process.
function connect() {
  mongoose.connect(process.env.MONGO_URI, CONNECT_OPTIONS).catch((err) => {
    console.error(`DB connection failed: ${err.message}. Retrying in ${RETRY_MS / 1000}s`)
    setTimeout(connect, RETRY_MS).unref()
  })
}

function isConnected() {
  return db.readyState === mongoose.ConnectionStates.connected
}

// True when the database answers a ping within PING_TIMEOUT_MS. Used by the readiness check.
async function databaseReachable() {
  if (!isConnected()) return false
  let timer
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), PING_TIMEOUT_MS)
  })
  try {
    return await Promise.race([db.db.admin().ping().then(() => true), timeout])
  } catch (err) {
    console.error('DB ping failed:', err.message)
    return false
  } finally {
    clearTimeout(timer)
  }
}

connect()

module.exports = { db, mongoose, isConnected, databaseReachable }
