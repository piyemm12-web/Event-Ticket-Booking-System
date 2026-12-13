const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const db = require("./express-sqlite/database/db");
const users = db.prepare("SELECT * FROM users").all();

const express = require('express');
const authRoutes = require('./routes/auth');
const { authenticateToken } = require('./middleware/auth');
const eventRoutes = require('./routes/events');
const bookingRoutes = require('./routes/bookings');


const PORT = process.env.PORT || 3000;

const app = express();

app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'Express server is running on port ' + PORT });
});

app.use('/api/auth', authRoutes);
app.use('/events', eventRoutes);
app.use('/api/events', eventRoutes);
app.use('/api', bookingRoutes);

app.get('/api/protected', authenticateToken, (req, res) => {
  res.json({ message: 'Access granted', user: req.user });
});


module.exports = app;

if (require.main === module) {

    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
    });
}