
const express = require('express');
const crypto = require('crypto');

const db = require('../express-sqlite/database/db');

const { authenticateToken } = require('../middleware/auth');
const authorizeRole = require('../middleware/authorize');

const router = express.Router();

//Helper Validate event
function validateEvent(data) {
    const { title, location, event_date, capacity } = data;

    if (
        typeof title !== 'string' ||
        !title.trim() ||
        typeof location !== 'string' ||
        !location.trim() ||
        typeof event_date !== 'string' ||
        Number.isNaN(Date.parse(event_date)) ||
        !Number.isSafeInteger(capacity) ||
        capacity <= 0
    ) {
        return false;
    }

    if (
        data.description !== undefined &&
        data.description !== null &&
        typeof data.description !== 'string'
    ) {
        return false;
    }

    return true;
}

//create event
router.post(
    '/',
    authenticateToken,
    authorizeRole('admin'),
    (req, res) => {
        const {
            title,
            description,
            location,
            event_date,
            capacity
        } = req.body;

        if (!validateEvent(req.body)) {
            return res.status(400).json({
                error: 'Invalid event details'
            });
        }

        try {
            const id = crypto.randomUUID();

            db.prepare(`
                INSERT INTO events (
                    id,
                    title,
                    description,
                    location,
                    event_date,
                    capacity,
                    created_by
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(
                id,
                title.trim(),
                description?.trim() || null,
                location.trim(),
                event_date,
                capacity,
                req.user.id
            );

            return res.status(201).json({
                message: 'Event created successfully',
                event: {
                    id,
                    title: title.trim(),
                    description: description?.trim() || null,
                    location: location.trim(),
                    event_date,
                    capacity
                }
            });

        } catch (err) {
            console.error('Create event error:', err);

            return res.status(500).json({
                error: 'Failed to create event'
            });
        }
    }
);

//Get all event
router.get('/', (req, res) => {
    try {
        const events = db.prepare(`
            SELECT *
            FROM events
            ORDER BY event_date ASC
        `).all();

        return res.json({ events });

    } catch (err) {
        console.error('Fetch events error:', err);

        return res.status(500).json({
            error: 'Failed to fetch events'
        });
    }
});

//Get event by Id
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

    } catch (err) {
        console.error('Fetch event error:', err);

        return res.status(500).json({
            error: 'Failed to fetch event'
        });
    }
});


// Update event
router.put(
    '/:id',
    authenticateToken,
    authorizeRole('admin'),
    (req, res) => {
        const {
            title,
            description,
            location,
            event_date,
            capacity
        } = req.body;

        if (!validateEvent(req.body)) {
            return res.status(400).json({
                error: 'Invalid event details'
            });
        }

        try {
            const result = db.prepare(`
                UPDATE events
                SET
                    title = ?,
                    description = ?,
                    location = ?,
                    event_date = ?,
                    capacity = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(
                title.trim(),
                description?.trim() || null,
                location.trim(),
                event_date,
                capacity,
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

        } catch (err) {
            console.error('Update event error:', err);

            return res.status(500).json({
                error: 'Failed to update event'
            });
        }
    }
);

//Delete event
router.delete(
    '/:id',
    authenticateToken,
    authorizeRole('admin'),
    (req, res) => {
        try {
            const result = db.prepare(`
                DELETE FROM events
                WHERE id = ?
            `).run(req.params.id);

            if (result.changes === 0) {
                return res.status(404).json({
                    error: 'Event not found'
                });
            }

            return res.json({
                message: 'Event deleted successfully'
            });

        } catch (err) {
            console.error('Delete event error:', err);

            return res.status(500).json({
                error: 'Failed to delete event'
            });
        }
    }
);

module.exports = router;

