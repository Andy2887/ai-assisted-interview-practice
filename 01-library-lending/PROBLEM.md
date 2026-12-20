# Problem: Library Lending

**Type:** Bug fix · **Difficulty:** Easy · **Time limit:** 60 minutes

## Background

A small community library uses this app to track which members have borrowed which books. Librarians have started reporting that the numbers don't add up, and the lending rules are not being applied the way the library intended.

## Intended behavior

These are the library's lending rules. The API should enforce all of them.

1. **Availability.** A book can be borrowed only while at least one copy is on the shelf. `available_copies` must never go below zero.
2. **Loan period.** A new loan starts today and is due **14 days** later.
3. **Borrowing limit.** A member may have at most **3 active loans** at a time. A loan is *active* until it has been returned.
4. **Returns.** Returning a loan records today's date as `returned_on` and puts the copy back on the shelf. A loan can't be returned twice.
5. **Overdue report.** A loan is overdue when it is still active and its due date is **before today**. A loan due today is not overdue yet.

Any request that breaks a rule gets a `400 Bad Request` with a `detail` message.

## Reported issues

Librarians have sent these reports:

- "The catalogue showed a book with **-1** copies available."
- "A member returned a book, but the catalogue still shows it as checked out."
- "A member who returned all their old books was told they had hit the borrowing limit."
- "Someone whose book is due today got an overdue notice this morning."

## Your task

Fix the backend so that it follows the intended behavior above.

- Some tests in `backend/library/tests/` fail at the start. You're done when **all tests pass**.
- **Don't modify the tests.**
- The React frontend is provided so you can try the app by hand. You don't need to change it.

## API reference

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/api/books/` | List books by title. `?available=true` returns only books with copies on the shelf. |
| GET | `/api/members/` | List members. |
| GET | `/api/loans/` | List loans. Filters: `?member=<id>`, `?active=true`. |
| POST | `/api/loans/` | Borrow a book. Body: `{"book": <id>, "member": <id>}` |
| POST | `/api/loans/<id>/return/` | Return a borrowed book. |
| GET | `/api/loans/overdue/` | List overdue loans. |
