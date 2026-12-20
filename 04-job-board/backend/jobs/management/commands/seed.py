import random
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from jobs.models import Application, Company, Job

COMPANIES = ["Northwind", "Globex", "Initech", "Umbrella Labs", "Hooli"]
TITLES = [
    "Backend Engineer",
    "Frontend Engineer",
    "Full Stack Developer",
    "Data Engineer",
    "Site Reliability Engineer",
    "Engineering Manager",
    "Product Designer",
    "Python Developer",
]
LOCATIONS = ["New York", "San Francisco", "Austin", "London", "Toronto"]


class Command(BaseCommand):
    help = "Load sample companies and job postings."

    def handle(self, *args, **options):
        rng = random.Random(42)
        Application.objects.all().delete()
        Job.objects.all().delete()
        Company.objects.all().delete()

        companies = [
            Company.objects.create(name=name, website=f"https://{name.lower().replace(' ', '')}.example.com")
            for name in COMPANIES
        ]
        now = timezone.now()
        for i in range(37):
            salary_min = rng.randrange(80, 160, 5) * 1000
            Job.objects.create(
                company=rng.choice(companies),
                title=rng.choice(TITLES),
                description="We're looking for someone who enjoys building reliable software with a small, friendly team.",
                location=rng.choice(LOCATIONS),
                is_remote=rng.random() < 0.4,
                salary_min=salary_min,
                salary_max=salary_min + rng.randrange(20, 60, 5) * 1000,
                posted_at=now - timedelta(hours=i * 7),
                is_open=rng.random() < 0.85,
            )

        self.stdout.write(self.style.SUCCESS("Seeded sample data."))
