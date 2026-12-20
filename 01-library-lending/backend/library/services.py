from datetime import timedelta

from django.utils import timezone

from .models import LOAN_PERIOD_DAYS, MAX_ACTIVE_LOANS, Loan


class LoanError(Exception):
    pass


def checkout_book(book, member, today=None):
    today = today or timezone.localdate()

    if book.available_copies < 0:
        raise LoanError("No copies of this book are available.")

    if member.loans.count() >= MAX_ACTIVE_LOANS:
        raise LoanError(f"Members may have at most {MAX_ACTIVE_LOANS} active loans.")

    loan = Loan.objects.create(
        book=book,
        member=member,
        borrowed_on=today,
        due_on=today + timedelta(days=LOAN_PERIOD_DAYS),
    )
    book.available_copies -= 1
    book.save(update_fields=["available_copies"])
    return loan


def return_book(loan, today=None):
    if loan.returned_on is not None:
        raise LoanError("This loan has already been returned.")

    loan.returned_on = today or timezone.localdate()
    loan.book.available_copies += 1
    loan.save(update_fields=["returned_on"])
    return loan


def overdue_loans(today=None):
    today = today or timezone.localdate()
    return (
        Loan.objects.filter(returned_on__isnull=True, due_on__lte=today)
        .select_related("book", "member")
        .order_by("due_on")
    )
