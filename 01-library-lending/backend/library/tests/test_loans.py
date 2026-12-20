from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from library.models import Loan

from .factories import make_book, make_loan, make_member


class CheckoutTests(APITestCase):
    def test_checkout_creates_loan_due_in_14_days(self):
        book = make_book(copies=1)
        member = make_member()

        response = self.client.post("/api/loans/", {"book": book.id, "member": member.id}, format="json")

        self.assertEqual(response.status_code, 201)
        today = timezone.localdate()
        self.assertEqual(response.data["borrowed_on"], today.isoformat())
        self.assertEqual(response.data["due_on"], (today + timedelta(days=14)).isoformat())
        self.assertIsNone(response.data["returned_on"])

    def test_checkout_decrements_available_copies(self):
        book = make_book(copies=2)
        member = make_member()

        self.client.post("/api/loans/", {"book": book.id, "member": member.id}, format="json")

        book.refresh_from_db()
        self.assertEqual(book.available_copies, 1)

    def test_cannot_checkout_when_no_copies_are_available(self):
        book = make_book(copies=1)
        make_loan(book, make_member("Alan"))
        member = make_member("Ada")

        response = self.client.post("/api/loans/", {"book": book.id, "member": member.id}, format="json")

        self.assertEqual(response.status_code, 400)
        book.refresh_from_db()
        self.assertEqual(book.available_copies, 0)
        self.assertEqual(Loan.objects.filter(member=member).count(), 0)

    def test_member_with_three_active_loans_cannot_borrow(self):
        member = make_member()
        for i in range(3):
            make_loan(make_book(f"Book {i}"), member)
        book = make_book("One Too Many")

        response = self.client.post("/api/loans/", {"book": book.id, "member": member.id}, format="json")

        self.assertEqual(response.status_code, 400)

    def test_returned_loans_do_not_count_toward_the_limit(self):
        member = make_member()
        for i in range(3):
            make_loan(make_book(f"Old Book {i}"), member, returned=True)
        make_loan(make_book("Current Book"), member)
        book = make_book("New Book")

        response = self.client.post("/api/loans/", {"book": book.id, "member": member.id}, format="json")

        self.assertEqual(response.status_code, 201)

    def test_unknown_book_returns_400(self):
        member = make_member()

        response = self.client.post("/api/loans/", {"book": 999, "member": member.id}, format="json")

        self.assertEqual(response.status_code, 400)


class ReturnTests(APITestCase):
    def test_return_sets_returned_on(self):
        loan = make_loan(make_book(), make_member())

        response = self.client.post(f"/api/loans/{loan.id}/return/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["returned_on"], timezone.localdate().isoformat())

    def test_return_makes_the_copy_available_again(self):
        book = make_book(copies=1)
        loan = make_loan(book, make_member())

        self.client.post(f"/api/loans/{loan.id}/return/")

        book.refresh_from_db()
        self.assertEqual(book.available_copies, 1)

    def test_cannot_return_the_same_loan_twice(self):
        loan = make_loan(make_book(), make_member())
        self.client.post(f"/api/loans/{loan.id}/return/")

        response = self.client.post(f"/api/loans/{loan.id}/return/")

        self.assertEqual(response.status_code, 400)

    def test_returning_a_missing_loan_returns_404(self):
        response = self.client.post("/api/loans/999/return/")

        self.assertEqual(response.status_code, 404)


class OverdueTests(APITestCase):
    def setUp(self):
        self.member = make_member()

    def overdue_titles(self):
        response = self.client.get("/api/loans/overdue/")
        self.assertEqual(response.status_code, 200)
        return [loan["book_title"] for loan in response.data]

    def test_loans_past_their_due_date_are_overdue(self):
        make_loan(make_book("Late"), self.member, due_in_days=-3)
        make_loan(make_book("On Time"), self.member, due_in_days=5)

        self.assertEqual(self.overdue_titles(), ["Late"])

    def test_returned_loans_are_not_overdue(self):
        make_loan(make_book("Late But Returned"), self.member, due_in_days=-3, returned=True)

        self.assertEqual(self.overdue_titles(), [])

    def test_loan_due_today_is_not_overdue(self):
        make_loan(make_book("Due Today"), self.member, due_in_days=0)
        make_loan(make_book("Due Yesterday"), self.member, due_in_days=-1)

        self.assertEqual(self.overdue_titles(), ["Due Yesterday"])
