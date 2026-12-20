from datetime import timedelta

from django.utils import timezone

from library.models import Book, Loan, Member


def make_book(title="Dune", copies=1, **kwargs):
    defaults = {
        "author": "Frank Herbert",
        "isbn": str(9780000000000 + Book.objects.count()),
        "total_copies": copies,
        "available_copies": copies,
    }
    defaults.update(kwargs)
    return Book.objects.create(title=title, **defaults)


def make_member(name="Ada", email=None):
    email = email or f"{name.lower()}{Member.objects.count()}@example.com"
    return Member.objects.create(name=name, email=email)


def make_loan(book, member, due_in_days=14, returned=False):
    today = timezone.localdate()
    loan = Loan.objects.create(
        book=book,
        member=member,
        borrowed_on=today - timedelta(days=14 - due_in_days),
        due_on=today + timedelta(days=due_in_days),
        returned_on=today if returned else None,
    )
    if not returned:
        book.available_copies -= 1
        book.save()
    return loan
