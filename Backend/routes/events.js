
const express = require('express');
const crypto = require('crypto');

const db = require('../express-sqlite/database/db');
const { authenticateToken } = require('../middleware/auth');
const authorizeRole = require('../middleware/authorize');

const router = express.Router();

const requiredFields = [
    'event_code',
    'name',
    'venue',
    'category',
    'event_datetime',
    'ticket_price',
    'seats_available'
];

function validateEvent(data) {
    if (!data || typeof data !== 'object') return false;

    for (const field of requiredFields) {
        if (data[field] === undefined || data[field] === null) {
            return false;
        }
    }

    const {
        event_code,
        name,
        venue,
        category,
        event_datetime,
        ticket_price,
        seats_available
    } = data;

    return (
        typeof event_code === 'string' &&
        event_code.trim().length > 0 &&
        typeof name === 'string' &&
        name.trim().length > 0 &&
        typeof venue === 'string' &&
        venue.trim().length > 0 &&
        typeof category === 'string' &&
        category.trim().length > 0 &&
        typeof event_datetime === 'string' &&
        !Number.isNaN(Date.parse(event_datetime)) &&
        Number.isFinite(ticket_price) &&
        ticket_price >= 0 &&
        Number.isSafeInteger(seats_available) &&
        seats_available > 0
    );
}

function eventValues(data) {
    return {
        event_code: data.event_code.trim(),
        name: data.name.trim(),
        venue: data.venue.trim(),
        category: data.category.trim().toLowerCase(),
        event_datetime: data.event_datetime,
        ticket_price: data.ticket_price,
        seats_available: data.seats_available
    };
}

function isDuplicateCode(error) {
    return error.code === 'SQLITE_CONSTRAINT_UNIQUE' ||
        error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY';
}

