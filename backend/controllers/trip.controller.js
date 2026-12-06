const tripModel = require('../models/trip.model')
const { isConnected } = require('../conn')

// Answer a failed request with a status code that says what went wrong, and log the cause.
// Before, every failure answered HTTP 200 with "SOMETHING WENT WRONG" and logged only
// "ERROR", so a database outage looked like success to clients, load balancers and monitoring.
function sendError(res, action, error) {
    if (error.name === 'ValidationError') {
        return res.status(400).json({ error: error.message })
    }
    if (error.name === 'CastError') {
        return res.status(400).json({ error: 'Invalid trip id' })
    }
    console.error(`${action} failed: ${error.name}: ${error.message}`)
    if (!isConnected()) {
        return res.status(503).json({ error: 'The trip database is unavailable. Please try again shortly.' })
    }
    return res.status(500).json({ error: 'Something went wrong' })
}

async function tripAdditionController(req, res){
    console.log(req.body)
    try{
        let tripDetail = tripModel.Trip({
            tripName: req.body.tripName,
            startDateOfJourney: req.body.startDateOfJourney,
            endDateOfJourney: req.body.endDateOfJourney,
            nameOfHotels: req.body.nameOfHotels,
            placesVisited: req.body.placesVisited,
            totalCost: req.body.totalCost,
            tripType: req.body.tripType,
            experience: req.body.experience,
            image: req.body.image,
            shortDescription: req.body.shortDescription,
            featured: req.body.featured
        })
        await tripDetail.save()
        res.send('Trip added Successfully')
    }catch(error){
        sendError(res, 'Adding a trip', error)
    }
}

async function getTripDetailsController(req,res){
    try{
        const docs = await tripModel.Trip.find({})
        res.send(docs)
    }catch(error){
        sendError(res, 'Listing trips', error)
    }
}

async function getTripDetailsByIdController(req,res){
    try{
        const doc = await tripModel.Trip.findById(req.params.id)
        if (!doc) {
            return res.status(404).json({ error: 'Trip not found' })
        }
        res.send(doc)
    }catch(error){
        sendError(res, 'Reading a trip', error)
    }
}

module.exports = { tripAdditionController, getTripDetailsController, getTripDetailsByIdController }
