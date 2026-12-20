from rest_framework.permissions import BasePermission


class CanDeleteTask(BasePermission):
    message = "Only the task's creator or the project owner can delete this task."

    def has_object_permission(self, request, view, obj):
        if request.method != "DELETE":
            return True
        return obj.created_by == request.user or obj.project.owner
