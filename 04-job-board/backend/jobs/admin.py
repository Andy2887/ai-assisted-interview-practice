from django.contrib import admin

from .models import Application, Company, Job


@admin.register(Company)
class CompanyAdmin(admin.ModelAdmin):
    list_display = ["name", "website"]


@admin.register(Job)
class JobAdmin(admin.ModelAdmin):
    list_display = ["title", "company", "location", "is_remote", "salary_min", "salary_max", "is_open", "posted_at"]
    list_filter = ["is_open", "is_remote", "company"]
    search_fields = ["title", "company__name"]


@admin.register(Application)
class ApplicationAdmin(admin.ModelAdmin):
    list_display = ["full_name", "email", "job", "created_at"]
