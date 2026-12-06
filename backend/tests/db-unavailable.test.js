// Behaviour while the database cannot be reached. The URI points at a port where nothing
// listens, so these tests do not depend on whether a MongoDB happens to be running.
// (dotenv does not override variables that are already set.)
process.env.MONGO_URI = 'mongodb://127.0.0.1:1/unreachable'

const request = require('supertest')
const app = require('../index')
const conn = require('../conn')

const validTrip = {
  tripName: 'Test trip',
  startDateOfJourney: '2026-01-01',
  endDateOfJourney: '2026-01-02',
  nameOfHotels: 'Hotel',
  placesVisited: 'Somewhere',
  totalCost: 100,
  tripType: 'leisure',
  experience: 'Nice',
  image: 'https://example.com/a.jpg',
  shortDescription: 'Short',
  featured: false,
}

afterEach(() => jest.restoreAllMocks())

describe('while the database is unavailable', () => {
  it('liveness still answers, so Kubernetes does not restart the backend', async () => {
    const res = await request(app).get('/api/hello')
    expect(res.statusCode).toBe(200)
  })

  it('readiness reports 503, so Kubernetes stops sending traffic', async () => {
    const res = await request(app).get('/api/ready')
    expect(res.statusCode).toBe(503)
    expect(res.body).toEqual({ status: 'unavailable', reason: 'database not reachable' })
  })

  it('listing trips fails fast with 503 instead of hanging or answering 200', async () => {
    const started = Date.now()
    const res = await request(app).get('/api/trip')
    expect(res.statusCode).toBe(503)
    expect(res.body.error).toMatch(/database is unavailable/)
    expect(Date.now() - started).toBeLessThan(2000)
  })

  it('adding a valid trip answers 503 instead of 200', async () => {
    const res = await request(app).post('/api/trip').send(validTrip)
    expect(res.statusCode).toBe(503)
  })

  it('reading one trip answers 503', async () => {
    const res = await request(app).get('/api/trip/6b15b96186b89d77a5bde115')
    expect(res.statusCode).toBe(503)
  })

  it('logs the cause instead of a bare "ERROR"', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {})
    await request(app).get('/api/trip')
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/^Listing trips failed: \w+: .+/))
  })
})

describe('client errors are reported as such, whatever the database state', () => {
  it('an invalid trip answers 400 with the validation message', async () => {
    const res = await request(app).post('/api/trip').send({ tripName: 'Missing fields' })
    expect(res.statusCode).toBe(400)
    expect(res.body.error).toMatch(/startDateOfJourney/)
  })

  it('a malformed trip id answers 400', async () => {
    const res = await request(app).get('/api/trip/not-an-id')
    expect(res.statusCode).toBe(400)
    expect(res.body).toEqual({ error: 'Invalid trip id' })
  })
})

describe('readiness when the database answers', () => {
  it('reports 200', async () => {
    jest.spyOn(conn, 'databaseReachable').mockResolvedValue(true)
    const res = await request(app).get('/api/ready')
    expect(res.statusCode).toBe(200)
    expect(res.body).toEqual({ status: 'ready' })
  })
})
