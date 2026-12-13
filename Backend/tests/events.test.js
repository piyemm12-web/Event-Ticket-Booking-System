
process.env.NODE_ENV = 'test';

const request = require('supertest');
const crypto = require('crypto');
const app = require('../index');
const db = require('../express-sqlite/database/db');
const { signToken } = require('../middleware/auth');

describe('Events API', () => {
    let adminToken;
    let userToken;
    let adminId;
    let userId;
    let eventId;

    const futureDate = new Date(Date.now() + 86400000 * 10)
        .toISOString();

    const eventData = {
        event_code: 'EVT-TEST-001',
        name: 'Tech Conference',
        venue: 'Ahmedabad Convention Centre',
        category: 'conference',
        event_datetime: futureDate,
        ticket_price: 500,
        seats_available: 100
    };

    beforeEach(() => {
        db.prepare('DELETE FROM events').run();
        db.prepare('DELETE FROM users').run();

        adminId = crypto.randomUUID();
        userId = crypto.randomUUID();

        // Adjust these columns if your users migration uses
        // different names.
        const insertUser = db.prepare(`
            INSERT INTO users (id, username, password_hash, role)
            VALUES (?, ?, ?, ?)
        `);

        insertUser.run(adminId, 'admin_test', 'hashed-password', 'admin');
        insertUser.run(userId, 'user_test', 'hashed-password', 'user');

        adminToken = signToken({ id: adminId, role: 'admin' });
        userToken = signToken({ id: userId, role: 'user' });
    });

    afterAll(() => {
        db.close();
    });

    describe('POST /api/events', () => {
        test('admin can create an event', async () => {
            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);

            expect(response.status).toBe(201);
            expect(response.body.event.event_code).toBe(eventData.event_code);
            expect(response.body.event.seats_available).toBe(100);
        });

        test('rejects unauthenticated event creation', async () => {
            const response = await request(app)
                .post('/api/events')
                .send(eventData);

            expect(response.status).toBe(401);
        });

        test('rejects event creation by a normal user', async () => {
            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${userToken}`)
                .send(eventData);

            expect(response.status).toBe(403);
        });

        test('rejects missing required fields', async () => {
            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ name: 'Incomplete event' });

            expect(response.status).toBe(400);
        });

        test('rejects invalid ticket price', async () => {
            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ ...eventData, ticket_price: -10 });

            expect(response.status).toBe(400);
        });

        test('rejects duplicate event codes', async () => {
            await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);

            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ ...eventData, name: 'Another Conference' });

            expect(response.status).toBe(409);
        });
    });

    describe('GET /api/events', () => {
        test('returns upcoming events', async () => {
            await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);

            const response = await request(app).get('/api/events');

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
        });

        test('returns events ordered by date', async () => {
            await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);

            const laterEvent = {
                ...eventData,
                event_code: 'EVT-TEST-002',
                name: 'Later Conference',
                event_datetime: new Date(Date.now() + 86400000 * 20).toISOString()
            };

            await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(laterEvent);

            const response = await request(app).get('/api/events');

            expect(response.status).toBe(200);
            expect(response.body.events[0].name).toBe('Tech Conference');
        });

        test('supports cursor-based infinite pagination across pages', async () => {
            const sameTime = new Date(Date.now() + 86400000 * 5).toISOString();
            const laterTime = new Date(Date.now() + 86400000 * 15).toISOString();

            for (const payload of [
                { ...eventData, event_code: 'EVT-PG-1', name: 'Event A', event_datetime: sameTime },
                { ...eventData, event_code: 'EVT-PG-2', name: 'Event B', event_datetime: sameTime },
                { ...eventData, event_code: 'EVT-PG-3', name: 'Event C', event_datetime: laterTime }
            ]) {
                await request(app)
                    .post('/api/events')
                    .set('Authorization', `Bearer ${adminToken}`)
                    .send(payload);
            }

            const page1 = await request(app).get('/api/events?limit=2');
            expect(page1.status).toBe(200);
            expect(page1.body.events).toHaveLength(2);
            expect(page1.body.pagination.total).toBe(3);
            expect(page1.body.pagination.hasMore).toBe(true);
            expect(typeof page1.body.pagination.nextCursor).toBe('string');

            const page2 = await request(app).get(
                `/api/events?limit=2&cursor=${page1.body.pagination.nextCursor}`
            );
            expect(page2.status).toBe(200);
            expect(page2.body.events).toHaveLength(1);
            expect(page2.body.events[0].event_code).toBe('EVT-PG-3');
            expect(page2.body.pagination.hasMore).toBe(false);
            expect(page2.body.pagination.nextCursor).toBeNull();
        });

        test('rejects invalid limit and invalid cursor', async () => {
            const badLimit = await request(app).get('/api/events?limit=0');
            expect(badLimit.status).toBe(400);

            const badCursor = await request(app).get('/api/events?cursor=not-valid');
            expect(badCursor.status).toBe(400);
        });
    });

    describe('GET /api/events/search', () => {
        beforeEach(async () => {
            await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);
        });

        test('searches events by name', async () => {
            const response = await request(app)
                .get('/api/events/search?name=Tech');

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
        });

        test('filters events by category', async () => {
            const response = await request(app)
                .get('/api/events/search?category=conference');

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
        });

        test('filters events by venue', async () => {
            const response = await request(app)
                .get('/api/events/search?venue=Ahmedabad');

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
        });

        test('filters events by price range', async () => {
            const response = await request(app)
                .get('/api/events/search?minPrice=100&maxPrice=600');

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(1);
        });

        test('returns an empty array when no event matches', async () => {
            const response = await request(app)
                .get('/api/events/search?name=Nonexistent');

            expect(response.status).toBe(200);
            expect(response.body.events).toHaveLength(0);
        });
    });

    describe('GET /api/events/:id', () => {
        beforeEach(async () => {
            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);

            eventId = response.body.event.id;
        });

        test('returns an event by ID', async () => {
            const response = await request(app)
                .get(`/api/events/${eventId}`);

            expect(response.status).toBe(200);
            expect(response.body.event.id).toBe(eventId);
        });

        test('returns 404 for an unknown event', async () => {
            const response = await request(app)
                .get('/api/events/unknown-id');

            expect(response.status).toBe(404);
        });
    });

    describe('PUT /api/events/:id', () => {
        beforeEach(async () => {
            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);

            eventId = response.body.event.id;
        });

        test('admin can update an event', async () => {
            const response = await request(app)
                .put(`/api/events/${eventId}`)
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ ...eventData, name: 'Updated Conference' });

            expect(response.status).toBe(200);
            expect(response.body.event.name).toBe('Updated Conference');
        });

        test('normal user cannot update an event', async () => {
            const response = await request(app)
                .put(`/api/events/${eventId}`)
                .set('Authorization', `Bearer ${userToken}`)
                .send({ ...eventData, name: 'Updated Conference' });

            expect(response.status).toBe(403);
        });

        test('rejects duplicate event code during update', async () => {
            await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    ...eventData,
                    event_code: 'EVT-TEST-002',
                    name: 'Second Event'
                });

            const response = await request(app)
                .put(`/api/events/${eventId}`)
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    ...eventData,
                    event_code: 'EVT-TEST-002'
                });

            expect(response.status).toBe(409);
        });
    });

    describe('DELETE /api/events/:id', () => {
        beforeEach(async () => {
            const response = await request(app)
                .post('/api/events')
                .set('Authorization', `Bearer ${adminToken}`)
                .send(eventData);

            eventId = response.body.event.id;
        });

        test('admin can delete an event', async () => {
            const response = await request(app)
                .delete(`/api/events/${eventId}`)
                .set('Authorization', `Bearer ${adminToken}`);

            expect(response.status).toBe(200);
        });

        test('normal user cannot delete an event', async () => {
            const response = await request(app)
                .delete(`/api/events/${eventId}`)
                .set('Authorization', `Bearer ${userToken}`);

            expect(response.status).toBe(403);
        });
    });
});
