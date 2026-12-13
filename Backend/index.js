const db = require("./express-sqlite/database/db");
const users = db.prepare("SELECT * FROM users").all();

const express = require('express');
const authRoutes = require('./routes/auth');
const { authenticateToken } = require('./middleware/auth');
const eventRoutes = require('./routes/events');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/', (req, res) => {
  res.json({ message: 'Express server is running on port ' + PORT });
});

app.use('/api/auth', authRoutes);
app.use('/events', eventRoutes);

app.get('/api/protected', authenticateToken, (req, res) => {
  res.json({ message: 'Access granted', user: req.user });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
console.log("Users table:", users);