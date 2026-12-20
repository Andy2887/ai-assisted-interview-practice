from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from library.models import Book, Loan, Member


class Command(BaseCommand):
    help = "Load sample books, members, and loans."

    def handle(self, *args, **options):
        Loan.objects.all().delete()
        Book.objects.all().delete()
        Member.objects.all().delete()

        books = [
            Book.objects.create(title="The Pragmatic Programmer", author="Hunt & Thomas", isbn="9780135957059", total_copies=2, available_copies=2),
            Book.objects.create(title="Clean Architecture", author="Robert C. Martin", isbn="9780134494166", total_copies=1, available_copies=1),
            Book.objects.create(title="Designing Data-Intensive Applications", author="Martin Kleppmann", isbn="9781449373320", total_copies=3, available_copies=3),
            Book.objects.create(title="Two Scoops of Django", author="Greenfeld & Roy", isbn="9780692915721", total_copies=1, available_copies=1),
        ]
        ada = Member.objects.create(name="Ada Lovelace", email="ada@example.com")
        Member.objects.create(name="Alan Turing", email="alan@example.com")

        today = timezone.localdate()
        Loan.objects.create(book=books[2], member=ada, borrowed_on=today - timedelta(days=20), due_on=today - timedelta(days=6))
        books[2].available_copies -= 1
        books[2].save()

        self.stdout.write(self.style.SUCCESS("Seeded sample data."))
