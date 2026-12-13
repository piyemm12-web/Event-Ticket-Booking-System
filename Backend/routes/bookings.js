
const express = require('express');
const crypto = require('crypto');

const db = require('../express-sqlite/database/db');
const { authenticateToken } = require('../middleware/auth');
const authorizeRole = require('../middleware/authorize');
const { getEventWithSeats } = require('../utils/eventQueries');

const router = express.Router();

// POST /api/events/:id/book
// Book multiple tickets
router.post(
    '/events/:id/book',
    authenticateToken,
    (req, res) => {
        const { tickets } = req.body || {};

        if (!Number.isSafeInteger(tickets) || tickets < 1) {
            return res.status(400).json({
                error: 'Tickets must be a whole number of at least 1'
            });
        }

        try {
            const bookTickets = db.transaction(() => {
                const event = db.prepare(`
                    SELECT * FROM events WHERE id = ?
                `).get(req.params.id);

                if (!event) {
                    return {
                        status: 404,
                        body: { error: 'Event not found' }
                    };
                }

                if (Date.parse(event.event_datetime) <= Date.now()) {
                    return {
                        status: 400,
                        body: { error: 'Cannot book a past event' }
                    };
                }

                if (tickets > event.seats_available) {
                    return {
                        status: 409,
                        body: { error: 'Not enough seats available' }
                    };
                }

                const totalPrice = event.ticket_price * tickets;

                // Decrease available seats atomically.
                const seatUpdate = db.prepare(`
                    UPDATE events
                    SET seats_available = seats_available - ?,
                        capacity = capacity - ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ? AND seats_available >= ?
                `).run(tickets, tickets, event.id, tickets);

                if (seatUpdate.changes === 0) {
                    return {
                        status: 409,
                        body: { error: 'Not enough seats available' }
                    };
                }

                const existingBooking = db.prepare(`
                    SELECT id FROM bookings
                    WHERE user_id = ? AND event_id = ? AND status = 'confirmed'
                `).get(req.user.id, event.id);

                let bookingId;
                if (existingBooking) {
                    bookingId = existingBooking.id;
                    db.prepare(`
                        UPDATE bookings
                        SET tickets = tickets + ?,
                            total_price = total_price + ?,
                            booked_at = CURRENT_TIMESTAMP,
                            updated_at = CURRENT_TIMESTAMP
                        WHERE id = ?
                    `).run(tickets, totalPrice, bookingId);
                } else {
                    bookingId = crypto.randomUUID();
                    db.prepare(`
                        INSERT INTO bookings (
                            id,
                            user_id,
                            event_id,
                            tickets,
                            total_price,
                            booked_at,
                            status
                        )
                        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, 'confirmed')
                    `).run(
                        bookingId,
                        req.user.id,
                        event.id,
                        tickets,
                        totalPrice
                    );
                }

                const booking = db.prepare(`
                    SELECT * FROM bookings WHERE id = ?
                `).get(bookingId);

                return {
                    status: 201,
                    body: {
                        message: 'Tickets booked successfully',
                        booking
                    }
                };
            });

            const result = bookTickets.immediate();

            return res.status(result.status).json(result.body);

        } catch (error) {
            if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
                return res.status(409).json({
                    error: 'You already have an active booking for this event'
                });
            }

            console.error('Booking error:', error);

            return res.status(500).json({
                error: 'Failed to book tickets'
            });
        }
    }
);

// POST /api/events/:id/add-seats
// Admin adds available seats
router.post(
    '/events/:id/add-seats',
    authenticateToken,
    authorizeRole('admin'),
    (req, res) => {
        const { seats } = req.body || {};

        if (!Number.isSafeInteger(seats) || seats < 1) {
            return res.status(400).json({
                error: 'Seats must be a whole number of at least 1'
            });
        }

        try {
            const result = db.prepare(`
                UPDATE events
                SET seats_available = seats_available + ?,
                    capacity = capacity + ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(seats, seats, req.params.id);

            if (result.changes === 0) {
                return res.status(404).json({
                    error: 'Event not found'
                });
            }

            const event = getEventWithSeats(req.params.id);

            return res.json({
                message: 'Seats added successfully',
                event
            });

        } catch (error) {
            console.error('Add seats error:', error);

            return res.status(500).json({
                error: 'Failed to add seats'
            });
        }
    }
);

// GET /api/bookings/me
// Get logged-in user's bookings
router.get(
    '/bookings/me',
    authenticateToken,
    (req, res) => {
        try {
            const bookings = db.prepare(`
                SELECT
                    b.*,
                    e.event_code,
                    e.name,
                    e.venue,
                    e.category,
                    e.event_datetime,
                    e.ticket_price
                FROM bookings b
                JOIN events e ON e.id = b.event_id
                WHERE b.user_id = ?
                ORDER BY b.booked_at DESC
            `).all(req.user.id);

            return res.json({ bookings });

        } catch (error) {
            console.error('Fetch bookings error:', error);

            return res.status(500).json({
                error: 'Failed to fetch bookings'
            });
        }
    }
);

// POST /api/bookings/:id/cancel
// Cancel own booking and restore tickets
router.post(
    '/bookings/:id/cancel',
    authenticateToken,
    (req, res) => {
        try {
            const cancelBooking = db.transaction(() => {
                const booking = db.prepare(`
                    SELECT b.*, e.event_datetime
                    FROM bookings b
                    JOIN events e ON e.id = b.event_id
                    WHERE b.id = ? AND b.user_id = ?
                `).get(req.params.id, req.user.id);

                if (!booking) {
                    return {
                        status: 404,
                        body: { error: 'Booking not found' }
                    };
                }

                if (booking.status === 'cancelled') {
                    return {
                        status: 409,
                        body: { error: 'Booking already cancelled' }
                    };
                }

                if (Date.parse(booking.event_datetime) <= Date.now()) {
                    return {
                        status: 400,
                        body: {
                            error: 'Cannot cancel booking after event starts'
                        }
                    };
                }

                const update = db.prepare(`
                    UPDATE bookings
                    SET status = 'cancelled',
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ? AND user_id = ?
                    AND status = 'confirmed'
                `).run(req.params.id, req.user.id);

                if (update.changes === 0) {
                    return {
                        status: 409,
                        body: { error: 'Booking already cancelled' }
                    };
                }

                db.prepare(`
                    UPDATE events
                    SET seats_available = seats_available + ?,
                        capacity = capacity + ?,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = ?
                `).run(
                    booking.tickets,
                    booking.tickets,
                    booking.event_id
                );

                const updatedBooking = db.prepare(`
                    SELECT * FROM bookings WHERE id = ?
                `).get(req.params.id);

                return {
                    status: 200,
                    body: {
                        message: 'Booking cancelled successfully',
                        booking: updatedBooking
                    }
                };
            });

            const result = cancelBooking.immediate();

            return res.status(result.status).json(result.body);

        } catch (error) {
            console.error('Cancel booking error:', error);

            return res.status(500).json({
                error: 'Failed to cancel booking'
            });
        }
    }
);

module.exports = router;
