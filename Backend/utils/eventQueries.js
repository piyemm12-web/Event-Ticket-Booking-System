const db = require('../express-sqlite/database/db');

const BOOKED_SEATS_SUBQUERY = `
  COALESCE((
    SELECT SUM(b.tickets)
    FROM bookings b
    WHERE b.event_id = events.id AND b.status = 'confirmed'
  ), 0)
`;

const EVENT_WITH_SEATS_SELECT = `
  SELECT
    events.*,
    (${BOOKED_SEATS_SUBQUERY}) AS booked_seats,
    (events.seats_available + (${BOOKED_SEATS_SUBQUERY})) AS total_seats
  FROM events
`;

/**
 * Fetches a single event with aggregated `booked_seats` and `total_seats`.
 * @param {string} id
 */
function getEventWithSeats(id) {
  return db.prepare(`${EVENT_WITH_SEATS_SELECT} WHERE events.id = ?`).get(id);
}

module.exports = {
  EVENT_WITH_SEATS_SELECT,
  getEventWithSeats,
};
