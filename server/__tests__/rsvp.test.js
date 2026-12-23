import express from "express";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.JWT_SECRET = "test-secret";
process.env.JWT_EXPIRES_IN = "24h";
process.env.EMAIL_NOTIFICATIONS_ENABLED = "false";

vi.mock("../services/emailService.js", () => {
  return {
    emailService: {
      sendRSVPNotification: vi.fn()
    }
  };
});

const { errorHandler } = await import("../middleware/errorHandler.js");
const rsvpRouter = (await import("../routes/rsvp.js")).default;
const { createJwtToken } = await import("../middleware/auth.js");
const { RSVP } = await import("../models/RSVP.js");
const { User } = await import("../models/User.js");
const { Event } = await import("../models/Event.js");

const buildTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use("/api/rsvps", rsvpRouter);
  app.use(errorHandler);
  return app;
};

describe("rsvp routes", () => {
  let mongoServer;
  let app;

  beforeAll(async () => {
    mongoServer = await MongoMemoryServer.create();
    await mongoose.connect(mongoServer.getUri());
    app = buildTestApp();
  });

  afterEach(async () => {
    await mongoose.connection.db.dropDatabase();
  });

  afterAll(async () => {
    await mongoose.disconnect();
    await mongoServer.stop();
  });

  it("creates a guest RSVP without authentication", async () => {
    const response = await request(app).post("/api/rsvps").send({
      eventDate: "2026-04-20",
      name: "Jamie",
      food: "Chips and salsa",
      guestCount: 2
    });

    expect(response.status).toBe(201);
    expect(response.body.rsvp.attendeeName).toBe("Jamie");
    expect(response.body.rsvp.isGuest).toBe(true);
  });

  it("creates and cancels an authenticated RSVP", async () => {
    const user = await User.create({
      email: "alex@example.com",
      name: "Alex"
    });
    const token = createJwtToken({
      userId: user._id.toString(),
      email: user.email
    });

    const createResponse = await request(app)
      .post("/api/rsvps")
      .set("Authorization", `Bearer ${token}`)
      .send({
        eventDate: "2026-04-20",
        name: "Alex",
        food: "Burgers",
        guestCount: 3,
        profilePhotoUrl: "https://example.com/photo.jpg"
      });

    expect(createResponse.status).toBe(201);
    expect(createResponse.body.rsvp.isGuest).toBe(false);

    const savedRsvp = await RSVP.findById(createResponse.body.rsvp.id);
    expect(savedRsvp).not.toBeNull();

    const cancelResponse = await request(app)
      .delete(`/api/rsvps/${createResponse.body.rsvp.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(cancelResponse.status).toBe(200);
    expect(cancelResponse.body.rsvp.cancelledAt).toBeTruthy();
  });

  it("auto-creates a user and returns a token when email is supplied without auth", async () => {
    const response = await request(app).post("/api/rsvps").send({
      eventDate: "2026-04-20",
      name: "Taylor",
      email: "taylor@example.com",
      food: "Potato salad",
      guestCount: 1
    });

    expect(response.status).toBe(201);
    expect(response.body.rsvp.isGuest).toBe(false);
    expect(response.body.token).toBeTruthy();

    // Confirm the user record was created with the correct email and name
    const user = await User.findOne({ email: "taylor@example.com" });
    expect(user).not.toBeNull();
    expect(user.name).toBe("Taylor");
  });

  it("stores Thanksgiving RSVPs on their own event, apart from Monday RSVPs", async () => {
    const mondayResponse = await request(app).post("/api/rsvps").send({
      eventDate: "2026-11-23",
      name: "Monday Guest",
      food: "Side",
      guestCount: 1
    });
    const thanksgivingResponse = await request(app).post("/api/rsvps").send({
      eventSlug: "thanksgiving",
      name: "Turkey Fan",
      food: "Dessert",
      guestCount: 1
    });

    expect(mondayResponse.status).toBe(201);
    expect(thanksgivingResponse.status).toBe(201);
    expect(thanksgivingResponse.body.rsvp.eventId).not.toBe(mondayResponse.body.rsvp.eventId);

    const thanksgivingEvent = await Event.findOne({ slug: "thanksgiving" });
    expect(thanksgivingEvent.title).toBe("Thanksgiving on Ingraham");
    expect(thanksgivingEvent.date.toISOString()).toBe("2026-11-26T08:00:00.000Z");
    expect(await RSVP.countDocuments({ eventId: thanksgivingEvent._id })).toBe(1);
  });

  it("stores Christmas RSVPs on their own event, apart from Thanksgiving", async () => {
    const response = await request(app).post("/api/rsvps").send({
      eventSlug: "christmas",
      name: "Santa Fan",
      food: "Ham",
      guestCount: 1
    });

    expect(response.status).toBe(201);

    const christmasEvent = await Event.findOne({ slug: "christmas" });
    expect(christmasEvent.title).toBe("Christmas on Ingraham");
    expect(christmasEvent.date.toISOString()).toBe("2026-12-25T08:00:00.000Z");
    expect(await RSVP.countDocuments({ eventId: christmasEvent._id })).toBe(1);
  });

  it("rejects RSVPs for an unknown special event", async () => {
    const response = await request(app).post("/api/rsvps").send({
      eventSlug: "not-an-event",
      name: "Someone",
      guestCount: 1
    });

    expect(response.status).toBe(404);
  });
});
