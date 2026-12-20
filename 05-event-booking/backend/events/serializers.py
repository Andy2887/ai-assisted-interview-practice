from rest_framework import serializers

from .models import Event, Registration


class EventSerializer(serializers.ModelSerializer):
    confirmed_count = serializers.SerializerMethodField()
    waitlist_count = serializers.SerializerMethodField()
    spots_left = serializers.SerializerMethodField()
    my_status = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            "id",
            "title",
            "description",
            "venue",
            "starts_at",
            "capacity",
            "confirmed_count",
            "waitlist_count",
            "spots_left",
            "my_status",
        ]

    def get_confirmed_count(self, event):
        return event.registrations.count()

    def get_waitlist_count(self, event):
        return event.registrations.filter(status=Registration.Status.WAITLISTED).count()

    def get_spots_left(self, event):
        return event.capacity - self.get_confirmed_count(event)

    def get_my_status(self, event):
        user = self.context["request"].user
        registration = (
            event.registrations.filter(user=user)
            .exclude(status=Registration.Status.CANCELLED)
            .first()
        )
        return registration.status if registration else None


class RegistrationSerializer(serializers.ModelSerializer):
    event_title = serializers.CharField(source="event.title", read_only=True)
    event_starts_at = serializers.DateTimeField(source="event.starts_at", read_only=True)

    class Meta:
        model = Registration
        fields = ["id", "event", "event_title", "event_starts_at", "status", "created_at", "cancelled_at"]
        read_only_fields = fields
