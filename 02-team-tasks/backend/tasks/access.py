from django.db.models import Q

from .models import Project


def accessible_projects(user):
    """Projects the user owns or is a member of."""
    return Project.objects.filter(Q(owner=user) | Q(members=user)).distinct()


def can_access_project(user, project):
    return project.owner_id == user.id or project.members.filter(pk=user.pk).exists()
