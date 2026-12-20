from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .access import accessible_projects, can_access_project
from .models import Task
from .permissions import CanDeleteTask
from .serializers import ProjectSerializer, TaskSerializer, UserSerializer


class MeView(APIView):
    def get(self, request):
        return Response(UserSerializer(request.user).data)


class ProjectListView(generics.ListAPIView):
    serializer_class = ProjectSerializer

    def get_queryset(self):
        return accessible_projects(self.request.user).prefetch_related("members").order_by("name")


class ProjectStatsView(APIView):
    def get(self, request, pk):
        project = get_object_or_404(accessible_projects(request.user), pk=pk)
        rows = project.tasks.values("status").annotate(count=Count("id"))
        stats = {row["status"]: row["count"] for row in rows}
        stats["total"] = sum(stats.values())
        return Response(stats)


class VisibleTasksMixin:
    def visible_tasks(self):
        user = self.request.user
        return (
            Task.objects.filter(Q(project__owner=user) | Q(project__members=user))
            .select_related("project", "assignee", "created_by")
            .order_by("created_at", "id")
        )


class TaskListCreateView(VisibleTasksMixin, generics.ListCreateAPIView):
    serializer_class = TaskSerializer

    def get_queryset(self):
        queryset = self.visible_tasks()
        params = self.request.query_params

        task_status = params.get("status")
        if task_status:
            queryset.filter(status=task_status)

        project_id = params.get("project")
        if project_id:
            queryset = queryset.filter(project_id=project_id)

        if params.get("assignee") == "me":
            queryset = queryset.filter(assignee=self.request.user)

        return queryset

    def perform_create(self, serializer):
        project = serializer.validated_data["project"]
        if not can_access_project(self.request.user, project):
            raise PermissionDenied("You don't have access to this project.")
        serializer.save(created_by=self.request.user)


class TaskDetailView(VisibleTasksMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TaskSerializer
    permission_classes = [IsAuthenticated, CanDeleteTask]

    def get_queryset(self):
        return self.visible_tasks()
