from django.contrib.auth import get_user_model
from rest_framework import serializers

from .access import can_access_project
from .models import Project, Task

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "username"]


class ProjectSerializer(serializers.ModelSerializer):
    owner = UserSerializer(read_only=True)
    members = UserSerializer(many=True, read_only=True)

    class Meta:
        model = Project
        fields = ["id", "name", "owner", "members", "created_at"]


class TaskSerializer(serializers.ModelSerializer):
    assignee_username = serializers.CharField(source="assignee.username", read_only=True, default=None)
    created_by = serializers.PrimaryKeyRelatedField(read_only=True)

    class Meta:
        model = Task
        fields = [
            "id",
            "project",
            "title",
            "description",
            "status",
            "assignee",
            "assignee_username",
            "created_by",
            "created_at",
            "due_on",
        ]
        read_only_fields = ["created_at"]

    def validate(self, attrs):
        if self.instance and "project" in attrs and attrs["project"] != self.instance.project:
            raise serializers.ValidationError({"project": "Tasks can't be moved between projects."})

        project = attrs.get("project") or self.instance.project
        assignee = attrs.get("assignee")
        if assignee is not None and not can_access_project(assignee, project):
            raise serializers.ValidationError(
                {"assignee": "The assignee must be the owner or a member of the project."}
            )
        return attrs