// Create event - Admin only
router.post(
    '/',
    authenticateToken,
    authorizeRole('admin'),
    (req, res) => {
        if (!validateEvent(req.body)) {
            return res.status(400).json({
                error: 'Invalid event details'
            });
        }

        const event = eventValues(req.body);
        const id = crypto.randomUUID();

        try {
            db.prepare(`
                INSERT INTO events (
                    id,
                    event_code,
                    name,
                    venue,
                    category,
                    event_datetime,
                    ticket_price,
                    seats_available,
                    title,
                    location,
                    event_date,
                    capacity,
                    created_by
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
                id,
                event.event_code,
                event.name,
                event.venue,
                event.category,
                event.event_datetime,
                event.ticket_price,
                event.seats_available,
                event.name,
                event.venue,
                event.event_datetime,
                event.seats_available,
                req.user.id
            );

            const createdEvent = db.prepare(`
                SELECT * FROM events WHERE id = ?
            `).get(id);

            return res.status(201).json({
                message: 'Event created successfully',
                event: createdEvent
            });
        } catch (error) {
            if (isDuplicateCode(error)) {
                return res.status(409).json({
                    error: 'Event code already exists'
                });
            }

            console.error('Create event error:', error);
            return res.status(500).json({
                error: 'Failed to create event'
            });
        }
    }
);

// Get all upcoming events
router.get('/', (req, res) => {
    try {
        const events = db.prepare(`
            SELECT *
            FROM events
            WHERE event_datetime > ?
            ORDER BY event_datetime ASC
        `).all(new Date().toISOString());

        return res.json({ events });
    } catch (error) {
        console.error('Fetch events error:', error);
        return res.status(500).json({
            error: 'Failed to fetch events'
        });
    }
});

// Search and filter events
router.get('/search', (req, res) => {
    const {
        name,
        venue,
        category,
        startDate,
        endDate,
        minPrice,
        maxPrice
    } = req.query;

    const conditions = ['event_datetime > ?'];
    const params = [new Date().toISOString()];

    if (name) {
        conditions.push('name LIKE ?');
        params.push(`%${name}%`);
    }

    if (venue) {
        conditions.push('venue LIKE ?');
        params.push(`%${venue}%`);
    }

    if (category) {
        conditions.push('LOWER(category) = LOWER(?)');
        params.push(category);
    }

    if (startDate) {
        if (Number.isNaN(Date.parse(startDate))) {
            return res.status(400).json({
                error: 'Invalid startDate'
            });
        }

        conditions.push('event_datetime >= ?');
        params.push(startDate);
    }

    if (endDate) {
        if (Number.isNaN(Date.parse(endDate))) {
            return res.status(400).json({
                error: 'Invalid endDate'
            });
        }

        conditions.push('event_datetime <= ?');
        params.push(endDate);
    }

    if (minPrice !== undefined) {
        if (minPrice.trim() === '' || !Number.isFinite(Number(minPrice)) || Number(minPrice) < 0) {
            return res.status(400).json({
                error: 'Invalid minPrice'
            });
        }

        conditions.push('ticket_price >= ?');
        params.push(Number(minPrice));
    }

    if (maxPrice !== undefined) {
        if (maxPrice.trim() === '' || !Number.isFinite(Number(maxPrice)) || Number(maxPrice) < 0) {
            return res.status(400).json({
                error: 'Invalid maxPrice'
            });
        }

        conditions.push('ticket_price <= ?');
        params.push(Number(maxPrice));
    }

    if (startDate && endDate && Date.parse(startDate) > Date.parse(endDate)) {
        return res.status(400).json({
            error: 'startDate cannot be after endDate'
        });
    }

    if (minPrice !== undefined && maxPrice !== undefined &&
        Number(minPrice) > Number(maxPrice)) {
        return res.status(400).json({
            error: 'minPrice cannot be greater than maxPrice'
        });
    }

    try {
        const events = db.prepare(`
            SELECT *
            FROM events
            WHERE ${conditions.join(' AND ')}
            ORDER BY event_datetime ASC
        `).all(...params);

        return res.json({ events });
    } catch (error) {
        console.error('Search events error:', error);
        return res.status(500).json({
            error: 'Failed to search events'
        });
    }
});

// Get event by ID
router.get('/:id', (req, res) => {
    try {
        const event = db.prepare(`
            SELECT *
            FROM events
            WHERE id = ?
        `).get(req.params.id);

        if (!event) {
            return res.status(404).json({
                error: 'Event not found'
            });
        }

        return res.json({ event });
    } catch (error) {
        console.error('Fetch event error:', error);
        return res.status(500).json({
            error: 'Failed to fetch event'
        });
    }
});

// Update event - Admin only
router.put(
    '/:id',
    authenticateToken,
    authorizeRole('admin'),
    (req, res) => {
        if (!validateEvent(req.body)) {
            return res.status(400).json({
                error: 'Invalid event details'
            });
        }

        const event = eventValues(req.body);

        try {
            const result = db.prepare(`
                UPDATE events
                SET
                    event_code = ?,
                    name = ?,
                    venue = ?,
                    category = ?,
                    event_datetime = ?,
                    ticket_price = ?,
                    seats_available = ?,
                    title = ?,
                    location = ?,
                    event_date = ?,
                    capacity = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(
                event.event_code,
                event.name,
                event.venue,
                event.category,
                event.event_datetime,
                event.ticket_price,
                event.seats_available,
                event.name,
                event.venue,
                event.event_datetime,
                event.seats_available,
                req.params.id
            );

            if (result.changes === 0) {
                return res.status(404).json({
                    error: 'Event not found'
                });
            }

            const updatedEvent = db.prepare(`
                SELECT * FROM events WHERE id = ?
            `).get(req.params.id);

            return res.json({
                message: 'Event updated successfully',
                event: updatedEvent
            });
        } catch (error) {
            if (isDuplicateCode(error)) {
                return res.status(409).json({
                    error: 'Event code already exists'
                });
            }

            console.error('Update event error:', error);
            return res.status(500).json({
                error: 'Failed to update event'
            });
        }
    }
);

// Delete event - Admin only
router.delete(
    '/:id',
    authenticateToken,
    authorizeRole('admin'),
    (req, res) => {
        try {
            const result = db.prepare(`
                DELETE FROM events WHERE id = ?
            `).run(req.params.id);

            if (result.changes === 0) {
                return res.status(404).json({
                    error: 'Event not found'
                });
            }

            return res.json({
                message: 'Event deleted successfully'
            });
        } catch (error) {
            console.error('Delete event error:', error);
            return res.status(500).json({
                error: 'Failed to delete event'
            });
        }
    }
);

module.exports = router;
