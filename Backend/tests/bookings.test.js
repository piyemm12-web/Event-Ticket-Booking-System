
process.env.NODE_ENV = 'test';

const request = require('supertest');
const crypto = require('crypto');

const app = require('../index');
const db = require('../express-sqlite/database/db');
const { signToken } = require('../middleware/auth');

describe('Booking API', () => {
    let userId;
    let anotherUserId;
    let adminId;
    let eventId;
    let userToken;
    let anotherUserToken;
    let adminToken;

    const futureDate = () =>
        new Date(Date.now() + 86400000 * 10).toISOString();

    const eventData = {
        event_code: 'BOOK-TEST-001',
        name: 'Test Conference',
        venue: 'Ahmedabad',
        category: 'conference',
        event_datetime: futureDate(),
        ticket_price: 500,
        seats_available: 10
    };

    async function createEvent() {
        const response = await request(app)
            .post('/api/events')
            .set('Authorization', `Bearer ${adminToken}`)
            .send(eventData);

        expect(response.status).toBe(201);
        eventId = response.body.event.id;
    }

    async function book(tickets = 2, token = userToken) {
        return request(app)
            .post(`/api/events/${eventId}/book`)
            .set('Authorization', `Bearer ${token}`)
            .send({ tickets });
    }

    beforeEach(async () => {
        db.prepare('DELETE FROM bookings').run();
        db.prepare('DELETE FROM events').run();
        db.prepare('DELETE FROM users').run();

        userId = crypto.randomUUID();
        anotherUserId = crypto.randomUUID();
        adminId = crypto.randomUUID();

        const insertUser = db.prepare(`
            INSERT INTO users (id, username, password_hash, role)
            VALUES (?, ?, ?, ?)
        `);

        insertUser.run(userId, 'booking_user', 'hash', 'user');
        insertUser.run(anotherUserId, 'another_user', 'hash', 'user');
        insertUser.run(adminId, 'booking_admin', 'hash', 'admin');

        userToken = signToken({
            id: userId,
            username: 'booking_user',
            role: 'user'
        });

        anotherUserToken = signToken({
            id: anotherUserId,
            username: 'another_user',
            role: 'user'
        });

        adminToken = signToken({
            id: adminId,
            username: 'booking_admin',
            role: 'admin'
        });

        await createEvent();
    });

    afterAll(() => {
        db.close();
    });

    describe('POST /api/events/:id/book', () => {
        test('should book multiple tickets successfully', async () => {
            const response = await book(2);

            expect(response.status).toBe(201);
            expect(response.body.booking.tickets).toBe(2);
            expect(response.body.booking.total_price).toBe(1000);
            expect(response.body.booking.status).toBe('confirmed');
        });

        test('should decrease available seats by booked tickets', async () => {
            await book(3);

            const event = db.prepare(`
                SELECT seats_available FROM events WHERE id = ?
            `).get(eventId);

            expect(event.seats_available).toBe(7);
        });

        test('should append tickets when user books the same event again', async () => {
            const first = await book(2);
            expect(first.status).toBe(201);
            expect(first.body.booking.tickets).toBe(2);
            expect(first.body.booking.total_price).toBe(1000);

            const second = await book(3);
            expect(second.status).toBe(201);
            expect(second.body.booking.id).toBe(first.body.booking.id);
            expect(second.body.booking.tickets).toBe(5);
            expect(second.body.booking.total_price).toBe(2500);

            const event = db.prepare(`
                SELECT seats_available FROM events WHERE id = ?
            `).get(eventId);
            expect(event.seats_available).toBe(5);

            const eventRes = await request(app).get(`/api/events/${eventId}`);
            expect(eventRes.status).toBe(200);
            expect(eventRes.body.event.booked_seats).toBe(5);
            expect(eventRes.body.event.total_seats).toBe(10);
        });

        test('should reject unauthenticated booking', async () => {
            const response = await request(app)
                .post(`/api/events/${eventId}/book`)
                .send({ tickets: 2 });

            expect(response.status).toBe(401);
        });

        test('should reject zero tickets', async () => {
            const response = await book(0);

            expect(response.status).toBe(400);
        });

        test('should reject negative ticket count', async () => {
            const response = await book(-2);

            expect(response.status).toBe(400);
        });

        test('should reject decimal ticket count', async () => {
            const response = await book(1.5);

            expect(response.status).toBe(400);
        });

        test('should reject booking more tickets than available', async () => {
            const response = await book(11);

            expect(response.status).toBe(409);

            const event = db.prepare(`
                SELECT seats_available FROM events WHERE id = ?
            `).get(eventId);

            expect(event.seats_available).toBe(10);
        });

        test('should reject booking for a past event', async () => {
            db.prepare(`
                UPDATE events SET event_datetime = ?
                WHERE id = ?
            `).run('2020-01-01T10:00:00.000Z', eventId);

            const response = await book(1);

            expect(response.status).toBe(400);
        });

        test('should return 404 for a nonexistent event', async () => {
            const response = await request(app)
                .post('/api/events/nonexistent/book')
                .set('Authorization', `Bearer ${userToken}`)
                .send({ tickets: 1 });

            expect(response.status).toBe(404);
        });
    });

    describe('POST /api/events/:id/add-seats', () => {
        test('admin should be able to add seats', async () => {
            const response = await request(app)
                .post(`/api/events/${eventId}/add-seats`)
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ seats: 50 });

            expect(response.status).toBe(200);
            expect(response.body.event.seats_available).toBe(60);
        });

        test('normal user should not be able to add seats', async () => {
            const response = await request(app)
                .post(`/api/events/${eventId}/add-seats`)
                .set('Authorization', `Bearer ${userToken}`)
                .send({ seats: 50 });

            expect(response.status).toBe(403);
        });

        test('should reject invalid seat quantity', async () => {
            const response = await request(app)
                .post(`/api/events/${eventId}/add-seats`)
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ seats: -5 });

            expect(response.status).toBe(400);
        });

        test('should reject unauthenticated seat addition', async () => {
            const response = await request(app)
                .post(`/api/events/${eventId}/add-seats`)
                .send({ seats: 10 });

            expect(response.status).toBe(401);
        });
    });

    describe('GET /api/bookings/me', () => {
        test('should return the logged-in user bookings', async () => {
            await book(2);

            const response = await request(app)
                .get('/api/bookings/me')
                .set('Authorization', `Bearer ${userToken}`);

            expect(response.status).toBe(200);
            expect(response.body.bookings).toHaveLength(1);
            expect(response.body.bookings[0].tickets).toBe(2);
        });

        test('should not show another user bookings', async () => {
            await book(2);

            const response = await request(app)
                .get('/api/bookings/me')
                .set('Authorization', `Bearer ${anotherUserToken}`);

            expect(response.status).toBe(200);
            expect(response.body.bookings).toHaveLength(0);
        });

        test('should reject unauthenticated requests', async () => {
            const response = await request(app)
                .get('/api/bookings/me');

            expect(response.status).toBe(401);
        });
    });

    describe('POST /api/bookings/:id/cancel', () => {
        test('should cancel a booking and restore seats', async () => {
            const created = await book(3);
            const bookingId = created.body.booking.id;

            const response = await request(app)
                .post(`/api/bookings/${bookingId}/cancel`)
                .set('Authorization', `Bearer ${userToken}`);

            expect(response.status).toBe(200);
            expect(response.body.booking.status).toBe('cancelled');

            const event = db.prepare(`
                SELECT seats_available FROM events WHERE id = ?
            `).get(eventId);

            expect(event.seats_available).toBe(10);
        });

        test('should prevent cancellation by another user', async () => {
            const created = await book(2);

            const response = await request(app)
                .post(`/api/bookings/${created.body.booking.id}/cancel`)
                .set('Authorization', `Bearer ${anotherUserToken}`);

            expect(response.status).toBe(404);
        });

        test('should reject cancellation twice', async () => {
            const created = await book(2);
            const bookingId = created.body.booking.id;

            await request(app)
                .post(`/api/bookings/${bookingId}/cancel`)
                .set('Authorization', `Bearer ${userToken}`);

            const response = await request(app)
                .post(`/api/bookings/${bookingId}/cancel`)
                .set('Authorization', `Bearer ${userToken}`);

            expect(response.status).toBe(409);
        });

        test('should not cancel a booking after event starts', async () => {
            const created = await book(2);
            const bookingId = created.body.booking.id;

            db.prepare(`
                UPDATE events SET event_datetime = ?
                WHERE id = ?
            `).run('2020-01-01T10:00:00.000Z', eventId);

            const response = await request(app)
                .post(`/api/bookings/${bookingId}/cancel`)
                .set('Authorization', `Bearer ${userToken}`);

            expect(response.status).toBe(400);
        });

        test('should reject unauthenticated cancellation', async () => {
            const created = await book(1);

            const response = await request(app)
                .post(`/api/bookings/${created.body.booking.id}/cancel`);

            expect(response.status).toBe(401);
        });
    });
});
