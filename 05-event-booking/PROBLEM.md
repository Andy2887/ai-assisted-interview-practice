# Problem: Event Booking

**Type:** Bug fix + feature + performance · **Difficulty:** Hard · **Time limit:** 60 minutes

## Background

A community space uses this app to let members sign up for workshops and meetups. Today, when an event fills up, people are simply turned away. The team wants a **waitlist**. There are also complaints that the capacity numbers are wrong, and the events page has become slow as more events are added.

## Concepts

A registration has one of three statuses:

| Status | Meaning |
| --- | --- |
| `confirmed` | Has a seat. |
| `waitlisted` | Waiting for a seat. |
| `cancelled` | The user cancelled. A cancelled registration no longer counts for anything. |

A registration is **active** if it isn't cancelled. Only **confirmed** registrations take up capacity.

## Part 1: Event counts and performance

**Tests:** `backend/events/tests/test_event_list.py`

`GET /api/events/` and `GET /api/events/<id>/` return each event with:

| Field | Meaning |
| --- | --- |
| `confirmed_count` | Number of confirmed registrations. |
| `waitlist_count` | Number of waitlisted registrations. |
| `spots_left` | `capacity − confirmed_count`, but **never below 0**. An admin may lower an event's capacity after people have registered. |
| `my_status` | The current user's **active** registration status (`"confirmed"` or `"waitlisted"`), or `null` if they have none. |

**Performance requirement:** the event list endpoint must use a **constant number of database queries (at most 3)**, however many events and registrations there are.

## Part 2: Registering with a waitlist

**Tests:** `backend/events/tests/test_register.py`

`POST /api/events/<id>/register/`

- If there's a free spot, create a `confirmed` registration.
- If the event is full, create a `waitlisted` registration instead of rejecting the user. Both cases return `201`.
- A user can have at most **one active registration** per event. Registering again while confirmed or waitlisted returns `400`.
- A user who **cancelled** may register again.
- Registering for an event that has already started returns `400`.

## Part 3: Waitlist promotion on cancel

**Tests:** `backend/events/tests/test_cancel.py`

`POST /api/registrations/<id>/cancel/` already exists. It cancels the current user's own registration. It returns `404` for someone else's registration and `400` if the registration is already cancelled.

Extend it so that:

- When a **confirmed** registration is cancelled, the **earliest** waitlisted registration for that event (first come, first served) is promoted to `confirmed`.
- When a **waitlisted** registration is cancelled, nobody is promoted.

## Your task

- Some tests in `backend/events/tests/` fail at the start. You're done when **all tests pass**.
- **Don't modify the tests.**
- The React frontend already uses this API. You don't need to change it.

## API reference

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/me/` | The logged-in user. |
| GET | `/api/events/` | Upcoming events, soonest first. |
| GET | `/api/events/<id>/` | One event. |
| POST | `/api/events/<id>/register/` | Register the current user. |
| GET | `/api/registrations/` | The current user's registrations. |
| POST | `/api/registrations/<id>/cancel/` | Cancel one of the current user's registrations. |
